// src/pages/Pedidos.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Typography,
  CircularProgress,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Divider,
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Chip,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import { ExpandMore } from "@mui/icons-material";
import {
  onSnapshot,
  query,
  where,
  Timestamp,
  type Unsubscribe,
  collection,
} from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { db } from "../../../firebase-config";

interface PedidoItem {
  itemId: string;
  nome: string;
  preco: number;
  quantidade: number;
}

interface PedidoDoc {
  id: string;
  items: PedidoItem[];
  isFinalized: boolean;
  createdAt?: Timestamp;
  finishedAt?: Timestamp;
  createdByName?: string; // 👈 novo
  createdByUid?: string;
}

interface MesaPedidos {
  id: string;        // mesaId (derivado do path)
  numero: number;    // mesaNumber embutido no pedido (ou 0 se ausente)
  itens: PedidoItem[];
  total: number;
  ativos: PedidoDoc[];
  finalizados: PedidoDoc[]; // carregaremos sob demanda no diálogo (mantido aqui vazio)
}

// Paleta churrasco
const RED = "#b71c1c";
const RED_DARK = "#7f0000";
const BROWN = "#4e342e";
const BEIGE = "#fff5f2";

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Pedidos() {
  const [mesasComPedidos, setMesasComPedidos] = useState<MesaPedidos[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroMesa, setFiltroMesa] = useState<string>("");

  const [detalheOpen, setDetalheOpen] = useState(false);
  const [detalheLoading, setDetalheLoading] = useState(false);
  const [detalheMesaNumero, setDetalheMesaNumero] = useState<number | null>(null);
  const [detalheMesaId, setDetalheMesaId] = useState<string | null>(null);
  const [detalheAtivos, setDetalheAtivos] = useState<PedidoDoc[]>([]);
  const [detalheFinalizados, setDetalheFinalizados] = useState<PedidoDoc[]>([]);

  const mesaCacheRef = useRef<Record<string, MesaPedidos>>({});
  const mesaUnsubsRef = useRef<Record<string, Unsubscribe>>({});

  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);

    const unsubMesas = onSnapshot(
      collection(db, "mesas"),
      (mesasSnap) => {
        const vivos = new Set<string>();

        mesasSnap.forEach((mesaDoc) => {
          const mesaId = mesaDoc.id;
          const numero = (mesaDoc.data() as any)?.number ?? 0;
          vivos.add(mesaId);

          // atualiza número no cache, se já existir
          if (mesaCacheRef.current[mesaId]) {
            mesaCacheRef.current[mesaId].numero = numero;
          }

          // cria listener dos pedidos ativos dessa mesa, se ainda não existir
          if (!mesaUnsubsRef.current[mesaId]) {
            const qAtivos = query(
              collection(db, "mesas", mesaId, "pedidos"),
              where("isFinalized", "==", false) // <= SEM orderBy para não exigir índice composto
            );

            mesaUnsubsRef.current[mesaId] = onSnapshot(
              qAtivos,
              (pedSnap) => {
                const itensFlat: PedidoItem[] = [];
                const ativos: PedidoDoc[] = [];

                pedSnap.forEach((p) => {
                  const data = p.data() as any;
                  const its = (data.items || []) as PedidoItem[];
                  its.forEach((i) => itensFlat.push(i));
                  ativos.push({
                    id: p.id,
                    items: its,
                    isFinalized: false,
                    createdAt: data.createdAt as Timestamp | undefined,
                    createdByName: data.createdByName,  // 👈 aqui
                    createdByUid: data.createdByUid,    // 👈 opcional
                  });
                });

                // agrega itens por itemId
                const itensAgregados = Object.values(
                  itensFlat.reduce<Record<string, PedidoItem>>((acc, cur) => {
                    const k = cur.itemId;
                    if (!acc[k]) acc[k] = { ...cur };
                    else acc[k].quantidade += cur.quantidade;
                    return acc;
                  }, {})
                );
                const total = itensAgregados.reduce(
                  (s, i) => s + i.preco * i.quantidade,
                  0
                );

                mesaCacheRef.current[mesaId] = {
                  id: mesaId,
                  numero,
                  itens: itensAgregados,
                  total,
                  ativos,
                  finalizados: [], // carregamos sob demanda no diálogo
                };

                // reconstroi lista final
                const arr = Object.values(mesaCacheRef.current).filter(
                  (m) => m.itens.length > 0
                );
                arr.sort((a, b) => a.numero - b.numero);
                setMesasComPedidos(arr);
                setLoading(false);
              },
              (err) => {
                console.error("snapshot pedidos", err);
              }
            );
          }
        });

        // limpa listeners de mesas que sumiram
        Object.keys(mesaUnsubsRef.current).forEach((id) => {
          if (!vivos.has(id)) {
            mesaUnsubsRef.current[id]?.();
            delete mesaUnsubsRef.current[id];
            delete mesaCacheRef.current[id];
          }
        });

        // se não houver nenhuma mesa ainda, limpa estado
        if (vivos.size === 0) {
          setMesasComPedidos([]);
          setLoading(false);
        }
      },
      (err) => {
        console.error("snapshot mesas", err);
        setMesasComPedidos([]);
        setLoading(false);
      }
    );

    // cleanup geral ao desmontar
    return () => {
      unsubMesas();
      Object.values(mesaUnsubsRef.current).forEach((u) => u());
      mesaUnsubsRef.current = {};
      mesaCacheRef.current = {};
    };
  }, [db]);

  const mesasFiltradas = useMemo(
    () =>
      mesasComPedidos.filter((m) =>
        filtroMesa.trim() ? String(m.numero).includes(filtroMesa.trim()) : true
      ),
    [mesasComPedidos, filtroMesa]
  );

  const totalMesas = mesasComPedidos.length;
  const totalGeral = mesasComPedidos.reduce((s, m) => s + m.total, 0);

  const abrirDetalheMesa = async (mesaId: string, numero: number) => {
    setDetalheMesaId(mesaId);
    setDetalheMesaNumero(numero);
    setDetalheOpen(true);
    setDetalheLoading(true);

    try {
      // Carrega os pedidos ATIVOS da memória (já temos)
      const mesaMem = mesasComPedidos.find((m) => m.id === mesaId);
      setDetalheAtivos(mesaMem?.ativos || []);

      // (Opcional) Carregar finalizados sob demanda via collectionGroup + filter por parent path:
      // Pegamos todos pedidos finalizados e filtramos pelo parent (mesaId)
      // Para evitar custo, dá pra pular isso ou paginar depois.
      // Aqui mostramos como carregar rápido:
      const { getDocs, where, collectionGroup, query } = await import("firebase/firestore");
      const qFinalizados = query(
        collectionGroup(db, "pedidos"),
        where("isFinalized", "==", true)
        // Poderia adicionar orderBy("finishedAt","desc") se existir índice
      );
      const snap = await getDocs(qFinalizados);

      const finalizados: PedidoDoc[] = [];
      snap.forEach((d) => {
        const parentMesaId = d.ref.parent.parent?.id;
        if (parentMesaId === mesaId) {
          const data = d.data() as any;
          finalizados.push({
            id: d.id,
            items: data.items || [],
            isFinalized: true,
            createdAt: data.createdAt,
            finishedAt: data.finishedAt,
          });
        }
      });

      finalizados.sort((a, b) => {
        const ta = a.finishedAt?.toMillis?.() ?? 0;
        const tb = b.finishedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });

      setDetalheFinalizados(finalizados);
    } finally {
      setDetalheLoading(false);
    }
  };

  const fecharDetalhe = () => {
    setDetalheOpen(false);
    setDetalheMesaId(null);
    setDetalheMesaNumero(null);
    setDetalheAtivos([]);
    setDetalheFinalizados([]);
  };

  if (loading) {
    return (
      <Container>
        <Box display="flex" justifyContent="center" mt={4}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  return (
    <Container>
      {/* Header */}
      <Box
        display="flex"
        alignItems="center"
        justifyContent="space-between"
        mt={2}
        mb={3}
        gap={2}
      >
        <Box>
          <Typography variant="h4" fontWeight={800} sx={{ color: RED }}>
            Pedidos em andamento
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {totalMesas} {totalMesas === 1 ? "mesa" : "mesas"} • Total parcial:{" "}
            <strong style={{ color: BROWN }}>{brl(totalGeral)}</strong>
          </Typography>
        </Box>

        <Box display="flex" gap={1} alignItems="center" flexWrap="wrap">
          <TextField
            label="Filtrar por mesa"
            size="small"
            value={filtroMesa}
            onChange={(e) => setFiltroMesa(e.target.value)}
            sx={{ width: 220, bgcolor: BEIGE, borderRadius: 1 }}
            placeholder="Ex.: 5"
          />
          <Button
            variant="outlined"
            onClick={() => setFiltroMesa("")}
            sx={{
              borderColor: BROWN,
              color: BROWN,
              "&:hover": { borderColor: BROWN, bgcolor: "rgba(78,52,46,0.06)" },
            }}
          >
            Limpar
          </Button>
        </Box>
      </Box>

      {mesasFiltradas.length === 0 ? (
        <Box
          textAlign="center"
          py={6}
          sx={{ bgcolor: BEIGE, borderRadius: 2, border: "1px dashed #e6cfc7" }}
        >
          <Typography variant="h6" fontWeight={700} sx={{ color: BROWN, mb: 1 }}>
            Nenhum pedido em andamento
          </Typography>
          <Typography color="text.secondary">
            Filtre por outro número ou abra uma mesa para lançar itens.
          </Typography>
        </Box>
      ) : (
        <Grid container spacing={2} sx={{ alignItems: "stretch" }}>
          {/* {mesasFiltradas.map((mesa) => (
            <Grid key={mesa.id} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
              <Card
                sx={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  cursor: "pointer",
                  borderRadius: 2,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                  transition: "transform .15s ease, box-shadow .15s ease",
                  "&:hover": { transform: "translateY(-3px)", boxShadow: "0 8px 22px rgba(0,0,0,0.16)" },
                }}
                onClick={() => abrirDetalheMesa(mesa.id, mesa.numero)}
              >
                <CardContent sx={{ display: "flex", flexDirection: "column", flexGrow: 1 }}>
                  <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                    <Typography variant="h6" fontWeight={800} sx={{ color: BROWN }}>
                      Mesa {mesa.numero}
                    </Typography>
                    <Chip
                      size="small"
                      label={brl(mesa.total)}
                      sx={{ bgcolor: BEIGE, border: "1px solid #f1e0dc", color: BROWN, fontWeight: 700 }}
                    />
                  </Box>

                  {garcons.length > 0 && (
            <Typography variant="body2" color="text.secondary" mb={1}>
              {garcons.length === 1
                ? `Garçom: ${garcons[0]}`
                : `Garçons: ${garcons.join(", ")}`}
            </Typography>
          )}

                  {mesa.itens.map((i) => (
                    <Typography key={i.itemId} variant="body2">
                      {i.nome} ×{i.quantidade} — {brl(i.preco * i.quantidade)}
                    </Typography>
                  ))}

                  <Box sx={{ flexGrow: 1 }} />

                  <Divider sx={{ my: 1.5 }} />
                  <Box display="flex" alignItems="center" justifyContent="space-between">
                    <Typography fontWeight={800} sx={{ color: RED }}>
                      Total: {brl(mesa.total)}
                    </Typography>
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate("/mesas", { state: { mesa: mesa.id } });
                      }}
                      sx={{
                        borderColor: BROWN,
                        color: BROWN,
                        textTransform: "none",
                        "&:hover": { borderColor: BROWN, bgcolor: "rgba(78,52,46,0.06)" },
                      }}
                    >
                      Adicionar item
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))} */}
          {mesasFiltradas.map((mesa) => {
            const garcons = Array.from(
              new Set(
                mesa.ativos
                  .map((p) => p.createdByName)
                  .filter(Boolean) as string[]
              )
            );

            return (
              <Grid key={mesa.id} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
                <Card
                  sx={{
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    cursor: "pointer",
                    borderRadius: 2,
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                    transition: "transform .15s ease, box-shadow .15s ease",
                    "&:hover": {
                      transform: "translateY(-3px)",
                      boxShadow: "0 8px 22px rgba(0,0,0,0.16)",
                    },
                  }}
                  onClick={() => abrirDetalheMesa(mesa.id, mesa.numero)}
                >
                  <CardContent sx={{ display: "flex", flexDirection: "column", flexGrow: 1 }}>
                    <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                      <Typography variant="h6" fontWeight={800} sx={{ color: BROWN }}>
                        Mesa {mesa.numero}
                      </Typography>
                      <Chip
                        size="small"
                        label={brl(mesa.total)}
                        sx={{
                          bgcolor: BEIGE,
                          border: "1px solid #f1e0dc",
                          color: BROWN,
                          fontWeight: 700,
                        }}
                      />
                    </Box>



                    {mesa.itens.map((i) => (
                      <Typography key={i.itemId} variant="body2">
                        {i.nome} ×{i.quantidade} — {brl(i.preco * i.quantidade)}
                      </Typography>
                    ))}
                    
                    {garcons.length > 0&&<Divider sx={{ my: 1.5 }} />}

                    {garcons.length > 0 && (
                      <Typography variant="body2" color="text.secondary" mb={1}>
                        {garcons.length === 1
                          ? `Garçom: ${garcons[0]}`
                          : `Garçons: ${garcons.join(", ")}`}
                      </Typography>
                    )}


                    <Divider sx={{ my: 1.5 }} />
                    <Box display="flex" alignItems="center" justifyContent="space-between">
                      <Typography fontWeight={800} sx={{ color: RED }}>
                        Total: {brl(mesa.total)}
                      </Typography>
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate("/mesas", { state: { mesa: mesa.id } });
                        }}
                        sx={{
                          borderColor: BROWN,
                          color: BROWN,
                          textTransform: "none",
                          "&:hover": {
                            borderColor: BROWN,
                            bgcolor: "rgba(78,52,46,0.06)",
                          },
                        }}
                      >
                        Adicionar item
                      </Button>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

      {/* Detalhe da mesa */}
      <Dialog open={detalheOpen} onClose={fecharDetalhe} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontSize: "1.5rem", fontWeight: 800, color: "#fff", bgcolor: RED, py: 1.5 }}>
          Detalhes — Mesa {detalheMesaNumero ?? "-"}
        </DialogTitle>
        <DialogContent dividers sx={{ p: { xs: 2, md: 3 } }}>
          {detalheLoading ? (
            <Box display="flex" justifyContent="center" my={3}>
              <CircularProgress />
            </Box>
          ) : (
            <>
              <Typography variant="subtitle1" fontWeight={800} mb={1} sx={{ color: BROWN }}>
                Pedidos ativos
              </Typography>
              {detalheAtivos.length === 0 ? (
                <Typography color="text.secondary" mb={2}>
                  Nenhum pedido ativo.
                </Typography>
              ) : (
                detalheAtivos.map((p) => {
                  const total = p.items.reduce((s, i) => s + i.preco * i.quantidade, 0);
                  return (
                    <Box key={p.id} mb={2}>
                      <Typography fontWeight={800}>
                        Pedido #{p.id.slice(0, 6)} • {p.createdAt?.toDate?.().toLocaleString() ?? "--"}
                      </Typography>
                      {p.items.map((i) => (
                        <Typography key={i.itemId} ml={1}>
                          {i.nome} ×{i.quantidade} — {brl(i.preco * i.quantidade)}
                        </Typography>
                      ))}
                      <Typography fontWeight={800} mt={0.5} sx={{ color: RED }}>
                        Total: {brl(total)}
                      </Typography>
                    </Box>
                  );
                })
              )}

              <Divider sx={{ my: 4 }} />

              <Typography variant="subtitle1" fontWeight={800} mb={1} sx={{ color: BROWN }}>
                Histórico (finalizados)
              </Typography>

              {detalheFinalizados.length === 0 ? (
                <Typography color="text.secondary">Nenhum pedido finalizado.</Typography>
              ) : (
                <Accordion sx={{ borderRadius: 1, boxShadow: "none", border: "1px solid #eee" }}>
                  <AccordionSummary expandIcon={<ExpandMore />}>
                    <Typography>Ver pedidos finalizados ({detalheFinalizados.length})</Typography>
                  </AccordionSummary>
                  <AccordionDetails sx={{ bgcolor: "#fafafa" }}>
                    {detalheFinalizados.map((p) => {
                      const total = p.items.reduce((s, i) => s + i.preco * i.quantidade, 0);
                      return (
                        <Box key={p.id} mb={2}>
                          <Typography fontWeight={800}>
                            Pedido #{p.id.slice(0, 6)} • {p.finishedAt?.toDate?.().toLocaleString() ?? "--"}
                          </Typography>
                          {p.items.map((i) => (
                            <Typography key={i.itemId} ml={1}>
                              {i.nome} ×{i.quantidade} — {brl(i.preco * i.quantidade)}
                            </Typography>
                          ))}
                          <Typography fontWeight={800} mt={0.5} sx={{ color: RED }}>
                            Total: {brl(total)}
                          </Typography>
                        </Box>
                      );
                    })}
                  </AccordionDetails>
                </Accordion>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={fecharDetalhe} sx={{ color: BROWN, "&:hover": { bgcolor: "rgba(78,52,46,0.06)" } }}>
            Fechar
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              if (detalheMesaId) navigate("/mesas", { state: { mesa: detalheMesaId } });
            }}
            sx={{ bgcolor: RED, "&:hover": { bgcolor: RED_DARK }, fontWeight: 800 }}
          >
            Abrir mesa
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}

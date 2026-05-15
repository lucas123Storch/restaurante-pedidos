import { useEffect, useMemo, useState } from "react";
import {
  Box, Button, Card, CardContent, Chip, CircularProgress, Container, Divider,
  FormControl, InputLabel, MenuItem, Select, Typography,
  type SelectChangeEvent
} from "@mui/material";
import Grid from "@mui/material/Grid";
import {
  collection, getDocs, onSnapshot, query, where, Timestamp,
} from "firebase/firestore";
import { db } from "../../../firebase-config";

// Paleta churrasco
const RED = "#b71c1c";
const BROWN = "#4e342e";
const BEIGE = "#fff5f2";
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface Sector {
  id: string;
  name: string;
  description?: string;
}

interface PedidoItem {
  itemId: string;
  nome: string;
  preco: number;
  quantidade: number;
  sector?: string;
}

interface PedidoDoc {
  id: string;
  mesaId: string;
  number?: number;
  items: PedidoItem[];
  isFinalized: boolean;
  createdAt?: Timestamp;
  finishedAt?: Timestamp;
}

export default function PedidosPorSetor() {
  const [loadingSectors, setLoadingSectors] = useState<boolean>(true);

  const [loadingPedidos, setLoadingPedidos] = useState<boolean>(false);
  const [pedidosAtivos, setPedidosAtivos] = useState<PedidoDoc[]>([]);

  const [sectors, setSectors] = useState<Sector[]>([]);
  const [selectedSectorId, setSelectedSectorId] = useState<string>("");
  const selectedSectorName = useMemo(
    () => sectors.find(s => s.id === selectedSectorId)?.name ?? "",
    [selectedSectorId, sectors]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoadingSectors(true);
      try {
        const snap = await getDocs(collection(db, "sectors"));
        const rows: Sector[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Sector, "id">),
        }));
        rows.sort((a, b) => a.name.localeCompare(b.name));
        if (mounted) setSectors(rows);
      } finally {
        if (mounted) setLoadingSectors(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!selectedSectorId) {
      setPedidosAtivos([]);
      return;
    }

    let isMounted = true;
    const unsubs: Array<() => void> = [];
    setLoadingPedidos(true);

    (async () => {
      try {
        // 1) Carrega TODAS as mesas e guarda id -> number
        const mesasSnap = await getDocs(collection(db, "mesas"));
        const mesaNumberMap: Record<string, number> = {};
        mesasSnap.forEach((m) => {
          const data = m.data() as any;
          mesaNumberMap[m.id] = typeof data?.number === "number" ? data.number : 0;
        });

        // 2) Para cada mesa, abre o listener de pedidos ativos
        mesasSnap.forEach((mesaDoc) => {
          const mesaId = mesaDoc.id;
          const pedidosRef = collection(db, "mesas", mesaId, "pedidos");
          const q = query(pedidosRef, where("isFinalized", "==", false));

          const unsub = onSnapshot(
            q,
            (snap) => {
              if (!isMounted) return;

              const pedidosMesa: PedidoDoc[] = snap.docs.map((d) => {
                const data = d.data() as any;
                return {
                  id: d.id,
                  mesaId,
                  // pega do doc se existir, senão usa o mapa de mesas
                  number: typeof data?.mesaNumber === "number"
                    ? data.mesaNumber
                    : mesaNumberMap[mesaId],
                  items: (data.items || []) as PedidoItem[],
                  isFinalized: !!data.isFinalized,
                  createdAt: data.createdAt as Timestamp | undefined,
                  finishedAt: data.finishedAt as Timestamp | undefined,
                };
              });

              // substitui os pedidos dessa mesa mantendo os outros
              setPedidosAtivos((prev) => {
                const semEstaMesa = prev.filter((p) => p.mesaId !== mesaId);
                return [...semEstaMesa, ...pedidosMesa];
              });

              setLoadingPedidos(false);
            },
            (err) => {
              console.error("onSnapshot pedidos mesa", mesaId, err);
              setLoadingPedidos(false);
            }
          );

          unsubs.push(unsub);
        });
      } catch (e) {
        console.error(e);
        setLoadingPedidos(false);
      }
    })();

    return () => {
      isMounted = false;
      unsubs.forEach((u) => u());
    };
  }, [selectedSectorId]);


  const tickets = useMemo(() => {
    const list: {
      mesaId: string; number?: number; pedidoId: string;
      createdAt?: Timestamp; itens: PedidoItem[]; total: number;
    }[] = [];

    pedidosAtivos.forEach((p) => {

      const itensDoSetor = (p.items || []).filter((it: any) => it.sectorId === selectedSectorId);
      if (itensDoSetor.length === 0) return;

      const total = itensDoSetor.reduce((s, it) => s + it.preco * it.quantidade, 0);
      list.push({
        mesaId: p.mesaId,
        number: p.number,
        pedidoId: p.id,
        createdAt: p.createdAt,
        itens: itensDoSetor,
        total,
      });
    });

    list.sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
    return list;
  }, [pedidosAtivos, selectedSectorId]);

  const totalPedidos = tickets.length;
  return (
    <Container>
      {/* Header */}
      <Box display="flex" alignItems="center" justifyContent="space-between" mt={2} mb={3} gap={2}>
        <Box>
          <Typography variant="h4" fontWeight={800} sx={{ color: RED }}>
            Pedidos por Setor
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {selectedSectorId ? (
              <>
                Setor: <strong>{selectedSectorName || selectedSectorId}</strong> • {totalPedidos}{" "}
                {totalPedidos === 1 ? "pedido" : "pedidos"}
              </>
            ) : (
              "Selecione um setor para começar a escutar os pedidos."
            )}
          </Typography>
        </Box>

        <FormControl size="small" sx={{ minWidth: 220, bgcolor: BEIGE, borderRadius: 1 }}>
          <InputLabel id="sector-select-label">Setor</InputLabel>
          <Select
            labelId="sector-select-label"
            label="Setor"
            value={selectedSectorId}
            onChange={(e: SelectChangeEvent<string>) => setSelectedSectorId(e.target.value)}
          >
            {loadingSectors && <MenuItem disabled value="">Carregando...</MenuItem>}
            {!loadingSectors && sectors.length === 0 && <MenuItem disabled value="">Nenhum setor encontrado</MenuItem>}
            {sectors.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      {/* Lista */}
      {!selectedSectorId ? (
        <Box textAlign="center" py={6} sx={{ bgcolor: BEIGE, borderRadius: 2, border: "1px dashed #e6cfc7" }}>
          <Typography variant="h6" fontWeight={700} sx={{ color: BROWN, mb: 1 }}>
            Selecione um setor
          </Typography>
          <Typography color="text.secondary">
            Escolha um setor para acompanhar os itens em tempo real.
          </Typography>
        </Box>
      ) : loadingPedidos ? (
        <Box display="flex" justifyContent="center" mt={4}>
          <CircularProgress />
        </Box>
      ) : tickets.length === 0 ? (
        <Box textAlign="center" py={6} sx={{ bgcolor: BEIGE, borderRadius: 2, border: "1px dashed #e6cfc7" }}>
          <Typography variant="h6" fontWeight={700} sx={{ color: BROWN, mb: 1 }}>
            Nenhum item para este setor
          </Typography>
          <Typography color="text.secondary">
            Assim que novos pedidos forem lançados eles aparecerão aqui.
          </Typography>
        </Box>
      ) : (
        <Grid container spacing={2}>
          {tickets.map((t) => (
            <Grid key={`${t.mesaId}-${t.pedidoId}`} size={{ xs: 12, md: 6, lg: 4 }}>
              <Card
                sx={{
                  borderRadius: 2,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                }}
              >
                <CardContent>
                  <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                    <Typography variant="h6" fontWeight={800} sx={{ color: BROWN }}>
                      Mesa {t.number ?? t.mesaId.slice(0, 4)}
                    </Typography>
                    <Chip
                      size="small"
                      label={brl(t.total)}
                      sx={{ bgcolor: BEIGE, border: "1px solid #f1e0dc", color: BROWN, fontWeight: 700 }}
                    />
                  </Box>

                  <Typography variant="body2" color="text.secondary" mb={1}>
                    Pedido #{t.pedidoId.slice(0, 6)} •{" "}
                    {t.createdAt?.toDate?.().toLocaleString?.() ?? "--"}
                  </Typography>

                  {t.itens.map((i) => (
                    <Typography key={i.itemId}>
                      {i.nome} ×{i.quantidade} — {brl(i.preco * i.quantidade)}
                    </Typography>
                  ))}

                  <Divider sx={{ my: 1.5 }} />
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {selectedSectorId && (
        <Box mt={3} display="flex" gap={1}>
          <Button
            variant="outlined"
            onClick={() => setSelectedSectorId("")}
            sx={{ borderColor: BROWN, color: BROWN, "&:hover": { borderColor: BROWN, bgcolor: "rgba(78,52,46,0.06)" } }}
          >
            Trocar setor
          </Button>
        </Box>
      )}
    </Container>
  );
}

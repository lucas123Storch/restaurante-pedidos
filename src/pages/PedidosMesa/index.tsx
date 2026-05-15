// src/components/PedidosMesa.tsx
import { useEffect, useMemo, useState } from "react";
import {
  Box, Typography, Button, Divider, TextField, Grid, Card, CardContent,
  IconButton, CircularProgress, Chip, Accordion, AccordionSummary, AccordionDetails,
  useMediaQuery, Snackbar, Alert, MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions
} from "@mui/material";
import { Add, Remove, Delete, ExpandMore, CheckCircle } from "@mui/icons-material";
import { alpha } from "@mui/material/styles";
import {
  collection, getDocs, doc, setDoc, Timestamp, query, where,
  onSnapshot, orderBy,
  deleteDoc,
  updateDoc,
  getDoc,
  serverTimestamp,
  runTransaction
} from "firebase/firestore";
import { db } from "../../../firebase-config";
import { useAuthRole } from "../../hooks/useAuthRole";

type PontoCarne = "" | "mal passada" | "ao ponto" | "ao ponto pra mal" | "ao ponto pra mais" | "bem passada";
const PONTOS: Exclude<PontoCarne, "">[] = [
  "mal passada", "ao ponto", "ao ponto pra mal", "ao ponto pra mais", "bem passada"
];

interface Produto {
  id: string;
  nome: string;
  preco: number;
  sectorId: string;
  imagem?: string;
}

interface PedidoItem {
  itemId: string;
  nome: string;
  preco: number;
  quantidade: number;
  sectorId: string;
  observacao?: string; // ⬅️ novo
  ponto?: PontoCarne;  // ⬅️ novo
}

interface PedidoDoc {
  id: string;
  items: PedidoItem[];
  createdAt?: Timestamp;
}

interface PedidosMesaProps {
  mesa: { id: string; number: number };
  onUpdate?: () => Promise<void> | void;
  onRequestCloseTable?: () => Promise<void> | void;
}

export default function PedidosMesa({ mesa, onUpdate, onRequestCloseTable }: PedidosMesaProps) {
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [itens, setItens] = useState<PedidoItem[]>([]);
  const { user, isAdmin, loading: roleLoading } = useAuthRole();

  const FALLBACK_IMG = "/parrilla.png";


  const [mesaAberta, setMesaAberta] = useState<boolean>(false);
  const [ativos, setAtivos] = useState<PedidoDoc[]>([]);

  const [showToast, setShowToast] = useState(false);
  const isMobile = useMediaQuery("(max-width:600px)");

  const [usuarioInfo, setUsuarioInfo] = useState<{
    name?: string;
    email?: string;
    role?: string;
    sectorId?: string | null;
  } | null>(null);


  const PASSCODE = "1030";

  const [mesas, setMesas] = useState<{ id: string; number: number }[]>([]);

  // diálogo "mover pedido"
  const [moveDlg, setMoveDlg] = useState<{
    open: boolean;
    pedidoId?: string;
    destNumber: string; // digitado (ex.: "37")
    senha: string;
    working: boolean;
    error?: string;
  }>({ open: false, destNumber: "", senha: "", working: false });

  const [cancelDlg, setCancelDlg] = useState<{
    open: boolean;
    pedidoId?: string;
    itemId?: string;
    senha: string;
    working: boolean;
    error?: string;
  }>({ open: false, senha: "", working: false });

  const askCancel = (pedidoId: string, itemId: string) => {
    setCancelDlg({ open: true, pedidoId, itemId, senha: "", working: false, error: "" });
  };

  const closeCancelDlg = () => setCancelDlg({ open: false, senha: "", working: false });

  const confirmCancel = async () => {
    if ((cancelDlg.senha || "") !== PASSCODE) {
      setCancelDlg((s) => ({ ...s, error: "Senha inválida." }));
      return;
    }
    if (!cancelDlg.pedidoId || !cancelDlg.itemId) return;

    try {
      setCancelDlg((s) => ({ ...s, working: true, error: "" }));
      const pedidoRef = doc(db, "mesas", mesa.id, "pedidos", cancelDlg.pedidoId);
      const snap = await getDoc(pedidoRef);
      if (!snap.exists()) {
        closeCancelDlg();
        return;
      }

      const data = snap.data() as any;
      const items = (data.items || []) as PedidoItem[];

      const idx = items.findIndex((i) => i.itemId === cancelDlg.itemId);
      if (idx < 0) {
        closeCancelDlg();
        return;
      }

      // remove o item
      items.splice(idx, 1);

      if (items.length === 0) {
        await deleteDoc(pedidoRef);
      } else {
        const sectors = Array.from(new Set(items.map((x) => x.sectorId)));
        await updateDoc(pedidoRef, { items, sectors });
      }

      closeCancelDlg();
    } catch (e) {
      console.error(e);
      setCancelDlg((s) => ({ ...s, working: false, error: "Erro ao cancelar. Tente novamente." }));
    }
  };

  // ---------- helpers p/ atualizar campos do item ----------
  const updateItem = (id: string, patch: Partial<PedidoItem>) => {
    setItens(prev => prev.map(i => i.itemId === id ? { ...i, ...patch } : i));
  };

  // --------- carregamento ----------
  const fetchCardapio = async () => {
    const snap = await getDocs(collection(db, "cardapio"));
    const list: Produto[] = [];
    snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
    setProdutos(list);
  };

  const fetchMesas = async () => {
    const snap = await getDocs(collection(db, "mesas"));
    const list: { id: string; number: number }[] = [];
    snap.forEach((d) => {
      const data = d.data() as any;
      if (typeof data?.number === "number") list.push({ id: d.id, number: data.number });
    });
    setMesas(list);
  };

  useEffect(() => {
    if (!user?.uid) return;

    const ref = doc(db, "users", user.uid);

    getDoc(ref)
      .then((snap) => {
        if (snap.exists()) {
          console.log(snap.data())
          const data = snap.data();
          setUsuarioInfo({
            name: data.name,
            email: data.email,
            ...data
          });
          console.log(usuarioInfo)
        }
      })
      .catch((err) => {
        console.error("Erro ao carregar usuário da collection users:", err);
      });
  }, [user?.uid]);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchCardapio(), fetchMesas()]).finally(() => setLoading(false));
  }, []);

  const askMove = (pedidoId: string) => {
    setMoveDlg({ open: true, pedidoId, destNumber: "", senha: "", working: false, error: "" });
  };
  const closeMoveDlg = () => setMoveDlg({ open: false, destNumber: "", senha: "", working: false });

  const confirmMove = async () => {
    // exige PASSCODE como no cancelamento (ou deixe só para admin)
    if ((moveDlg.senha || "") !== PASSCODE && !isAdmin) {
      setMoveDlg((s) => ({ ...s, error: "Senha inválida." }));
      return;
    }
    const n = parseInt(moveDlg.destNumber, 10);
    if (!n) {
      setMoveDlg((s) => ({ ...s, error: "Informe o número da mesa destino." }));
      return;
    }
    const destMesa = mesas.find((m) => m.number === n);
    if (!destMesa) {
      setMoveDlg((s) => ({ ...s, error: `Mesa ${n} não encontrada.` }));
      return;
    }
    if (!moveDlg.pedidoId) return;

    try {
      setMoveDlg((s) => ({ ...s, working: true, error: "" }));
      const oldRef = doc(db, "mesas", mesa.id, "pedidos", moveDlg.pedidoId);
      const newRef = doc(db, "mesas", destMesa.id, "pedidos", moveDlg.pedidoId); // mantém o mesmo ID

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(oldRef);
        if (!snap.exists()) throw new Error("Pedido não existe mais.");
        const data = snap.data() as any;

        // se quiser impedir conflito: 
        // const existsDest = await tx.get(newRef);
        // if (existsDest.exists()) throw new Error("Já existe um pedido com este ID na mesa destino.");

        // copia TUDO, só atualiza o número da mesa
        tx.set(newRef, { ...data, mesaNumber: destMesa.number }, { merge: false });
        tx.delete(oldRef);
      });

      closeMoveDlg();
    } catch (e: any) {
      setMoveDlg((s) => ({ ...s, working: false, error: e?.message || "Falha ao mover." }));
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchCardapio().finally(() => setLoading(false));
  }, []);

  // Escuta em tempo real os pedidos abertos da mesa
  useEffect(() => {
    if (!user) return;
    const pedidosRef = collection(db, "mesas", mesa.id, "pedidos");
    const qActive = query(
      pedidosRef,
      where("isFinalized", "==", false),
      orderBy("createdAt", "asc")
    );
    const unsub = onSnapshot(
      qActive,
      (snap) => {
        const rows: PedidoDoc[] = snap.docs.map((d) => {
          const data = d.data() as any;
          return { id: d.id, items: data.items || [], createdAt: data.createdAt };
        });
        setAtivos(rows);
        setMesaAberta(rows.length > 0);
      },
      (err) => console.error("onSnapshot pedidos ativos", err?.code, err)
    );
    return () => unsub();
  }, [mesa.id, user]);

  // --------- carrinho ----------
  const addProduto = (prod: Produto) => {
    setItens((prev) => {
      const idx = prev.findIndex((i) => i.itemId === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantidade: next[idx].quantidade + 1 };
        return next;
      }
      return [
        ...prev,
        {
          itemId: prod.id,
          nome: prod.nome,
          preco: prod.preco,
          quantidade: 1,
          sectorId: prod.sectorId,
          observacao: "", // inicia vazio
          ponto: ""       // opcional
        },
      ];
    });
  };

  const inc = (id: string) =>
    setItens((prev) =>
      prev.map((i) => (i.itemId === id ? { ...i, quantidade: i.quantidade + 1 } : i))
    );

  const dec = (id: string) =>
    setItens((prev) =>
      prev.flatMap((i) =>
        i.itemId !== id ? i : i.quantidade <= 1 ? [] : [{ ...i, quantidade: i.quantidade - 1 }]
      )
    );

  const remover = (id: string) => setItens((prev) => prev.filter((i) => i.itemId !== id));

  // --------- enviar = sempre NOVO DOC ----------
  const enviarPedido = async () => {
    if (itens.length === 0) return;

    if (!user) {
      alert("Usuário não autenticado. Faça login novamente.");
      return;
    }

    try {
      const sectors = Array.from(new Set(itens.map((i) => i.sectorId)));
      const ref = doc(collection(db, "mesas", mesa.id, "pedidos"));
      console.log(user)
      await setDoc(ref, {
        createdAt: serverTimestamp(),
        isFinalized: false,
        items: itens,
        sectors,
        mesaNumber: mesa.number,

        // 👇 informações de quem lançou o pedido
        createdByUid: user.uid,
        createdByName:
          usuarioInfo?.name ||
          (user as any).name || // se vc preencher no hook
          user.displayName ||
          user.email ||
          "Sem nome",
        createdByEmail: usuarioInfo?.email || user.email || null,
        createdByRole: usuarioInfo?.role || null,
        createdBySectorId: usuarioInfo?.sectorId ?? null,
      });

      setItens([]);
      onUpdate?.();
      setShowToast(true);
    } catch (e) {
      console.error(e);
      alert("Erro ao enviar pedido!");
    }
  };



  // --------- memos ----------
  const totalCarrinho = useMemo(
    () => itens.reduce((acc, p) => acc + p.preco * p.quantidade, 0),
    [itens]
  );

  const filtrado = useMemo(
    () => produtos.filter((p) => p.nome.toLowerCase().includes(busca.toLowerCase())),
    [produtos, busca]
  );

  const pageLoading = loading || roleLoading;
  if (pageLoading) {
    return (
      <Box display="flex" justifyContent="center" mt={4}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box pb={10} pt={5}>
      {/* Topo */}
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
        <Typography fontWeight="bold">Mesa {mesa.number}</Typography>
        <Box display="flex" alignItems="center" gap={1}>
          <Chip
            size="small"
            color={mesaAberta ? "success" : "default"}
            label={mesaAberta ? "Mesa aberta" : "Mesa sem pedidos"}
          />
          {isAdmin && (
            <Button
              size="small"
              variant="contained"
              color="success"
              startIcon={<CheckCircle />}
              onClick={() => onRequestCloseTable?.()}
              disabled={!mesaAberta}
            >
              Fechar mesa
            </Button>
          )}
        </Box>
      </Box>

      {/* Pedidos em aberto (tempo real) */}
      <Accordion defaultExpanded disableGutters sx={{ mb: 2, borderRadius: 2 }}>
        <AccordionSummary expandIcon={<ExpandMore />}>
          <Box display="flex" alignItems="center" gap={1}>
            <Typography fontWeight="bold">Pedidos em aberto</Typography>
            <Chip size="small" label={ativos.length} />
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0 }}>
          {ativos.length === 0 ? (
            <Typography fontSize="0.9rem" color="text.secondary">
              Nenhum pedido aberto.
            </Typography>
          ) : (
            <Box display="flex" flexDirection="column" gap={1.25}>
              {ativos.map((p) => {
                const subtotal = p.items.reduce((s, i) => s + i.preco * i.quantidade, 0);
                return (
                  <Box key={p.id} sx={{ p: 1, border: "1px solid #eee", borderRadius: 1.5 }}>
                    <Box display="flex" alignItems="center" justifyContent="space-between" mb={0.5}>
                      <Typography fontWeight={700}>
                        Pedido #{p.id.slice(0, 6)}
                      </Typography>
                      {isAdmin && (
                        <Button size="small" variant="outlined" onClick={() => askMove(p.id)} sx={{ textTransform: "none" }}>
                          Mover p/ mesa
                        </Button>
                      )}
                      <Typography variant="body2" color="text.secondary">
                        {p.createdAt?.toDate?.().toLocaleString?.("pt-BR") ?? "--"}
                      </Typography>
                    </Box>

                    {p.items.map((i) => (
                      <Box key={`${p.id}-${i.itemId}`} sx={{ mb: 0.5, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                        <Box>
                          <Typography variant="body2">
                            {i.nome} ×{i.quantidade} — R$ {(i.preco * i.quantidade).toFixed(2)}
                          </Typography>
                          {(i.ponto || i.observacao) && (
                            <Typography variant="caption" color="text.secondary">
                              {i.ponto ? `Ponto: ${i.ponto}` : ""}
                              {i.ponto && i.observacao ? " • " : ""}
                              {i.observacao ?? ""}
                            </Typography>
                          )}
                        </Box>

                        {isAdmin &&
                          <Button
                            size="small"
                            color="error"
                            variant="outlined"
                            onClick={() => askCancel(p.id, i.itemId)}
                            sx={{ textTransform: "none", whiteSpace: "nowrap" }}
                          >
                            Cancelar pedido
                          </Button>}
                      </Box>
                    ))}

                    <Divider sx={{ my: 1 }} />
                    <Typography fontWeight={800}>Subtotal: R$ {subtotal.toFixed(2)}</Typography>
                  </Box>
                );
              })}
            </Box>
          )}
        </AccordionDetails>
      </Accordion>

      {/* Busca */}
      <TextField
        label="Buscar item..."
        fullWidth
        size="medium"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        sx={{ mb: 1.5 }}
        InputProps={{ sx: { borderRadius: 2 } }}
      />

      {/* Carrinho (colapsável no mobile) */}
      <Accordion defaultExpanded={!isMobile} disableGutters sx={{ mb: 2, borderRadius: 2 }}>
        <AccordionSummary expandIcon={<ExpandMore />}>
          <Box display="flex" alignItems="center" gap={1}>
            <Typography fontWeight="bold">Itens Selecionados (novo pedido)</Typography>
            {!!itens.length && (
              <Chip size="small" color="primary" label={`${itens.length} item(s)`} />
            )}
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0 }}>
          {itens.length > 0 ? (
            itens.map((i) => (
              <Box
                key={i.itemId}
                sx={{ py: 0.75, display: "grid", gridTemplateColumns: "1fr auto", gap: 1 }}
              >
                {/* Coluna info + campos */}
                <Box>
                  <Typography fontWeight={600}>{i.nome}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    R$ {i.preco.toFixed(2)}
                  </Typography>

                  {/* Campos extras */}
                  <Box sx={{ mt: 1, display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "1fr 220px" } }}>
                    <TextField
                      label="Observação (opcional)"
                      size="small"
                      value={i.observacao ?? ""}
                      onChange={(e) => updateItem(i.itemId, { observacao: e.target.value })}
                      inputProps={{ maxLength: 120 }}
                    />
                    <TextField
                      label="Ponto da carne (opcional)"
                      size="small"
                      select
                      value={i.ponto ?? ""}
                      onChange={(e) => updateItem(i.itemId, { ponto: e.target.value as PontoCarne })}
                    >
                      <MenuItem value="">—</MenuItem>
                      {PONTOS.map((p) => (
                        <MenuItem key={p} value={p}>{p}</MenuItem>
                      ))}
                    </TextField>
                  </Box>
                </Box>

                {/* Coluna quantidade/ações */}
                <Box display="flex" alignItems="center" justifyContent="flex-end" gap={1}>
                  <IconButton onClick={() => dec(i.itemId)} size="small">
                    <Remove />
                  </IconButton>
                  <Typography minWidth={20} textAlign="center">{i.quantidade}</Typography>
                  <IconButton onClick={() => inc(i.itemId)} size="small">
                    <Add />
                  </IconButton>
                  <IconButton onClick={() => remover(i.itemId)} size="small" color="error">
                    <Delete />
                  </IconButton>
                </Box>
              </Box>
            ))
          ) : (
            <Typography fontSize="0.9rem" color="text.secondary">
              Nenhum item.
            </Typography>
          )}
          <Divider sx={{ my: 1 }} />
          <Typography fontWeight="bold">Total do novo pedido: R$ {totalCarrinho.toFixed(2)}</Typography>
        </AccordionDetails>
      </Accordion>

      {/* Grade de produtos */}
      <Grid container spacing={1.5}>
        {filtrado.map((prod) => {
          const inCart = itens.find((i) => i.itemId === prod.id);
          return (
            <Grid key={prod.id} size={{ xs: 6, sm: 4, md: 3 }}>
              <Card
                sx={{
                  cursor: "pointer",
                  borderRadius: 2,
                  overflow: "hidden",
                  transition: "transform .15s ease, box-shadow .15s ease",
                  "&:hover": { transform: "translateY(-2px)", boxShadow: 3 },
                }}
              >
                <Box
                  sx={{
                    height: 120,
                    bgcolor: "#f5f5f5",
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  onClick={() => addProduto(prod)}
                >
                  <img
                    src={prod.imagem || FALLBACK_IMG}
                    onError={(e) => {
                      // evita loop infinito caso o fallback também falhe
                      if (!e.currentTarget.src.includes(FALLBACK_IMG)) {
                        e.currentTarget.src = FALLBACK_IMG;
                      }
                    }}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    alt={prod.nome}
                  />

                  {!!inCart && (
                    <Chip
                      size="small"
                      color="primary"
                      label={`×${inCart.quantidade}`}
                      sx={{ position: "absolute", top: 8, right: 8 }}
                    />
                  )}
                </Box>

                <CardContent sx={{ p: 1.25 }}>
                  <Typography fontWeight="bold" fontSize=".95rem" noWrap>
                    {prod.nome}
                  </Typography>
                  <Typography fontSize=".85rem" color="text.secondary">
                    R$ {prod.preco.toFixed(2)}
                  </Typography>

                  <Box mt={1} display="flex" alignItems="center" justifyContent="space-between">
                    {!inCart ? (
                      <Button
                        size="small"
                        variant="contained"
                        onClick={() => addProduto(prod)}
                        sx={{ borderRadius: 999, textTransform: "none", px: 1.5 }}
                      >
                        Adicionar
                      </Button>
                    ) : (
                      <Box
                        display="flex"
                        alignItems="center"
                        sx={{
                          bgcolor: (t) => alpha(t.palette.primary.main, 0.08),
                          borderRadius: 999,
                          px: 0.5,
                        }}
                      >
                        <IconButton size="small" onClick={() => dec(prod.id)}>
                          <Remove fontSize="small" />
                        </IconButton>
                        <Typography minWidth={24} textAlign="center">
                          {inCart.quantidade}
                        </Typography>
                        <IconButton size="small" onClick={() => inc(prod.id)}>
                          <Add fontSize="small" />
                        </IconButton>
                      </Box>
                    )}

                    <Typography fontWeight={700} fontSize=".9rem">
                      R$ {(prod.preco * (inCart?.quantidade ?? 1)).toFixed(2)}
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          );
        })}
      </Grid>

      {/* Barra fixa inferior com CTA */}
      <Box
        sx={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          bgcolor: "#fff",
          borderTop: "1px solid #eee",
          py: 1,
          px: 2,
          zIndex: (t) => t.zIndex.modal + 1,
        }}
      >
        <Box display="flex" alignItems="center" justifyContent="space-between" gap={1}>
          <Box>
            <Typography fontSize=".8rem" color="text.secondary">
              Total (novo pedido)
            </Typography>
            <Typography fontWeight={800} fontSize="1.1rem">
              R$ {totalCarrinho.toFixed(2)}
            </Typography>
          </Box>
          <Button
            disabled={itens.length === 0}
            variant="contained"
            size="large"
            onClick={enviarPedido}
            sx={{ borderRadius: 2, textTransform: "none", px: 3 }}
          >
            Enviar pedido
          </Button>
        </Box>
      </Box>

      <Snackbar
        open={showToast}
        autoHideDuration={2000}
        onClose={() => setShowToast(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity="success" onClose={() => setShowToast(false)}>
          Pedido enviado!
        </Alert>
      </Snackbar>

      <Dialog open={cancelDlg.open} onClose={cancelDlg.working ? undefined : closeCancelDlg}>
        <DialogTitle>Confirmar cancelamento</DialogTitle>
        <DialogContent>
          <Typography variant="body2" mb={1.5}>
            Digite a senha para cancelar este item do pedido.
          </Typography>
          <TextField
            autoFocus
            type="password"
            label="Senha"
            fullWidth
            value={cancelDlg.senha}
            onChange={(e) => setCancelDlg((s) => ({ ...s, senha: e.target.value, error: "" }))}
            onKeyDown={(e) => { if (e.key === "Enter") confirmCancel(); }}
            disabled={cancelDlg.working}
            error={!!cancelDlg.error}
            helperText={cancelDlg.error || " "}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={closeCancelDlg} disabled={cancelDlg.working}>Fechar</Button>
          <Button variant="contained" onClick={confirmCancel} disabled={cancelDlg.working}>
            {cancelDlg.working ? "Cancelando..." : "Confirmar"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={moveDlg.open} onClose={moveDlg.working ? undefined : closeMoveDlg}>
        <DialogTitle>Mover pedido para outra mesa</DialogTitle>
        <DialogContent>
          <Box display="grid" gap={1.25} mt={0.5}>
            <TextField
              label="Mesa destino (número)"
              type="number"
              value={moveDlg.destNumber}
              onChange={(e) => setMoveDlg((s) => ({ ...s, destNumber: e.target.value, error: "" }))}
              disabled={moveDlg.working}
            />
            <TextField
              type="password"
              label="Senha"
              value={moveDlg.senha}
              onChange={(e) => setMoveDlg((s) => ({ ...s, senha: e.target.value, error: "" }))}
              disabled={moveDlg.working}
              helperText={moveDlg.error || " "}
              error={!!moveDlg.error}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeMoveDlg} disabled={moveDlg.working}>Fechar</Button>
          <Button variant="contained" onClick={confirmMove} disabled={moveDlg.working}>
            {moveDlg.working ? "Movendo..." : "Confirmar"}
          </Button>
        </DialogActions>
      </Dialog>

    </Box>
  );
}

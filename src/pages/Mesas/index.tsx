import { useEffect, useState, useCallback } from "react";
import {
  Box,
  Button,
  Container,
  Dialog,
  DialogContent,
  DialogTitle,
  Typography,
  CircularProgress,
  Chip,
} from "@mui/material";
import Grid from "@mui/material/Grid"; // Grid v2 separado
import { collection, getDocs, where, query } from "firebase/firestore";
import { db } from "../../../firebase-config";
import PedidosMesa from "../PedidosMesa";
import CloseTableDialog from "../../components/modals/CloseTableDialog";
import CloseIcon from "@mui/icons-material/Close";

// Paleta churrasco
const RED = "#b71c1c";
const RED_DARK = "#7f0000";
const GREEN = "#2e7d32";
const GREEN_DARK = "#1b5e20";
const BROWN = "#4e342e";
const BEIGE = "#fff5f2";

interface Mesa {
  id: string;
  number: number;
  status: "livre" | "ocupada";
}

export default function Mesas() {
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [mesasComPedidoAtivo, setMesasComPedidoAtivo] = useState<Set<string>>(new Set());
  const [mesaSelecionada, setMesaSelecionada] = useState<Mesa | null>(null);
  const [loading, setLoading] = useState(true);
  const [closeOpen, setCloseOpen] = useState(false);

  const fetchMesas = useCallback(async (): Promise<Mesa[]> => {
    const snapshot = await getDocs(collection(db, "mesas"));
    const data: Mesa[] = [];
    snapshot.forEach((doc) => {
      data.push({ id: doc.id, ...(doc.data() as Omit<Mesa, "id">) } as Mesa);
    });

    data.sort((a, b) => Number(a.number) - Number(b.number));

    setMesas(data);
    return data;
  }, []);

  const fetchMesasComPedidos = useCallback(async (mesas: Mesa[]) => {
    const activeSet = new Set<string>();
    await Promise.all(
      mesas.map(async (m) => {
        const pedidosRef = collection(db, "mesas", m.id, "pedidos");
        const q = query(pedidosRef, where("isFinalized", "==", false));
        const snap = await getDocs(q);
        if (!snap.empty) activeSet.add(m.id);
      })
    );
    setMesasComPedidoAtivo(activeSet);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const mesasData = await fetchMesas();
    await fetchMesasComPedidos(mesasData);
    setLoading(false);
  }, [fetchMesas, fetchMesasComPedidos]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const mesaTemPedidoAtivo = (mesa: Mesa) => mesasComPedidoAtivo.has(mesa.id);

  if (loading) {
    return (
      <Container>
        <Box display="flex" justifyContent="center" mt={4}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  const totalLivres = mesas.filter((m) => m.status === "livre" && !mesasComPedidoAtivo.has(m.id)).length;
  const totalOcupadas = mesas.length - totalLivres;

  return (
    <Container>
      {/* Header */}
      <Box display="flex" alignItems="center" justifyContent="space-between" mt={2} mb={2} gap={2}>
        <Typography variant="h4" fontWeight={800} sx={{ color: RED }}>
          Mesas
        </Typography>

        <Box display="flex" gap={1} flexWrap="wrap" alignItems="center">
          <Chip
            label={`Livres: ${totalLivres}`}
            sx={{ bgcolor: BEIGE, border: "1px solid #f1e0dc", color: BROWN, fontWeight: 700 }}
          />
          <Chip
            label={`Ocupadas: ${totalOcupadas}`}
            sx={{ bgcolor: "#ffe0e0", border: "1px solid #ffcccc", color: RED, fontWeight: 700 }}
          />
          <Button
            variant="outlined"
            onClick={refresh}
            sx={{
              borderColor: BROWN,
              color: BROWN,
              "&:hover": { borderColor: BROWN, bgcolor: "rgba(78,52,46,0.06)" },
            }}
          >
            Atualizar
          </Button>
        </Box>
      </Box>

      {/* Legenda */}
      <Box
        mb={2}
        sx={{ p: 1.5, bgcolor: BEIGE, borderRadius: 2, border: "1px solid #f1e0dc", display: "flex", gap: 2, flexWrap: "wrap" }}
      >
        <Box display="flex" alignItems="center" gap={1}>
          <Box sx={{ width: 16, height: 16, bgcolor: GREEN, borderRadius: 0.75 }} />
          <Typography variant="body2" color="text.secondary">Livre</Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Box sx={{ width: 16, height: 16, bgcolor: RED, borderRadius: 0.75 }} />
          <Typography variant="body2" color="text.secondary">Ocupada / com pedido ativo</Typography>
        </Box>
      </Box>

      {/* Grade de mesas */}
      <Grid container spacing={2}>
        {mesas.map((mesa) => {
          const ocupadaPorStatus = mesa.status === "ocupada";
          const temPedido = mesaTemPedidoAtivo(mesa);
          const isOcupada = ocupadaPorStatus || temPedido;

          return (
            <Grid size={{ xs: 6, sm: 4, md: 3, lg: 2 }}>
              <Button
                fullWidth
                onClick={() => setMesaSelecionada(mesa)}
                sx={{
                  height: 72,
                  fontWeight: 800,
                  borderRadius: 2,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                  textTransform: "none",
                  color: "#fff",
                  bgcolor: isOcupada ? RED : GREEN,
                  "&:hover": {
                    bgcolor: isOcupada ? RED_DARK : GREEN_DARK,
                    transform: "translateY(-2px)",
                    boxShadow: "0 6px 16px rgba(0,0,0,0.18)",
                  },
                }}
              >
                Mesa {mesa.number}
              </Button>

              {/* Badge pequeno (opcional) */}
              {temPedido && (
                <Typography
                  variant="caption"
                  sx={{ display: "block", textAlign: "center", mt: 0.5, color: RED, fontWeight: 700 }}
                >
                  pedido em aberto
                </Typography>
              )}
            </Grid>
          );
        })}
      </Grid>

      {/* Dialog de pedidos da mesa */}
      <Dialog
        fullScreen
        open={!!mesaSelecionada}
        disableEscapeKeyDown
        onClose={(_, reason) => {
          if (reason === "backdropClick" || reason === "escapeKeyDown") return;
          setMesaSelecionada(null);
          void refresh();
        }}
      >
        <DialogTitle
          sx={{
            fontSize: "1.6rem",
            fontWeight: 800,
            color: "#fff",
            bgcolor: RED,
            py: 1.5,
          }}
        >
          Mesa {mesaSelecionada?.number}

          <Box sx={{ position: "absolute", top: 8, right: 8 }}>
            <Button
              variant="outlined"
              size="small"
              onClick={() => {
                setMesaSelecionada(null);
                void refresh();
              }}
              sx={{
                color: "#fff",
                borderColor: "rgba(255,255,255,0.6)",
                "&:hover": { borderColor: "#fff", bgcolor: "rgba(255,255,255,0.12)" },
              }}
              startIcon={<CloseIcon sx={{ color: "#fff" }} />}
            >
              Fechar
            </Button>
          </Box>
        </DialogTitle>

        <DialogContent sx={{ p: { xs: 2, md: 3 } }}>
          {mesaSelecionada && <PedidosMesa mesa={mesaSelecionada} onUpdate={refresh} onRequestCloseTable={() => setCloseOpen(true)} />}
        </DialogContent>

      </Dialog>

      {/* Modal de fechamento */}
      <CloseTableDialog
        open={closeOpen}
        mesa={mesaSelecionada}
        onClose={() => setCloseOpen(false)}
        onFinished={async () => {
          setCloseOpen(false);
          setMesaSelecionada(null);
          await refresh();
        }}
      />
    </Container>
  );
}

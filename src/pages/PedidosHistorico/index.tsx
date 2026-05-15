import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../../../firebase-config";
import HistoryIcon from "@mui/icons-material/History";
import SearchIcon from "@mui/icons-material/Search";
import RefreshIcon from "@mui/icons-material/Refresh";

const RED = "#b71c1c";
const RED_DARK = "#7f0000";
const BROWN = "#4e342e";
const BEIGE = "#fff5f2";

interface Mesa {
  id: string;
  number: number;
  status: "livre" | "ocupada";
}

interface PedidoItem {
  itemId?: string;
  nome?: string;
  observacao?: string;
  ponto?: string;
  preco?: number;
  quantidade?: number;
  sectorId?: string;
}

interface PedidoHistorico {
  id: string;
  mesaId: string;
  mesaNumber?: number;
  createdAt?: any;
  finishedAt?: any;
  isFinalized?: boolean;
  createdByEmail?: string;
  createdByName?: string;
  createdByRole?: string;
  createdByUid?: string;
  sectors?: string[];
  items?: PedidoItem[];
}

function formatDateTime(value: any) {
  if (!value) return "-";

  try {
    if (value?.toDate) {
      return value.toDate().toLocaleString("pt-BR");
    }

    if (value instanceof Date) {
      return value.toLocaleString("pt-BR");
    }

    return new Date(value).toLocaleString("pt-BR");
  } catch {
    return "-";
  }
}

function toDateInputValue(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTimestampAsDate(value: any): Date | null {
  if (!value) return null;

  try {
    if (value?.toDate) return value.toDate();
    if (value instanceof Date) return value;
    return new Date(value);
  } catch {
    return null;
  }
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value || 0);
}

function calcPedidoTotal(items?: PedidoItem[]) {
  if (!items?.length) return 0;
  return items.reduce((acc, item) => {
    const qtd = Number(item.quantidade || 0);
    const preco = Number(item.preco || 0);
    return acc + qtd * preco;
  }, 0);
}

function sameOrAfter(date: Date, start: Date) {
  return date.getTime() >= start.getTime();
}

function sameOrBefore(date: Date, end: Date) {
  return date.getTime() <= end.getTime();
}

function buildStartOfDay(dateStr: string) {
  return new Date(`${dateStr}T00:00:00`);
}

function buildEndOfDay(dateStr: string) {
  return new Date(`${dateStr}T23:59:59.999`);
}

function PedidoCard({ pedido }: { pedido: PedidoHistorico }) {
  const total = calcPedidoTotal(pedido.items);

  return (
    <Card
      sx={{
        borderRadius: 3,
        border: "1px solid #f1e0dc",
        boxShadow: "0 4px 14px rgba(0,0,0,0.06)",
      }}
    >
      <CardContent>
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems={{ xs: "flex-start", md: "center" }}
          flexDirection={{ xs: "column", md: "row" }}
          gap={1.5}
          mb={2}
        >
          <Box>
            <Typography fontWeight={800} fontSize="1rem" color={BROWN}>
              Mesa {pedido.mesaNumber ?? "-"} • Pedido #{pedido.id.slice(0, 8).toUpperCase()}
            </Typography>

            <Typography variant="body2" color="text.secondary">
              Aberto em: {formatDateTime(pedido.createdAt)}
            </Typography>

            <Typography variant="body2" color="text.secondary">
              Finalizado em: {formatDateTime(pedido.finishedAt)}
            </Typography>

            {pedido.createdByName && (
              <Typography variant="body2" color="text.secondary">
                Atendente: {pedido.createdByName} {pedido.createdByRole ? `(${pedido.createdByRole})` : ""}
              </Typography>
            )}
          </Box>

          <Stack direction="row" spacing={1} flexWrap="wrap">
            <Chip
              label={formatMoney(total)}
              sx={{
                bgcolor: "#ffe9e9",
                color: RED,
                fontWeight: 800,
                border: "1px solid #ffd1d1",
              }}
            />
            <Chip
              label={`${pedido.items?.length || 0} item(ns)`}
              sx={{
                bgcolor: BEIGE,
                color: BROWN,
                fontWeight: 700,
                border: "1px solid #f1e0dc",
              }}
            />
          </Stack>
        </Box>

        <Divider sx={{ mb: 2 }} />

        <Stack spacing={1.2}>
          {pedido.items?.map((item, index) => {
            const subtotal = Number(item.quantidade || 0) * Number(item.preco || 0);

            return (
              <Box
                key={`${pedido.id}-${index}`}
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  bgcolor: "#faf7f6",
                  border: "1px solid #f1e0dc",
                }}
              >
                <Box
                  display="flex"
                  justifyContent="space-between"
                  alignItems={{ xs: "flex-start", sm: "center" }}
                  flexDirection={{ xs: "column", sm: "row" }}
                  gap={1}
                >
                  <Box>
                    <Typography fontWeight={700}>
                      {item.quantidade || 0}x {item.nome || "Item"}
                    </Typography>

                    {!!item.observacao && (
                      <Typography variant="body2" color="text.secondary">
                        Observação: {item.observacao}
                      </Typography>
                    )}

                    {!!item.ponto && (
                      <Typography variant="body2" color="text.secondary">
                        Ponto: {item.ponto}
                      </Typography>
                    )}
                  </Box>

                  <Box textAlign={{ xs: "left", sm: "right" }}>
                    <Typography variant="body2" color="text.secondary">
                      Unitário: {formatMoney(Number(item.preco || 0))}
                    </Typography>
                    <Typography fontWeight={800} color={BROWN}>
                      {formatMoney(subtotal)}
                    </Typography>
                  </Box>
                </Box>
              </Box>
            );
          })}
        </Stack>
      </CardContent>
    </Card>
  );
}

export default function HistoricoMesas() {
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [pedidos, setPedidos] = useState<PedidoHistorico[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingBusca, setLoadingBusca] = useState(false);

  const today = new Date();

  const [dataInicial, setDataInicial] = useState(toDateInputValue(today));
  const [dataFinal, setDataFinal] = useState(toDateInputValue(today));
  const [mesaFiltro, setMesaFiltro] = useState<string>("todas");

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

  const fetchHistorico = useCallback(async () => {
    setLoadingBusca(true);

    try {
      const mesasData = mesas.length ? mesas : await fetchMesas();
      const pedidosFinalizados: PedidoHistorico[] = [];

      await Promise.all(
        mesasData.map(async (mesa) => {
          const pedidosRef = collection(db, "mesas", mesa.id, "pedidos");
          const q = query(pedidosRef, where("isFinalized", "==", true));
          const snap = await getDocs(q);

          snap.forEach((doc) => {
            pedidosFinalizados.push({
              id: doc.id,
              mesaId: mesa.id,
              mesaNumber: mesa.number,
              ...(doc.data() as Omit<PedidoHistorico, "id" | "mesaId" | "mesaNumber">),
            });
          });
        })
      );

      pedidosFinalizados.sort((a, b) => {
        const dateA = getTimestampAsDate(a.finishedAt || a.createdAt)?.getTime() || 0;
        const dateB = getTimestampAsDate(b.finishedAt || b.createdAt)?.getTime() || 0;
        return dateB - dateA;
      });

      setPedidos(pedidosFinalizados);
    } finally {
      setLoadingBusca(false);
    }
  }, [fetchMesas, mesas]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      await fetchMesas();
      setLoading(false);
    }

    load();
  }, [fetchMesas]);

  useEffect(() => {
    if (!loading) {
      void fetchHistorico();
    }
  }, [loading, fetchHistorico]);

  const pedidosFiltrados = useMemo(() => {
    const start = buildStartOfDay(dataInicial);
    const end = buildEndOfDay(dataFinal);

    return pedidos.filter((pedido) => {
      const finishedDate = getTimestampAsDate(pedido.finishedAt || pedido.createdAt);
      if (!finishedDate) return false;

      const dentroPeriodo =
        sameOrAfter(finishedDate, start) && sameOrBefore(finishedDate, end);

      const mesaOk =
        mesaFiltro === "todas" ? true : pedido.mesaId === mesaFiltro;

      return dentroPeriodo && mesaOk;
    });
  }, [pedidos, dataInicial, dataFinal, mesaFiltro]);

  const totalPedidos = pedidosFiltrados.length;
  const totalValor = pedidosFiltrados.reduce(
    (acc, pedido) => acc + calcPedidoTotal(pedido.items),
    0
  );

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
    <Container maxWidth="xl">
      <Box
        display="flex"
        alignItems="center"
        justifyContent="space-between"
        mt={2}
        mb={2}
        gap={2}
        flexWrap="wrap"
      >
        <Box display="flex" alignItems="center" gap={1.5}>
          <HistoryIcon sx={{ color: RED, fontSize: 30 }} />
          <Typography variant="h4" fontWeight={800} sx={{ color: RED }}>
            Histórico de Pedidos das Mesas
          </Typography>
        </Box>

        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={fetchHistorico}
          sx={{
            borderColor: BROWN,
            color: BROWN,
            "&:hover": {
              borderColor: BROWN,
              bgcolor: "rgba(78,52,46,0.06)",
            },
          }}
        >
          Atualizar
        </Button>
      </Box>

      <Card
        sx={{
          mb: 3,
          borderRadius: 3,
          border: "1px solid #f1e0dc",
          boxShadow: "0 4px 14px rgba(0,0,0,0.05)",
        }}
      >
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                fullWidth
                label="Data inicial"
                type="date"
                value={dataInicial}
                onChange={(e) => setDataInicial(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>

            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                fullWidth
                label="Data final"
                type="date"
                value={dataFinal}
                onChange={(e) => setDataFinal(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>

            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                fullWidth
                select
                label="Mesa"
                value={mesaFiltro}
                onChange={(e) => setMesaFiltro(e.target.value)}
              >
                <MenuItem value="todas">Todas</MenuItem>
                {mesas.map((mesa) => (
                  <MenuItem key={mesa.id} value={mesa.id}>
                    Mesa {mesa.number}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            <Grid size={{ xs: 12, md: 3 }}>
              <Button
                fullWidth
                variant="contained"
                startIcon={<SearchIcon />}
                onClick={fetchHistorico}
                sx={{
                  height: 56,
                  textTransform: "none",
                  fontWeight: 800,
                  borderRadius: 2,
                  bgcolor: RED,
                  "&:hover": { bgcolor: RED_DARK },
                }}
              >
                Recarregar histórico
              </Button>
            </Grid>
          </Grid>

          <Stack direction="row" spacing={1} mt={2} flexWrap="wrap">
            <Chip
              label={`Pedidos: ${totalPedidos}`}
              sx={{
                bgcolor: BEIGE,
                border: "1px solid #f1e0dc",
                color: BROWN,
                fontWeight: 700,
              }}
            />
            <Chip
              label={`Total vendido: ${formatMoney(totalValor)}`}
              sx={{
                bgcolor: "#ffe9e9",
                border: "1px solid #ffd1d1",
                color: RED,
                fontWeight: 800,
              }}
            />
          </Stack>
        </CardContent>
      </Card>

      {loadingBusca ? (
        <Box display="flex" justifyContent="center" mt={4}>
          <CircularProgress />
        </Box>
      ) : pedidosFiltrados.length === 0 ? (
        <Box
          sx={{
            p: 3,
            borderRadius: 3,
            border: "1px solid #f1e0dc",
            bgcolor: "#fff",
          }}
        >
          <Typography fontWeight={800} color={BROWN} mb={1}>
            Nenhum pedido encontrado
          </Typography>
          <Typography color="text.secondary">
            Não existem pedidos finalizados para o filtro selecionado.
          </Typography>
        </Box>
      ) : (
        <Stack spacing={2}>
          {pedidosFiltrados.map((pedido) => (
            <PedidoCard key={`${pedido.mesaId}-${pedido.id}`} pedido={pedido} />
          ))}
        </Stack>
      )}
    </Container>
  );
}
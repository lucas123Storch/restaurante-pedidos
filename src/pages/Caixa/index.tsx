import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  TextField,
  Button,
  CircularProgress,
  Divider,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Chip,
} from "@mui/material";
import Grid from "@mui/material/Grid"; // usar Grid com container/item
import {
  getDocs,
  query as fsQuery,
  where,
  Timestamp,
  collection,
  orderBy,
} from "firebase/firestore";
import { db } from "../../../firebase-config";

/* ===== Paleta churrasco ===== */
const RED = "#b71c1c";
const RED_DARK = "#7f0000";
const BROWN = "#4e342e";
const BEIGE = "#fff5f2";

type MetodoPagamento = "dinheiro" | "cartao" | "pix" | "outro";

interface PedidoItem {
  itemId: string;
  nome: string;
  preco: number;
  quantidade: number;
}
interface FechamentoDoc {
  id: string;
  mesaNumber: number;
  closedAt: Timestamp;
  items: PedidoItem[];
  subtotal: number;
  pagamentos: { method: MetodoPagamento; amount: number; note?: string }[];
  pago: number;
  troco: number;
}

function startEndOfDay(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map((n) => Number(n));
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const end = new Date(y, m - 1, d, 23, 59, 59, 999);
  return { start, end };
}
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Caixa() {
  const [dataSel, setDataSel] = useState<string>(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  });

  const [loading, setLoading] = useState(true);
  const [fechamentos, setFechamentos] = useState<FechamentoDoc[]>([]);

  const carregar = async (dateStr: string) => {
    const { start, end } = startEndOfDay(dateStr);
    setLoading(true);
    try {
      const qy = fsQuery(
        collection(db, "fechamentos"),
        where("closedAt", ">=", Timestamp.fromDate(start)),
        where("closedAt", "<=", Timestamp.fromDate(end)),
        orderBy("closedAt", "asc")
      );
      const snap = await getDocs(qy);
      const list: FechamentoDoc[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
      list.sort((a, b) => (a.closedAt?.toMillis?.() ?? 0) - (b.closedAt?.toMillis?.() ?? 0));
      setFechamentos(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void carregar(dataSel);
  }, [dataSel]);

  const totais = useMemo(() => {
    const base = {
      bruto: 0,
      porMetodo: { dinheiro: 0, cartao: 0, pix: 0, outro: 0 } as Record<MetodoPagamento, number>,
      pago: 0,
      troco: 0,
      qtdFechamentos: fechamentos.length,
    };
    for (const f of fechamentos) {
      base.bruto += Number(f.subtotal) || 0;
      base.pago += Number(f.pago) || 0;
      base.troco += Number(f.troco) || 0;
      for (const p of f.pagamentos || []) {
        const method = (p.method || "outro") as MetodoPagamento;
        base.porMetodo[method] = (base.porMetodo[method] || 0) + (Number(p.amount) || 0);
      }
    }
    return base;
  }, [fechamentos]);

  const voltarHoje = () => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    setDataSel(`${yyyy}-${mm}-${dd}`);
  };

  return (
    <Container>
      {/* Header */}
      <Box display="flex" alignItems="center" justifyContent="space-between" mt={2} mb={3} gap={2}>
        <Box>
          <Typography variant="h4" fontWeight={800} sx={{ color: RED }}>
            Caixa
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {totais.qtdFechamentos} {totais.qtdFechamentos === 1 ? "fechamento" : "fechamentos"} •{" "}
            Faturamento bruto: <strong style={{ color: BROWN }}>{brl(totais.bruto)}</strong>
          </Typography>
        </Box>

        <Box display="flex" gap={1}>
          <TextField
            type="date"
            size="small"
            value={dataSel}
            onChange={(e) => setDataSel(e.target.value)}
            sx={{ bgcolor: BEIGE, borderRadius: 1, "& input": { py: 1 } }}
          />
          <Button
            variant="contained"
            onClick={voltarHoje}
            sx={{ bgcolor: RED, "&:hover": { bgcolor: RED_DARK }, fontWeight: 800 }}
          >
            Hoje
          </Button>
        </Box>
      </Box>

      {loading ? (
        <Box display="flex" justifyContent="center" mt={4}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          {/* Resumo */}
          <Grid container spacing={2} alignItems="stretch">
            <Grid size={{ xs: 12, sm: 6, md: 4 }}>
              <Card
                sx={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  borderRadius: 2,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                }}
              >
                <CardContent sx={{ flexGrow: 1 }}>
                  <Typography color="text.secondary" variant="body2">
                    Faturamento bruto
                  </Typography>
                  <Typography variant="h5" fontWeight={800} sx={{ color: BROWN }}>
                    {brl(totais.bruto)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {totais.qtdFechamentos} fechamento(s)
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 4 }}>
              <Card
                sx={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  borderRadius: 2,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                }}
              >
                <CardContent sx={{ flexGrow: 1 }}>
                  <Typography color="text.secondary" variant="body2">
                    Pago
                  </Typography>
                  <Typography variant="h5" fontWeight={800} sx={{ color: BROWN }}>
                    {brl(totais.pago)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Troco: {brl(totais.troco)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, sm: 12, md: 4 }}>
              <Card
                sx={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  borderRadius: 2,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                }}
              >
                <CardContent sx={{ flexGrow: 1 }}>
                  <Typography color="text.secondary" variant="body2">
                    Por forma de pagamento
                  </Typography>
                  <Box display="flex" gap={1} flexWrap="wrap" mt={1}>
                    <Chip
                      label={`Dinheiro: ${brl(totais.porMetodo.dinheiro)}`}
                      sx={{ bgcolor: BEIGE, border: "1px solid #f1e0dc", color: BROWN, fontWeight: 700 }}
                    />
                    <Chip
                      label={`Cartão: ${brl(totais.porMetodo.cartao)}`}
                      sx={{ bgcolor: BEIGE, border: "1px solid #f1e0dc", color: BROWN, fontWeight: 700 }}
                    />
                    <Chip
                      label={`PIX: ${brl(totais.porMetodo.pix)}`}
                      sx={{ bgcolor: BEIGE, border: "1px solid #f1e0dc", color: BROWN, fontWeight: 700 }}
                    />
                    <Chip
                      label={`Outro: ${brl(totais.porMetodo.outro)}`}
                      sx={{ bgcolor: BEIGE, border: "1px solid #f1e0dc", color: BROWN, fontWeight: 700 }}
                    />
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Divider sx={{ my: 3 }} />

          {/* Lista de fechamentos do dia */}
          <Typography variant="h6" fontWeight={800} sx={{ color: BROWN }} mb={1}>
            Fechamentos do dia
          </Typography>

          {fechamentos.length === 0 ? (
            <Box
              textAlign="center"
              py={6}
              sx={{ bgcolor: BEIGE, borderRadius: 2, border: "1px dashed #e6cfc7" }}
            >
              <Typography variant="h6" fontWeight={700} sx={{ color: BROWN, mb: 1 }}>
                Nenhum fechamento encontrado
              </Typography>
              <Typography color="text.secondary">Escolha outra data ou aguarde novos fechamentos.</Typography>
            </Box>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Hora</TableCell>
                  <TableCell>Mesa</TableCell>
                  <TableCell align="right">Subtotal</TableCell>
                  <TableCell>Pagamentos</TableCell>
                  <TableCell align="right">Troco</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {fechamentos.map((f) => (
                  <TableRow key={f.id} hover>
                    <TableCell>{f.closedAt?.toDate?.().toLocaleTimeString?.() ?? "--:--"}</TableCell>
                    <TableCell>#{f.mesaNumber}</TableCell>
                    <TableCell align="right">{brl(Number(f.subtotal) || 0)}</TableCell>
                    <TableCell>
                      <Box display="flex" gap={1} flexWrap="wrap">
                        {(f.pagamentos || []).map((p, idx) => (
                          <Chip
                            key={idx}
                            variant="outlined"
                            size="small"
                            label={`${p.method.toUpperCase()}: ${brl(Number(p.amount) || 0)}`}
                            sx={{ fontWeight: 700 }}
                          />
                        ))}
                      </Box>
                    </TableCell>
                    <TableCell align="right">{brl(Number(f.troco) || 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </Container>
  );
}

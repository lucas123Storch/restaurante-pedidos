// src/pages/Dashboard.tsx
import { useEffect, useMemo, useState, useCallback } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import {
  collection,
  getDocs,
  query as fsQuery,
  where,
  orderBy,
  Timestamp,
} from "firebase/firestore";
import { db } from "../../../firebase-config";

// ===== Paleta churrasco =====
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

const brl = (v: number) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function startEndOfDay(date: Date) {
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  const start = new Date(y, m, d, 0, 0, 0, 0);
  const end = new Date(y, m, d, 23, 59, 59, 999);
  return { start, end };
}

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [fechamentosHoje, setFechamentosHoje] = useState<FechamentoDoc[]>([]);
  const [mesasAtivasSet, setMesasAtivasSet] = useState<Set<string>>(new Set());

  const carregarDados = useCallback(async () => {
    setLoading(true);
    try {
      // -------- Fechamentos do dia --------
      const now = new Date();
      const { start, end } = startEndOfDay(now);
      const q = fsQuery(
        collection(db, "fechamentos"),
        where("closedAt", ">=", Timestamp.fromDate(start)),
        where("closedAt", "<=", Timestamp.fromDate(end)),
        orderBy("closedAt", "asc")
      );
      const snap = await getDocs(q);
      const list: FechamentoDoc[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
      setFechamentosHoje(list);

      // -------- Mesas ativas (pedido não finalizado) --------
      const mesasSnap = await getDocs(collection(db, "mesas"));
      const activeSet = new Set<string>();
      for (const md of mesasSnap.docs) {
        const pedidosRef = collection(db, "mesas", md.id, "pedidos");
        // evitar index complexo: filtrar apenas isFinalized == false
        const atv = await getDocs(
          fsQuery(pedidosRef, where("isFinalized", "==", false))
        );
        if (!atv.empty) activeSet.add(md.id);
      }
      setMesasAtivasSet(activeSet);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void carregarDados();
  }, [carregarDados]);

  // ===== Agregações =====
  const kpis = useMemo(() => {
    const qtdFech = fechamentosHoje.length;
    const bruto = fechamentosHoje.reduce((s, f) => s + (Number(f.subtotal) || 0), 0);
    const ticketMedio = qtdFech > 0 ? bruto / qtdFech : 0;
    return {
      pedidosHoje: qtdFech,             // nº de pedidos fechados hoje
      mesasAtivas: mesasAtivasSet.size, // mesas com pedido aberto
      mesasFechadasDia: qtdFech,
      fechamentoBrutoDia: bruto,
      ticketMedio,
    };
  }, [fechamentosHoje, mesasAtivasSet]);

  const pagamentosDia = useMemo(() => {
    const base: Record<MetodoPagamento, number> = {
      dinheiro: 0,
      cartao: 0,
      pix: 0,
      outro: 0,
    };
    for (const f of fechamentosHoje) {
      for (const p of f.pagamentos || []) {
        const m = (p.method || "outro") as MetodoPagamento;
        base[m] = (base[m] || 0) + (Number(p.amount) || 0);
      }
    }
    return base;
  }, [fechamentosHoje]);

  const topItens = useMemo(() => {
    // soma quantidades e faturamento por itemId (ou nome, se preferir)
    const map = new Map<
      string,
      { itemId: string; nome: string; qtd: number; faturamento: number }
    >();

    for (const f of fechamentosHoje) {
      for (const it of f.items || []) {
        const key = it.itemId || it.nome;
        const cur = map.get(key);
        const incQtd = Number(it.quantidade) || 0;
        const incFat = (Number(it.preco) || 0) * incQtd;
        if (cur) {
          cur.qtd += incQtd;
          cur.faturamento += incFat;
        } else {
          map.set(key, {
            itemId: key,
            nome: it.nome,
            qtd: incQtd,
            faturamento: incFat,
          });
        }
      }
    }

    const arr = Array.from(map.values());
    arr.sort((a, b) => b.qtd - a.qtd || b.faturamento - a.faturamento);
    return arr;
  }, [fechamentosHoje]);

  if (loading) {
    return (
      <div>
        <Box display="flex" justifyContent="space-between" alignItems="center" mt={2} mb={2}>
          <Typography variant="h4" fontWeight={800} sx={{ color: RED }}>
            Dashboard
          </Typography>
          <Button
            variant="outlined"
            disabled
            sx={{ borderColor: BROWN, color: BROWN }}
          >
            Atualizar
          </Button>
        </Box>
        <Box display="flex" justifyContent="center" mt={6}>
          <CircularProgress />
        </Box>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mt={2} mb={2} gap={2}>
        <Box>
          <Typography variant="h4" fontWeight={800} sx={{ color: RED }}>
            Dashboard
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Visão geral do dia • Última atualização agora
          </Typography>
        </Box>
        <Button
          variant="contained"
          onClick={() => void carregarDados()}
          sx={{ bgcolor: RED, "&:hover": { bgcolor: RED_DARK }, fontWeight: 800 }}
        >
          Atualizar
        </Button>
      </Box>

      {/* KPIs */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2.4 as any }}>
          <Card sx={{ borderRadius: 2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <CardContent>
              <Typography color="text.secondary" variant="body2">
                Pedidos de hoje
              </Typography>
              <Typography variant="h5" fontWeight={800} sx={{ color: BROWN }}>
                {kpis.pedidosHoje}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2.4 as any }}>
          <Card sx={{ borderRadius: 2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <CardContent>
              <Typography color="text.secondary" variant="body2">
                Mesas ativas
              </Typography>
              <Typography variant="h5" fontWeight={800} sx={{ color: BROWN }}>
                {kpis.mesasAtivas}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2.4 as any }}>
          <Card sx={{ borderRadius: 2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <CardContent>
              <Typography color="text.secondary" variant="body2">
                Mesas fechadas no dia
              </Typography>
              <Typography variant="h5" fontWeight={800} sx={{ color: BROWN }}>
                {kpis.mesasFechadasDia}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 6, lg: 2.4 as any }}>
          <Card sx={{ borderRadius: 2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <CardContent>
              <Typography color="text.secondary" variant="body2">
                Fechamento bruto no dia
              </Typography>
              <Typography variant="h5" fontWeight={800} sx={{ color: BROWN }}>
                {brl(kpis.fechamentoBrutoDia)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 6, lg: 2.4 as any }}>
          <Card sx={{ borderRadius: 2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <CardContent>
              <Typography color="text.secondary" variant="body2">
                Ticket médio
              </Typography>
              <Typography variant="h5" fontWeight={800} sx={{ color: BROWN }}>
                {brl(kpis.ticketMedio)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Divider sx={{ my: 3 }} />

      {/* Tabelas */}
      <Grid container spacing={2}>
        {/* Top itens vendidos no dia */}
        <Grid size={{ xs: 12, md: 7 }}>
          <Card sx={{ borderRadius: 2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                <Typography variant="h6" fontWeight={800} sx={{ color: BROWN }}>
                  Top itens vendidos no dia
                </Typography>
                <Chip
                  label={`${topItens.length} item(ns)`}
                  sx={{ bgcolor: BEIGE, border: "1px solid #f1e0dc", color: BROWN, fontWeight: 700 }}
                  size="small"
                />
              </Box>
              {topItens.length === 0 ? (
                <Typography color="text.secondary">Sem vendas hoje.</Typography>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Item</TableCell>
                      <TableCell align="right">Qtd</TableCell>
                      <TableCell align="right">Faturamento</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {topItens.map((it) => (
                      <TableRow key={it.itemId} hover>
                        <TableCell>{it.nome}</TableCell>
                        <TableCell align="right">{it.qtd}</TableCell>
                        <TableCell align="right">{brl(it.faturamento)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Pagamentos do dia */}
        <Grid size={{ xs: 12, md: 5 }}>
          <Card sx={{ borderRadius: 2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <CardContent>
              <Typography variant="h6" fontWeight={800} sx={{ color: BROWN }} mb={1}>
                Pagamentos do dia
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Método</TableCell>
                    <TableCell align="right">Valor</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  <TableRow hover>
                    <TableCell>Dinheiro</TableCell>
                    <TableCell align="right">{brl(pagamentosDia.dinheiro)}</TableCell>
                  </TableRow>
                  <TableRow hover>
                    <TableCell>Cartão</TableCell>
                    <TableCell align="right">{brl(pagamentosDia.cartao)}</TableCell>
                  </TableRow>
                  <TableRow hover>
                    <TableCell>PIX</TableCell>
                    <TableCell align="right">{brl(pagamentosDia.pix)}</TableCell>
                  </TableRow>
                  <TableRow hover>
                    <TableCell>Outro</TableCell>
                    <TableCell align="right">{brl(pagamentosDia.outro)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>
                      <strong>Total</strong>
                    </TableCell>
                    <TableCell align="right">
                      <strong>
                        {brl(
                          pagamentosDia.dinheiro +
                            pagamentosDia.cartao +
                            pagamentosDia.pix +
                            pagamentosDia.outro
                        )}
                      </strong>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </div>
  );
}

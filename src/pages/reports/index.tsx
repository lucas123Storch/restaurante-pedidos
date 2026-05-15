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
import Grid from "@mui/material/Grid";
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

function startOfDay(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map((n) => Number(n));
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function endOfDay(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map((n) => Number(n));
  return new Date(y, m - 1, d, 23, 59, 59, 999);
}

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Relatorios() {
  const hoje = useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const [inicio, setInicio] = useState<string>(hoje);
  const [fim, setFim] = useState<string>(hoje);
  const [loading, setLoading] = useState(false);
  const [fechamentos, setFechamentos] = useState<FechamentoDoc[]>([]);

  const buscar = async () => {
    if (!inicio || !fim) return;
    setLoading(true);
    try {
      const start = startOfDay(inicio);
      const end = endOfDay(fim);

      const qy = fsQuery(
        collection(db, "fechamentos"),
        where("closedAt", ">=", Timestamp.fromDate(start)),
        where("closedAt", "<=", Timestamp.fromDate(end)),
        orderBy("closedAt", "asc")
      );
      const snap = await getDocs(qy);

      const list: FechamentoDoc[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
      list.sort(
        (a, b) =>
          (a.closedAt?.toMillis?.() ?? 0) -
          (b.closedAt?.toMillis?.() ?? 0)
      );
      setFechamentos(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void buscar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Totais do período
  const totaisPeriodo = useMemo(() => {
    const base = {
      bruto: 0,
      pago: 0,
      troco: 0,
      qtdFechamentos: fechamentos.length,
      porMetodo: {
        dinheiro: 0,
        cartao: 0,
        pix: 0,
        outro: 0,
      } as Record<MetodoPagamento, number>,
    };

    for (const f of fechamentos) {
      base.bruto += Number(f.subtotal) || 0;
      base.pago += Number(f.pago) || 0;
      base.troco += Number(f.troco) || 0;
      for (const p of f.pagamentos || []) {
        const method = (p.method || "outro") as MetodoPagamento;
        base.porMetodo[method] =
          (base.porMetodo[method] || 0) + (Number(p.amount) || 0);
      }
    }

    return base;
  }, [fechamentos]);

  // Agrupado por dia: quantidade de vendas e valores
  const porDia = useMemo(() => {
    const map = new Map<
      string,
      {
        data: string;
        qtdFechamentos: number;
        bruto: number;
        pago: number;
        troco: number;
      }
    >();

    for (const f of fechamentos) {
      const dt = f.closedAt?.toDate?.();
      if (!dt) continue;
      const yyyy = dt.getFullYear();
      const mm = String(dt.getMonth() + 1).padStart(2, "0");
      const dd = String(dt.getDate()).padStart(2, "0");
      const key = `${yyyy}-${mm}-${dd}`;

      if (!map.has(key)) {
        map.set(key, {
          data: key,
          qtdFechamentos: 0,
          bruto: 0,
          pago: 0,
          troco: 0,
        });
      }

      const entry = map.get(key)!;
      entry.qtdFechamentos += 1;
      entry.bruto += Number(f.subtotal) || 0;
      entry.pago += Number(f.pago) || 0;
      entry.troco += Number(f.troco) || 0;
    }

    // ordenar por data crescente
    return Array.from(map.values()).sort((a, b) =>
      a.data.localeCompare(b.data)
    );
  }, [fechamentos]);

  const resumoMetodos = useMemo(() => {
    const base: Record<
      MetodoPagamento,
      { method: MetodoPagamento; total: number; count: number }
    > = {
      dinheiro: { method: "dinheiro", total: 0, count: 0 },
      cartao: { method: "cartao", total: 0, count: 0 },
      pix: { method: "pix", total: 0, count: 0 },
      outro: { method: "outro", total: 0, count: 0 },
    };

    for (const f of fechamentos) {
      for (const p of f.pagamentos || []) {
        const method = (p.method || "outro") as MetodoPagamento;
        const valor = Number(p.amount) || 0;
        base[method].total += valor;
        base[method].count += 1;
      }
    }

    return Object.values(base);
  }, [fechamentos]);

  // NOVO: Agrupado por produto (período inteiro)
  const porProduto = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        nome: string;
        quantidade: number;
        total: number;
      }
    >();

    for (const f of fechamentos) {
      for (const item of f.items || []) {
        // chave única: tenta usar itemId, se não tiver usa o nome
        const key = item.itemId || item.nome;
        if (!map.has(key)) {
          map.set(key, {
            key,
            nome: item.nome,
            quantidade: 0,
            total: 0,
          });
        }
        const entry = map.get(key)!;
        const qtd = Number(item.quantidade) || 0;
        const preco = Number(item.preco) || 0;
        entry.quantidade += qtd;
        entry.total += preco * qtd;
      }
    }

    // ordena do maior faturamento para o menor
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [fechamentos]);

  const voltarHoje = () => {
    setInicio(hoje);
    setFim(hoje);
  };

  const periodoLabel =
    inicio === fim ? `Dia ${inicio}` : `De ${inicio} até ${fim}`;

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
            Relatórios
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {totaisPeriodo.qtdFechamentos}{" "}
            {totaisPeriodo.qtdFechamentos === 1
              ? "venda"
              : "vendas"}{" "}
            no período • Faturamento bruto:{" "}
            <strong style={{ color: BROWN }}>
              {brl(totaisPeriodo.bruto)}
            </strong>
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {periodoLabel}
          </Typography>
        </Box>

        <Box display="flex" gap={1} flexWrap="wrap" justifyContent="flex-end">
          <TextField
            type="date"
            size="small"
            label="Início"
            InputLabelProps={{ shrink: true }}
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            sx={{
              bgcolor: BEIGE,
              borderRadius: 1,
              "& input": { py: 1 },
              minWidth: 140,
            }}
          />
          <TextField
            type="date"
            size="small"
            label="Fim"
            InputLabelProps={{ shrink: true }}
            value={fim}
            onChange={(e) => setFim(e.target.value)}
            sx={{
              bgcolor: BEIGE,
              borderRadius: 1,
              "& input": { py: 1 },
              minWidth: 140,
            }}
          />
          <Button
            variant="outlined"
            onClick={voltarHoje}
            sx={{ fontWeight: 700, borderColor: RED, color: RED }}
          >
            Hoje
          </Button>
          <Button
            variant="contained"
            onClick={buscar}
            disabled={!inicio || !fim || loading}
            sx={{
              bgcolor: RED,
              "&:hover": { bgcolor: RED_DARK },
              fontWeight: 800,
            }}
          >
            {loading ? <CircularProgress size={20} /> : "Aplicar"}
          </Button>
        </Box>
      </Box>

      {loading ? (
        <Box display="flex" justifyContent="center" mt={4}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          {/* Resumo do período */}
          <Grid container spacing={2} alignItems="stretch">
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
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
                  <Typography
                    variant="h5"
                    fontWeight={800}
                    sx={{ color: BROWN }}
                  >
                    {brl(totaisPeriodo.bruto)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {totaisPeriodo.qtdFechamentos} venda(s)
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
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
                  <Typography
                    variant="h5"
                    fontWeight={800}
                    sx={{ color: BROWN }}
                  >
                    {brl(totaisPeriodo.pago)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Troco: {brl(totaisPeriodo.troco)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, sm: 12, md: 6 }}>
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
                    Por forma de pagamento (período)
                  </Typography>
                  <Box display="flex" gap={1} flexWrap="wrap" mt={1}>
                    <Chip
                      label={`Dinheiro: ${brl(
                        totaisPeriodo.porMetodo.dinheiro
                      )}`}
                      sx={{
                        bgcolor: BEIGE,
                        border: "1px solid #f1e0dc",
                        color: BROWN,
                        fontWeight: 700,
                      }}
                    />
                    <Chip
                      label={`Cartão: ${brl(
                        totaisPeriodo.porMetodo.cartao
                      )}`}
                      sx={{
                        bgcolor: BEIGE,
                        border: "1px solid #f1e0dc",
                        color: BROWN,
                        fontWeight: 700,
                      }}
                    />
                    <Chip
                      label={`PIX: ${brl(totaisPeriodo.porMetodo.pix)}`}
                      sx={{
                        bgcolor: BEIGE,
                        border: "1px solid #f1e0dc",
                        color: BROWN,
                        fontWeight: 700,
                      }}
                    />
                    <Chip
                      label={`Outro: ${brl(totaisPeriodo.porMetodo.outro)}`}
                      sx={{
                        bgcolor: BEIGE,
                        border: "1px solid #f1e0dc",
                        color: BROWN,
                        fontWeight: 700,
                      }}
                    />
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Divider sx={{ my: 3 }} />

          {/* Relatório: por dia */}
          <Typography
            variant="h6"
            fontWeight={800}
            sx={{ color: BROWN }}
            mb={1}
          >
            Vendas por dia no período
          </Typography>

          {porDia.length === 0 ? (
            <Box
              textAlign="center"
              py={6}
              sx={{
                bgcolor: BEIGE,
                borderRadius: 2,
                border: "1px dashed #e6cfc7",
              }}
            >
              <Typography
                variant="h6"
                fontWeight={700}
                sx={{ color: BROWN, mb: 1 }}
              >
                Nenhuma venda encontrada
              </Typography>
              <Typography color="text.secondary">
                Ajuste o período para visualizar os resultados.
              </Typography>
            </Box>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Data</TableCell>
                  <TableCell align="right">Qtd. vendas</TableCell>
                  <TableCell align="right">Faturamento bruto</TableCell>
                  <TableCell align="right">Pago</TableCell>
                  <TableCell align="right">Troco</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {porDia.map((linha) => (
                  <TableRow key={linha.data} hover>
                    <TableCell>{linha.data}</TableCell>
                    <TableCell align="right">
                      {linha.qtdFechamentos}
                    </TableCell>
                    <TableCell align="right">
                      {brl(linha.bruto)}
                    </TableCell>
                    <TableCell align="right">
                      {brl(linha.pago)}
                    </TableCell>
                    <TableCell align="right">
                      {brl(linha.troco)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <Divider sx={{ my: 3 }} />

          <Typography
            variant="h6"
            fontWeight={800}
            sx={{ color: BROWN }}
            mb={1}
          >
            Resumo por forma de pagamento
          </Typography>

          {resumoMetodos.every((m) => m.total === 0) ? (
            <Box
              textAlign="center"
              py={4}
              sx={{
                bgcolor: BEIGE,
                borderRadius: 2,
                border: "1px dashed #e6cfc7",
              }}
            >
              <Typography
                variant="subtitle1"
                fontWeight={700}
                sx={{ color: BROWN, mb: 1 }}
              >
                Nenhum pagamento registrado no período
              </Typography>
              <Typography color="text.secondary">
                Ajuste o período ou verifique os fechamentos.
              </Typography>
            </Box>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Forma de pagamento</TableCell>
                  <TableCell align="right">Qtd. lançamentos</TableCell>
                  <TableCell align="right">Valor recebido</TableCell>
                  <TableCell align="right">% do total pago</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {resumoMetodos.map((m) => {
                  const percent =
                    totaisPeriodo.pago > 0
                      ? (m.total / totaisPeriodo.pago) * 100
                      : 0;

                  const label =
                    m.method === "dinheiro"
                      ? "Dinheiro"
                      : m.method === "cartao"
                        ? "Cartão"
                        : m.method === "pix"
                          ? "PIX"
                          : "Outro";

                  return (
                    <TableRow key={m.method} hover>
                      <TableCell>{label}</TableCell>
                      <TableCell align="right">{m.count}</TableCell>
                      <TableCell align="right">{brl(m.total)}</TableCell>
                      <TableCell align="right">
                        {percent.toFixed(1).replace(".", ",")}%
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          <Divider sx={{ my: 3 }} />

          {/* NOVO: Relatório por produto */}
          <Typography
            variant="h6"
            fontWeight={800}
            sx={{ color: BROWN }}
            mb={1}
          >
            Produtos vendidos no período
          </Typography>

          {porProduto.length === 0 ? (
            <Box
              textAlign="center"
              py={6}
              sx={{
                bgcolor: BEIGE,
                borderRadius: 2,
                border: "1px dashed #e6cfc7",
              }}
            >
              <Typography
                variant="h6"
                fontWeight={700}
                sx={{ color: BROWN, mb: 1 }}
              >
                Nenhum produto vendido
              </Typography>
              <Typography color="text.secondary">
                Ajuste o período ou verifique se há itens registrados nos
                fechamentos.
              </Typography>
            </Box>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Produto</TableCell>
                  <TableCell align="right">Qtd. vendida</TableCell>
                  <TableCell align="right">Faturamento bruto</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {porProduto.map((p) => (
                  <TableRow key={p.key} hover>
                    <TableCell>{p.nome}</TableCell>
                    <TableCell align="right">{p.quantidade}</TableCell>
                    <TableCell align="right">{brl(p.total)}</TableCell>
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

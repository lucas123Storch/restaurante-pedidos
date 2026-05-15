// src/pages/PrintJobsPage.tsx
import * as React from "react";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  Paper,
  Alert,
  Checkbox,
  Toolbar,
} from "@mui/material";
import {
  KeyboardArrowDown,
  KeyboardArrowUp,
  Print,
  Replay,
  Delete as DeleteIcon,
  Refresh,
} from "@mui/icons-material";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  Timestamp,
} from "firebase/firestore";
import { useAuthRole } from "../../hooks/useAuthRole";
import { db } from "../../../firebase-config";

type PontoCarne = "" | "mal passada" | "ao ponto" | "ao ponto pra mal" | "ao ponto pra mais" | "bem passada";

type Item = {
  itemId: string;
  nome: string;
  preco: number;
  quantidade: number;
  sectorId: string;
  observacao?: string;
  ponto?: PontoCarne;
};

type Pagamento = {
  amount?: number;
  method?: string;              // 'pix' | 'cartao' | 'dinheiro' | etc
  pago?: number;
  printed?: boolean;
  printedAt?: Timestamp | null;
  printedBy?: string;
  subtotal?: number;
  troco?: number;
  type?: string;                // 'fechamento' | ...
  updatedAt?: Timestamp;
};

type PrintJobDoc = {
  id: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  mesaId?: string;
  mesaNumber?: number;
  items: Item[];
  pagamentos?: Pagamento[];
};

function formatCurrency(n: number | undefined) {
  return (n ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDate(ts?: Timestamp) {
  const d = ts?.toDate?.();
  return d ? d.toLocaleString("pt-BR") : "--";
}

function calcItemsSubtotal(items: Item[]) {
  return items.reduce((acc, i) => acc + i.preco * i.quantidade, 0);
}

function isPrinted(job: PrintJobDoc) {
  const pays = job.pagamentos || [];
  if (pays.length === 0) return false;
  return pays.every((p) => !!p.printed);
}

export default function PrintJobsPage() {
  const { user } = useAuthRole();
  const [loading, setLoading] = React.useState(true);
  const [jobs, setJobs] = React.useState<PrintJobDoc[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<"all" | "printed" | "unprinted">("all");
  const [mesaFilter, setMesaFilter] = React.useState<string>("");
  const [methodFilter, setMethodFilter] = React.useState<string>("all");
  const [error, setError] = React.useState<string>("");

  // seleção
  const [selected, setSelected] = React.useState<string[]>([]);

  // Diálogo de exclusão de item único (sem senha)
  const [delDlg, setDelDlg] = React.useState<{
    open: boolean;
    id?: string;
    working: boolean;
    error?: string;
  }>({ open: false, working: false });

  React.useEffect(() => {
    setLoading(true);
    const ref = collection(db, "print_jobs");
    const q = query(ref, orderBy("createdAt", "desc"), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: PrintJobDoc[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
        setJobs(list);
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError("Erro ao carregar print_jobs.");
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const refresh = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 400);
  };

  const filtered = React.useMemo(() => {
    return jobs.filter((j) => {
      if (statusFilter === "printed" && !isPrinted(j)) return false;
      if (statusFilter === "unprinted" && isPrinted(j)) return false;
      if (mesaFilter) {
        const n = parseInt(mesaFilter, 10);
        if (!Number.isNaN(n) && j.mesaNumber !== n) return false;
      }
      if (methodFilter !== "all") {
        const methods = (j.pagamentos || []).map((p) => p.method || "").filter(Boolean);
        if (!methods.includes(methodFilter)) return false;
      }
      return true;
    });
  }, [jobs, statusFilter, mesaFilter, methodFilter]);

  const filteredIds = React.useMemo(() => filtered.map((j) => j.id), [filtered]);
  const allVisibleSelected =
    filtered.length > 0 && filteredIds.every((id) => selected.includes(id));
  const someVisibleSelected =
    filtered.length > 0 && filteredIds.some((id) => selected.includes(id));

  const uniqueMethods = React.useMemo(() => {
    const s = new Set<string>();
    jobs.forEach((j) => (j.pagamentos || []).forEach((p) => p.method && s.add(p.method)));
    return Array.from(s);
  }, [jobs]);

  // ===== ações de item único
  async function markAsPrinted(jobId: string) {
    const ref = doc(db, "print_jobs", jobId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const data = snap.data() as PrintJobDoc;
    const pagos = (data.pagamentos || []).map((p) => ({
      ...p,
      printed: true,
      printedAt: serverTimestamp() as any,
      printedBy: user?.email || "web-admin",
      updatedAt: serverTimestamp() as any,
    }));
    await updateDoc(ref, { pagamentos: pagos, updatedAt: serverTimestamp() });
  }

  async function reopenForReprint(jobId: string) {
    const ref = doc(db, "print_jobs", jobId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const data = snap.data() as PrintJobDoc;
    const pagos = (data.pagamentos || []).map((p) => ({
      ...p,
      printed: false,
      printedAt: null,
      updatedAt: serverTimestamp() as any,
    }));
    await updateDoc(ref, { pagamentos: pagos, updatedAt: serverTimestamp() });
  }

  const askDelete = (id: string) => setDelDlg({ open: true, id, working: false, error: "" });
  const closeDel = () => setDelDlg({ open: false, id: undefined, working: false, error: "" });

  async function confirmDelete() {
  if (!delDlg.id) return;
  try {
    setDelDlg((s) => ({ ...s, working: true, error: "" }));
    await deleteDoc(doc(db, "print_jobs", delDlg.id));
    setSelected((prev) => prev.filter((id) => id !== delDlg.id)); // 👈 aqui
    closeDel();
  } catch (e: any) {
    setDelDlg((s) => ({ ...s, working: false, error: e?.message || "Falha ao excluir." }));
  }
}


  // ===== seleção
  const toggleOne = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleAllFiltered = () =>
    setSelected((prev) => {
      if (allVisibleSelected) {
        // desmarca só os visíveis
        return prev.filter((id) => !filteredIds.includes(id));
      }
      // adiciona os visíveis (sem duplicar)
      const set = new Set(prev);
      filteredIds.forEach((id) => set.add(id));
      return Array.from(set);
    });

  // ===== ações em massa
  async function bulkMarkPrinted() {
    if (selected.length === 0) return;
    const batch = writeBatch(db);
    for (const id of selected) {
      const ref = doc(db, "print_jobs", id);
      const snap = await getDoc(ref);
      if (!snap.exists()) continue;
      const data = snap.data() as PrintJobDoc;
      const pagos = (data.pagamentos || []).map((p) => ({
        ...p,
        printed: true,
        printedAt: serverTimestamp() as any,
        printedBy: user?.email || "web-admin",
        updatedAt: serverTimestamp() as any,
      }));
      batch.update(ref, { pagamentos: pagos, updatedAt: serverTimestamp() });
    }
    await batch.commit();
    setSelected([]);
  }

  async function bulkReopen() {
    if (selected.length === 0) return;
    const batch = writeBatch(db);
    for (const id of selected) {
      const ref = doc(db, "print_jobs", id);
      const snap = await getDoc(ref);
      if (!snap.exists()) continue;
      const data = snap.data() as PrintJobDoc;
      const pagos = (data.pagamentos || []).map((p) => ({
        ...p,
        printed: false,
        printedAt: null,
        updatedAt: serverTimestamp() as any,
      }));
      batch.update(ref, { pagamentos: pagos, updatedAt: serverTimestamp() });
    }
    await batch.commit();
    setSelected([]);
  }

  async function bulkDelete() {
    // pega um snapshot estável dos IDs selecionados (evita refs “stale”)
    const ids = [...selected];
    if (ids.length === 0) return;

    const ok = window.confirm(`Excluir ${ids.length} registro(s)?`);
    if (!ok) return;

    // Firestore: máx. 500 operações por batch
    const groups = chunk(ids, 450);

    for (const group of groups) {
      const batch = writeBatch(db);
      debugger
      for (const id of group) {
        batch.delete(doc(db, "print_jobs", id));
      }
      await batch.commit();
    }

    // limpa apenas os que foram excluídos
    setSelected((prev) => prev.filter((id) => !ids.includes(id)));
  }

  return (
    <Box p={2}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
        <Typography variant="h6" fontWeight={800}>Fila de Impressão</Typography>
        <Stack direction="row" spacing={1}>
          <Button size="small" startIcon={<Refresh />} onClick={refresh} disabled={loading}>
            Atualizar
          </Button>
        </Stack>
      </Box>

      {/* Filtros */}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} mb={1}>
        <Select
          size="small"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="all">Todos</MenuItem>
          <MenuItem value="unprinted">Não impressos</MenuItem>
          <MenuItem value="printed">Impressos</MenuItem>
        </Select>

        <TextField
          size="small"
          label="Mesa"
          placeholder="ex.: 30"
          value={mesaFilter}
          onChange={(e) => setMesaFilter(e.target.value)}
          sx={{ width: 140 }}
        />

        <Select
          size="small"
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          sx={{ minWidth: 180 }}
        >
          <MenuItem value="all">Método: todos</MenuItem>
          {uniqueMethods.map((m) => (
            <MenuItem key={m} value={m}>{m}</MenuItem>
          ))}
        </Select>

        <Chip label={`${filtered.length} registro(s)`} />
      </Stack>

      {/* Barra de ações em massa */}
      {selected.length > 0 && (
        <Paper variant="outlined" sx={{ mb: 1, borderRadius: 2 }}>
          <Toolbar sx={{ gap: 1, justifyContent: "space-between" }}>
            <Typography variant="body2" fontWeight={700}>
              {selected.length} selecionado(s)
            </Typography>
            <Stack direction="row" spacing={1}>
              <Button size="small" variant="contained" startIcon={<Print />} onClick={bulkMarkPrinted}>
                Marcar impresso
              </Button>
              <Button size="small" variant="outlined" startIcon={<Replay />} onClick={bulkReopen}>
                Reabrir
              </Button>
              <Button
                size="small"
                color="error"
                variant="outlined"
                startIcon={<DeleteIcon />}
                onClick={bulkDelete}
              >
                Excluir
              </Button>
            </Stack>
          </Toolbar>
        </Paper>
      )}

      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}

      {loading ? (
        <Box display="flex" justifyContent="center" mt={4}><CircularProgress /></Box>
      ) : (
        <TableContainer component={Paper} elevation={0} sx={{ border: "1px solid #eee", borderRadius: 2 }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                {/* Seleção */}
                <TableCell padding="checkbox">
                  <Checkbox
                    indeterminate={someVisibleSelected && !allVisibleSelected}
                    checked={allVisibleSelected}
                    onChange={toggleAllFiltered}
                  />
                </TableCell>
                {/* Expand */}
                <TableCell width={52} />
                <TableCell>Data</TableCell>
                <TableCell>Mesa</TableCell>
                <TableCell align="right">Qtd Itens</TableCell>
                <TableCell align="right">Subtotal</TableCell>
                <TableCell>Pagamento</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Ações</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map((job) => (
                <Row
                  key={job.id}
                  job={job}
                  selected={selected.includes(job.id)}
                  onSelect={() => toggleOne(job.id)}
                  onMarkPrinted={() => markAsPrinted(job.id)}
                  onReopen={() => reopenForReprint(job.id)}
                  onDelete={() => askDelete(job.id)}
                />
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9}>
                    <Box p={2}>
                      <Typography color="text.secondary">Nenhum registro encontrado.</Typography>
                    </Box>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Diálogo de exclusão (item único) */}
      <Dialog open={delDlg.open} onClose={delDlg.working ? undefined : closeDel}>
        <DialogTitle>Excluir registro da fila</DialogTitle>
        <DialogContent>
          <Typography variant="body2" mb={1.5}>
            Certeza que quer apagar?
          </Typography>
          {delDlg.error && <Alert severity="error">{delDlg.error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDel} disabled={delDlg.working}>Cancelar</Button>
          <Button variant="contained" onClick={confirmDelete} disabled={delDlg.working}>
            {delDlg.working ? "Excluindo..." : "Excluir"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

/** =============================
 * Linha com colapso de detalhes
 * ============================= */
function Row({
  job,
  selected,
  onSelect,
  onMarkPrinted,
  onReopen,
  onDelete,
}: {
  job: PrintJobDoc;
  selected: boolean;
  onSelect: () => void;
  onMarkPrinted: () => void;
  onReopen: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const printed = isPrinted(job);
  const itemsSubtotal = calcItemsSubtotal(job.items || []);
  const pay = (job.pagamentos || [])[0]; // geralmente 1 pagamento de fechamento

  return (
    <>
      <TableRow hover>
        {/* checkbox */}
        <TableCell padding="checkbox">
          <Checkbox checked={selected} onChange={onSelect} />
        </TableCell>

        {/* expand */}
        <TableCell width={52}>
          <IconButton size="small" onClick={() => setOpen(!open)}>
            {open ? <KeyboardArrowUp /> : <KeyboardArrowDown />}
          </IconButton>
        </TableCell>

        <TableCell>
          <Stack spacing={0.2}>
            <Typography fontWeight={600}>{formatDate(job.createdAt)}</Typography>
            {job.updatedAt && (
              <Typography variant="caption" color="text.secondary">
                Atualizado: {formatDate(job.updatedAt)}
              </Typography>
            )}
          </Stack>
        </TableCell>

        <TableCell>
          <Typography fontWeight={700}>Mesa {job.mesaNumber ?? "--"}</Typography>
          {job.mesaId && (
            <Typography variant="caption" color="text.secondary">{job.mesaId}</Typography>
          )}
        </TableCell>

        <TableCell align="right">{job.items?.length ?? 0}</TableCell>

        <TableCell align="right">
          <Stack alignItems="flex-end" spacing={0.2}>
            <Typography fontWeight={700}>{formatCurrency(pay?.subtotal ?? itemsSubtotal)}</Typography>
            {typeof pay?.troco === "number" && (
              <Typography variant="caption" color="text.secondary">Troco: {formatCurrency(pay?.troco)}</Typography>
            )}
          </Stack>
        </TableCell>

        <TableCell>
          {pay ? (
            <Stack spacing={0.2}>
              <Typography>{(pay.method || "—").toUpperCase()}</Typography>
              <Typography variant="caption" color="text.secondary">
                Pago: {formatCurrency(pay.pago ?? pay.amount)} • Tipo: {pay.type || "—"}
              </Typography>
            </Stack>
          ) : (
            <Typography color="text.secondary">—</Typography>
          )}
        </TableCell>

        <TableCell>
          <Chip
            size="small"
            label={printed ? "Impresso" : "Não impresso"}
            color={printed ? "success" : "warning"}
          />
        </TableCell>

        <TableCell align="right">
          <Stack direction="row" spacing={1} justifyContent="flex-end">
            {!printed ? (
              <Button
                size="small"
                variant="contained"
                startIcon={<Print />}
                onClick={onMarkPrinted}
              >
                Marcar como impresso
              </Button>
            ) : (
              <Button
                size="small"
                variant="outlined"
                startIcon={<Replay />}
                onClick={onReopen}
              >
                Reabrir p/ reimprimir
              </Button>
            )}
            <IconButton color="error" onClick={onDelete}>
              <DeleteIcon />
            </IconButton>
          </Stack>
        </TableCell>
      </TableRow>

      <TableRow>
        <TableCell colSpan={9} sx={{ p: 0, borderBottom: 0 }}>
          <Collapse in={open} timeout="auto" unmountOnExit>
            <Box p={1.5}>
              <Typography variant="subtitle2" fontWeight={800} gutterBottom>
                Itens ({job.items?.length ?? 0})
              </Typography>
              <Box display="grid" gap={0.75}>
                {(job.items || []).map((i) => (
                  <Box key={i.itemId}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                      <Typography>
                        {i.nome} ×{i.quantidade} — {formatCurrency(i.preco * i.quantidade)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        setor: {i.sectorId}
                      </Typography>
                    </Stack>
                    {(i.ponto || i.observacao) && (
                      <Typography variant="caption" color="text.secondary">
                        {i.ponto ? `Ponto: ${i.ponto}` : ""}{i.ponto && i.observacao ? " • " : ""}{i.observacao ?? ""}
                      </Typography>
                    )}
                    <Divider sx={{ my: 0.75 }} />
                  </Box>
                ))}
              </Box>

              {job.pagamentos && job.pagamentos.length > 0 && (
                <>
                  <Typography variant="subtitle2" fontWeight={800} mt={1}>
                    Pagamentos
                  </Typography>
                  <Box display="grid" gap={0.5}>
                    {job.pagamentos.map((p, idx) => (
                      <Stack key={idx} direction="row" justifyContent="space-between" flexWrap="wrap">
                        <Typography variant="body2">
                          {String(p.method || "—").toUpperCase()} • {formatCurrency(p.pago ?? p.amount)} • {p.type || "—"}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {p.printed ? `Impresso em ${formatDate(p.printedAt as any)}` : "Não impresso"}
                          {p.printedBy ? ` • por ${p.printedBy}` : ""}
                        </Typography>
                      </Stack>
                    ))}
                  </Box>
                </>
              )}
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </>
  );
}

// helper (fora do componente, no topo do arquivo)
function chunk<T>(arr: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

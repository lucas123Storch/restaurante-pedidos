import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  Grid,
  TextField,
  MenuItem,
  Divider,
  CircularProgress,
  useMediaQuery,
  Alert,
} from "@mui/material";
import {
  collection,
  getDocs,
  query,
  where,
  updateDoc,
  doc,
  addDoc,
  Timestamp,
  setDoc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "../../../firebase-config";
import { getPrintJobRef } from "../../helpers/estoque/consumeStock";
// import { consumeStockForMesa } from "../../helpers/estoque/consumeStock";

type MetodoPagamento = "dinheiro" | "cartao" | "pix" | "outro";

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
}

interface CloseTableDialogProps {
  open: boolean;
  mesa: { id: string; number: number } | null;
  onClose: () => void;
  onFinished?: () => Promise<void> | void; // recarregar pai
}

export default function CloseTableDialog({
  open,
  mesa,
  onClose,
  onFinished,
}: CloseTableDialogProps) {
  const [loading, setLoading] = useState(false);
  const [pedidosAtivos, setPedidosAtivos] = useState<PedidoDoc[]>([]);
  const [pagamentos, setPagamentos] = useState<
    { method: MetodoPagamento; amount: number; note?: string }[]
  >([{ method: "dinheiro", amount: 0 }]);

  const isMobile = useMediaQuery("(max-width:900px)");
  const printRef = useRef<HTMLDivElement>(null);

  const [jaPago, setJaPago] = useState(0);

  // Carrega pedidos ativos da mesa
  const carregarAtivos = async () => {
    if (!mesa) return;
    setLoading(true);
    try {
      const pedidosRef = collection(db, "mesas", mesa.id, "pedidos");
      const snap = await getDocs(query(pedidosRef, where("isFinalized", "==", false)));
      const list: PedidoDoc[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
      setPedidosAtivos(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && mesa) {
      void carregarAtivos();
    } else {
      setPedidosAtivos([]);
      setPagamentos([{ method: "dinheiro", amount: 0 }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mesa?.id]);

  // Agrega itens de todos os pedidos ativos
  const itensAgregados = useMemo(() => {
    const all: PedidoItem[] = [];
    pedidosAtivos.forEach((p) => (p.items || []).forEach((i) => all.push(i)));
    const map = all.reduce<Record<string, PedidoItem>>((acc, cur) => {
      const k = cur.itemId;
      if (!acc[k]) acc[k] = { ...cur };
      else acc[k].quantidade += cur.quantidade;
      return acc;
    }, {});
    return Object.values(map);
  }, [pedidosAtivos]);

  const subtotal = useMemo(
    () => itensAgregados.reduce((s, i) => s + i.preco * i.quantidade, 0),
    [itensAgregados]
  );

  const pago = useMemo(
    () => pagamentos.reduce((s, p) => s + (Number(p.amount) || 0), 0),
    [pagamentos]
  );

  const [erro, setErro] = useState<string | null>(null);
  // quanto ainda falta considerando o que já foi pago em outros momentos
  const restante = Math.max(0, subtotal - jaPago);

  const faltando = Math.max(0, restante - pago);
  const troco = Math.max(0, pago - restante);

  const carregarPagamentosParciais = async () => {
    if (!mesa) {
      setJaPago(0);
      return;
    }

    const fechRef = collection(db, "fechamentos");
    const snap = await getDocs(
      query(
        fechRef,
        where("mesaId", "==", mesa.id),
        where("status", "==", "parcial") // vamos marcar parciais assim
      )
    );

    let total = 0;
    snap.forEach((d) => {
      const data = d.data() as any;
      total += Number(data.pago || 0);
    });

    setJaPago(total);
  };

  // Helpers pagamento
  const setPagamento = (idx: number, patch: Partial<(typeof pagamentos)[number]>) => {
    setPagamentos((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], ...patch };
      return copy;
    });
  };

  const addLinhaPagamento = () =>
    setPagamentos((prev) => [...prev, { method: "dinheiro", amount: 0 }]);

  const rmLinhaPagamento = (idx: number) =>
    setPagamentos((prev) => prev.filter((_, i) => i !== idx));

  const preencherRestante = (idx: number) => {
    setPagamentos((prev) => {
      const copy = [...prev];
      const others = copy.reduce((s, p, i) => (i === idx ? s : s + (Number(p.amount) || 0)), 0);
      copy[idx] = { ...copy[idx], amount: Math.max(0, subtotal - others) };
      return copy;
    });
  };

  //   const enviarParaImpressao = async () => {
  //   if (!mesa) return;
  //   if (itensAgregados.length === 0) return; // nada pra imprimir

  //   setLoading(true);
  //   setErro(null);
  //   try {
  //     await addDoc(collection(db, "print_jobs"), {
  //       type: "fechamento",             // o app mobile escuta esse tipo
  //       mesaId: mesa.id,
  //       mesaNumber: mesa.number,
  //       createdAt: Timestamp.now(),
  //       items: itensAgregados,          // [{ nome, quantidade, preco }]
  //       subtotal,
  //       pagamentos,                     // [{ method, amount, note }]
  //       pago,
  //       troco,
  //       printed: false,                 // será marcado pelo app mobile após imprimir
  //     });
  //   } catch (err: any) {
  //     setErro(err?.message || "Erro ao enviar para impressão.");
  //   } finally {
  //     setLoading(false);
  //   }
  // };

  // cria/atualiza o job fixo desta mesa em print_jobs, evitando duplicatas
  const upsertPrintJob = async (printed: boolean) => {
    if (!mesa) return;

    const jobRef = getPrintJobRef(mesa.id);
    await setDoc(
      jobRef,
      {
        type: "fechamento",
        mesaId: mesa.id,
        mesaNumber: mesa.number,
        // createdAt: mantém como serverTimestamp() mesmo em merge;
        // se quiser preservar a 1ª criação, pode trocar por uma transação.
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        items: itensAgregados, // [{ nome, quantidade, preco }]
        subtotal,
        pagamentos,            // [{ method, amount, note }]
        pago,
        troco,
        printed,               // FALSE => entra na fila para o mobile imprimir
        printedAt: printed ? serverTimestamp() : null,
      },
      { merge: true }
    );

  };


  const confirmarPagamentoParcial = async () => {
    if (!mesa) return;
    if (pago <= 0) {
      setErro("Informe um valor pago para registrar.");
      return;
    }

    setLoading(true);
    setErro(null);
    try {
      // registra como fechamento parcial
      await addDoc(collection(db, "fechamentos"), {
        mesaId: mesa.id,
        mesaNumber: mesa.number,
        createdAt: serverTimestamp(),
        items: itensAgregados,
        subtotal,        // subtotal total da mesa
        pago,            // valor desta conta
        troco,           // troco desta conta (se tiver)
        pagamentos,      // formas dessa conta
        status: "parcial",
      });

      // opcional: dispara impressão para o cupom parcial
      await upsertPrintJob(false);

      // atualiza total já pago em memória
      setJaPago((prev) => prev + pago);

      // limpa os campos de pagamento pra próxima parcial
      setPagamentos([{ method: "dinheiro", amount: 0 }]);
    } catch (err: any) {
      setErro(err?.message || "Erro ao registrar pagamento parcial.");
    } finally {
      setLoading(false);
    }
  };


  // Finaliza pedidos ativos + salva fechamento em mesas/{id}/fechamentos
  const confirmarFechamento = async () => {
    if (!mesa || subtotal <= 0) return;

    const restante = Math.max(0, subtotal - jaPago);
    if (pago < restante) return;

    setLoading(true);
    setErro(null);

    try {
      // 1) Finaliza pedidos ativos
      for (const p of pedidosAtivos) {
        const pedidoRef = doc(db, "mesas", mesa.id, "pedidos", p.id);
        await updateDoc(pedidoRef, {
          isFinalized: true,
          finishedAt: Timestamp.now(),
        });
      }

      // 2) Salva fechamento final
      const fechamentoFinalRef = await addDoc(collection(db, "fechamentos"), {
        mesaId: mesa.id,
        mesaNumber: mesa.number,
        closedAt: serverTimestamp(),
        items: itensAgregados,
        subtotal,
        jaPagoAntes: jaPago,
        pagoNestaConta: pago,
        totalPago: jaPago + pago,
        troco,
        pagamentos,
        status: "final",
      });

      // 3) Marca todos os fechamentos parciais desta mesa como "consumido"
      const fechRef = collection(db, "fechamentos");
      const parciaisSnap = await getDocs(
        query(
          fechRef,
          where("mesaId", "==", mesa.id),
          where("status", "==", "parcial")
        )
      );

      if (!parciaisSnap.empty) {
        const batch = writeBatch(db);
        parciaisSnap.forEach((d) => {
          batch.update(d.ref, {
            status: "consumido",
            fechamentoFinalId: fechamentoFinalRef.id,
          });
        });
        await batch.commit();
      }

      // 4) Libera mesa
      await updateDoc(doc(db, "mesas", mesa.id), { status: "livre" });

      // 5) Enfileira impressão (pendente)
      await upsertPrintJob(false);

      // 6) Reseta estados locais
      setJaPago(0);
      setPagamentos([{ method: "dinheiro", amount: 0 }]);
      setPedidosAtivos([]);

      await onFinished?.();
      onClose();
    } catch (err: any) {
      setErro(err?.message || "Erro ao fechar mesa.");
    } finally {
      setLoading(false);
    }
  };


  // const enviarParaImpressao = async () => {
  //   if (!mesa) return;
  //   if (itensAgregados.length === 0) return;

  //   setLoading(true);
  //   setErro(null);

  //   // if (!itensAgregados.length) return;
  //   // window.print();
  //   try {
  //     await upsertPrintJob(false); // deixa pendente para o app mobile imprimir
  //   } catch (err: any) {
  //     setErro(err?.message || "Erro ao enviar para impressão.");
  //   } finally {
  //     setLoading(false);
  //   }
  // };

  const enviarParaImpressao = () => {
    if (!itensAgregados.length) return;
    window.print();
  };


  useEffect(() => {
    if (open && mesa) {
      void carregarAtivos();
      void carregarPagamentosParciais();
    } else {
      setPedidosAtivos([]);
      setPagamentos([{ method: "dinheiro", amount: 0 }]);
      setJaPago(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mesa?.id]);



  return (
    <Dialog
      open={open}
      onClose={() => { /* não fecha clicando fora */ }}
      fullWidth
      maxWidth="md"
      fullScreen={isMobile}
      disableEscapeKeyDown
      slotProps={{
        backdrop: { onClick: () => { } }, // bloqueia clique fora
      }}
    >
      <DialogTitle>Fechar Mesa {mesa?.number ?? "-"}</DialogTitle>

      <DialogContent dividers>
        {loading ? (
          <Box display="flex" justifyContent="center" my={3}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            {/* Aviso sem itens */}
            {subtotal <= 0 && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Não há consumo em pedido ativo para esta mesa.
              </Alert>
            )}

            {/* Consumo */}
            <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
              Consumo
            </Typography>
            {itensAgregados.length === 0 ? (
              <Typography color="text.secondary" mb={2}>
                Nenhum item em pedido ativo.
              </Typography>
            ) : (
              <Box mb={2}>
                {itensAgregados.map((i) => (
                  <Box key={i.itemId} display="flex" justifyContent="space-between">
                    <Typography>
                      {i.nome} x{i.quantidade}
                    </Typography>
                    <Typography>R$ {(i.preco * i.quantidade).toFixed(2)}</Typography>
                  </Box>
                ))}
              </Box>
            )}

            <Divider sx={{ my: 2 }} />

            {/* Pagamento */}
            <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
              Pagamento
            </Typography>

            <Grid container spacing={1}>
              {pagamentos.map((p, idx) => (
                <Grid size={{ xs: 12 }}>
                  <Box display="flex" gap={1} alignItems="center" flexWrap="wrap">
                    <TextField
                      select
                      label="Método"
                      size="small"
                      value={p.method}
                      onChange={(e) => setPagamento(idx, { method: e.target.value as MetodoPagamento })}
                      sx={{ minWidth: 140 }}
                    >
                      <MenuItem value="dinheiro">Dinheiro</MenuItem>
                      <MenuItem value="cartao">Cartão</MenuItem>
                      <MenuItem value="pix">PIX</MenuItem>
                      <MenuItem value="outro">Outro</MenuItem>
                    </TextField>

                    <TextField
                      label="Valor"
                      size="small"
                      type="number"
                      value={p.amount}
                      onChange={(e) => setPagamento(idx, { amount: Number(e.target.value) })}
                      sx={{ width: 140 }}
                      inputProps={{ min: 0, step: "0.01" }}
                    />

                    <TextField
                      label="Obs./Comprovante"
                      size="small"
                      value={p.note || ""}
                      onChange={(e) => setPagamento(idx, { note: e.target.value })}
                      sx={{ flex: 1, minWidth: 180 }}
                    />

                    <Button onClick={() => preencherRestante(idx)} variant="outlined">
                      Preencher restante
                    </Button>
                    {pagamentos.length > 1 && (
                      <Button color="error" onClick={() => rmLinhaPagamento(idx)}>
                        Remover
                      </Button>
                    )}
                  </Box>
                </Grid>
              ))}
            </Grid>

            <Box mt={1}>
              <Button onClick={addLinhaPagamento}>Adicionar forma</Button>
            </Box>

            <Divider sx={{ my: 2 }} />

            {/* Totais */}

            <Box display="flex" justifyContent="space-between">
              <Typography fontWeight="bold">Subtotal</Typography>
              <Typography fontWeight="bold">R$ {subtotal.toFixed(2)}</Typography>
            </Box>

            {jaPago > 0 && (
              <Box display="flex" justifyContent="space-between">
                <Typography>Já pago anteriormente</Typography>
                <Typography>R$ {jaPago.toFixed(2)}</Typography>
              </Box>
            )}

            <Box display="flex" justifyContent="space-between">
              <Typography>Pago nesta conta</Typography>
              <Typography>R$ {pago.toFixed(2)}</Typography>
            </Box>

            <Box display="flex" justifyContent="space-between">
              <Typography fontWeight="bold">Restante após este pagamento</Typography>
              <Typography fontWeight="bold">
                R$ {Math.max(0, subtotal - (jaPago + pago)).toFixed(2)}
              </Typography>
            </Box>

            {faltando > 0 ? (
              <Box display="flex" justifyContent="space-between" color="error.main">
                <Typography>Faltando desta conta</Typography>
                <Typography>R$ {faltando.toFixed(2)}</Typography>
              </Box>
            ) : (
              <Box display="flex" justifyContent="space-between" color="success.main">
                <Typography>Troco desta conta</Typography>
                <Typography>R$ {troco.toFixed(2)}</Typography>
              </Box>
            )}

            <PrintPortal>
              <Box
                ref={printRef}
                className="print-area"
              >
                {/* HEADER */}
                <Box className="print-header">
                  <Typography fontWeight="bold" fontSize={14} align="center">
                    PARRILLA CHURRASCO E PORCOES
                  </Typography>

                  <Typography fontSize={11} align="center">
                    CNPJ: 61.852.530/0001-52
                  </Typography>

                  <Divider sx={{ my: 1 }} />
                </Box>

                {/* CORPO */}
                <Typography variant="h6" align="center" fontWeight="bold">
                  RECIBO
                </Typography>

                <Typography align="center">
                  Mesa {mesa?.number}
                </Typography>

                <Typography align="center" fontSize={12}>
                  {new Date().toLocaleString()}
                </Typography>

                <Divider sx={{ my: 1 }} />

                {itensAgregados.map((i) => (
                  <Box
                    key={i.itemId}
                    display="flex"
                    justifyContent="space-between"
                    fontSize={12}
                    sx={{ display: "flex !important" }}
                  >
                    <span>{i.nome} x{i.quantidade}</span>
                    <span>R$ {(i.preco * i.quantidade).toFixed(2)}</span>
                  </Box>
                ))}

                <Divider sx={{ my: 1 }} />

                <Box display="flex" sx={{ display: "flex !important" }} justifyContent="space-between">
                  <strong>Total pago</strong>
                  <strong>R$ {(jaPago + pago).toFixed(2)}</strong>
                </Box>

                {faltando > 0 ? (
                  <Box display="flex" sx={{ display: "flex !important" }} justifyContent="space-between">
                    <strong>Faltando</strong>
                    <strong>R$ {faltando.toFixed(2)}</strong>
                  </Box>
                ) : (
                  <Box display="flex" sx={{ display: "flex !important" }} justifyContent="space-between">
                    <strong>Troco</strong>
                    <strong>R$ {troco.toFixed(2)}</strong>
                  </Box>
                )}

                <Divider sx={{ my: 1 }} />

                <Typography align="center" fontSize={12}>
                  Obrigado e volte sempre!
                </Typography>
              </Box>
            </PrintPortal>

          </>
        )}
      </DialogContent>

      {erro && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErro(null)}>
          {erro}
        </Alert>
      )}

      <DialogActions>
        <Button
          onClick={() => enviarParaImpressao()}
          color="secondary"
          disabled={loading || itensAgregados.length === 0}
        >
          Imprimir
        </Button>

        <Button
          onClick={confirmarPagamentoParcial}
          disabled={loading || pago <= 0}
        >
          Pagamento parcial
        </Button>

        <Button
          variant="contained"
          onClick={confirmarFechamento}
          disabled={
            loading ||
            subtotal <= 0 ||
            pago < Math.max(0, subtotal - jaPago) // só deixa fechar se cobrir o que falta
          }
        >
          Confirmar fechamento
        </Button>

        <Button onClick={onClose} disabled={loading}>
          Cancelar
        </Button>
      </DialogActions>

    </Dialog>
  );
}

import { createPortal } from "react-dom";

function PrintPortal({ children }: { children: React.ReactNode }) {
  return createPortal(children, document.body);
}

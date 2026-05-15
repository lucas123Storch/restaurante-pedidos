// src/features/estoque/consumeStock.ts
import {
  collection,
  doc,
  getDocs,
  getDoc,
  query,
  where,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../../../firebase-config";

type Uom = "UN" | "g" | "ml";

type PedidoItem = {
  itemId: string;   // id do item do cardápio
  nome: string;
  preco: number;
  quantidade: number;
};

type Ingredient = {
  estoqueItemId: string;
  qtyPerUnit: number;
  uom: Uom;
};

export async function consumeStockForMesa(mesaId: string) {
  // 1) Ler pedidos ativos da mesa
  const pedidosRef = collection(db, "mesas", mesaId, "pedidos");
  const ativosQ = query(pedidosRef, where("isFinalized", "==", false));

  const ativosSnap = await getDocs(ativosQ);

  if (ativosSnap.empty) return; // nada para baixar

  // 2) Montar mapa de consumo por estoqueItemId
  // consumoTotal[estoqueItemId] = quantidade a debitar
  const consumoTotal: Record<string, number> = {};

  for (const p of ativosSnap.docs) {
    const data = p.data() as { items?: PedidoItem[] };
    const items = data.items || [];
    for (const it of items) {
      // buscar o cardápio/ingredients
      const cardRef = doc(db, "cardapio", it.itemId);
      const cardSnap = await getDoc(cardRef);
      if (!cardSnap.exists()) continue;

      const card = cardSnap.data() as { ingredients?: Ingredient[] };
      const ingredients = card.ingredients || [];
      for (const ing of ingredients) {
        // Aqui assumimos mesma UOM entre ingrediente e estoque (como combinamos)
        const consumo = (consumoTotal[ing.estoqueItemId] || 0) + ing.qtyPerUnit * it.quantidade;
        consumoTotal[ing.estoqueItemId] = consumo;
      }
    }
  }

  if (Object.keys(consumoTotal).length === 0) return;

  // 3) Transaction: validar e debitar
  await runTransaction(db, async (tx) => {
    for (const estoqueItemId of Object.keys(consumoTotal)) {
      const qtyToConsume = consumoTotal[estoqueItemId];
      const estRef = doc(db, "estoque", estoqueItemId);
      const estSnap = await tx.get(estRef);
      if (!estSnap.exists()) {
        throw new Error(`Item de estoque ${estoqueItemId} não encontrado.`);
      }
      const est = estSnap.data() as { currentQty: number; nome?: string };
      const currentQty = Number(est.currentQty) || 0;

      if (currentQty < qtyToConsume) {
        // aborta tudo
        throw new Error(
          `Estoque insuficiente para "${est.nome ?? estoqueItemId}". Necessário ${qtyToConsume}, disponível ${currentQty}.`
        );
      }

      // debita
      tx.update(estRef, {
        currentQty: currentQty - qtyToConsume,
        updatedAt: serverTimestamp(),
      });

      // log opcional (descomente se quiser)
      const movRef = doc(collection(db, "estoque_movimentos"));
      tx.set(movRef, {
        estoqueItemId,
        delta: -qtyToConsume,
        reason: "pedido_finalizado",
        mesaId,
        createdAt: serverTimestamp(),
      });
    }
  });
}


export const getPrintJobRef = (mesaId: string) =>
  doc(db, "print_jobs", `fechamento_${mesaId}`);

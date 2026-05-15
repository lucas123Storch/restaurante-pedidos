// Tipos compartilhados

export type Sector = {
  id: string;
  name: string;
  description?: string;
};

export type TicketItem = { nome: string; quantidade: number; preco: number; itemId?: string; sectorId?: string };

export type PedidoDoc = {
  id: string;
  mesaId: string;
  number?: number;
  items: TicketItem[];
  isFinalized: boolean;
  createdAt?: any;
  finishedAt?: any;
};

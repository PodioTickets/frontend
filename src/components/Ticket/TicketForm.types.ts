export interface Batch {
  id: string;
  quantity: string;
  price: string;
  /** Vendas do lote: a quantidade não pode ficar abaixo disso. */
  quantitySold?: number;
  startType: "date" | "previous";
  startDate?: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
}

export interface TicketFormData {
  ticketName: string;
  ticketDescription?: string;
  selectedModality: string;
  distance: string;
  distanceUnit: string;
  gender: string;
  hasAgeRestriction: boolean;
  minAge: string;
  maxAge: string;
  /** Quantidade mínima por pedido ("" = sem mínimo). */
  minPurchaseQuantity?: string;
  /** Quantidade máxima por pedido ("" = sem máximo). */
  maxPurchaseQuantity?: string;
  /** Esgotamento automático: data "YYYY-MM-DD" e hora "HH:mm" ("" = sem esgotamento). */
  autoSoldOutDate?: string;
  autoSoldOutTime?: string;
  selectedGroupId: string;
  batches: Batch[];
}

export interface TicketFormProps {
  eventId: string;
  ticketId?: string;
  initialGroupId?: string;
  initialData?: Partial<TicketFormData>;
  backUrl: string;
  mode: "create" | "edit";
  localStorageKey?: string;
  className?: string;
}

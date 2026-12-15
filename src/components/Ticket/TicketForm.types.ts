export interface Batch {
  id: string;
  quantity: string;
  price: string;
  /** Vendas do lote: a quantidade não pode ficar abaixo disso. */
  quantitySold?: number;
  /** Um lote por data mais novo já ativou: a sobra não vende mais (vem do back). */
  isClosed?: boolean;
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
  hasKit: boolean;
  selectedGroupId: string;
  batches: Batch[];
  products: ProductData[];
}

export interface ProductData {
  id: string;
  product: Product;
  productId: string;
  ticketId: string;
}

export interface Product {
  id: string;
  name: string;
  image?: string;
  /** API retorna em centavos (number); exibição em reais */
  basePrice?: number | string;
  isIncludedInTicket?: boolean;
  /** Kit (editado no modal de kit; itens como variações) × produto. P/ o participante, iguais. */
  isKit?: boolean;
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

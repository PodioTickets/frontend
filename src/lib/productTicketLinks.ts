import type { Ticket } from "@/hooks/useTickets";

export interface TicketLinkChange {
  ticketId: string;
  hasKit: boolean;
  productIds: string[];
}

/**
 * O vínculo produto ↔ ingresso mora no INGRESSO (`productIds`, na ordem do checkout).
 * Devolve só os ingressos que mudam: produto novo entra no fim (mantém a ordem dos outros);
 * sem nenhum produto o ingresso volta a `hasKit: false` (o back só valida `productIds` com kit).
 */
export function productTicketLinkChanges(
  tickets: Pick<Ticket, "id" | "products">[],
  productId: string,
  linkedTicketIds: string[],
): TicketLinkChange[] {
  const wanted = new Set(linkedTicketIds);
  return tickets.flatMap((ticket) => {
    const current = ticket.products ?? [];
    if (current.includes(productId) === wanted.has(ticket.id)) return [];
    const productIds = wanted.has(ticket.id)
      ? [...current, productId]
      : current.filter((id) => id !== productId);
    return [{ ticketId: ticket.id, hasKit: productIds.length > 0, productIds }];
  });
}

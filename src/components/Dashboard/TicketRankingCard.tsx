"use client";

import { Pagination } from "@/components/Pagination";
import { ArrowButton } from "@/components/ArrowButton";
import { TICKET_RANKING_PAGE_SIZE } from "@/lib/dashboard";
import { formatBRLFromCents } from "@/lib/money";
import { cn } from "@/utils/cn";

export interface RankingTicket {
  ticketId: string;
  name: string;
  category: string;
  quantity: number;
  /** Centavos. */
  total: number;
}

/** O backend devolve "Sem categoria" quando o ingresso não tem: aí a linha mostra só o nome. */
export const rankingCategory = (category: string) =>
  category?.trim() && category !== "Sem categoria" ? category : null;

/** "Ranking de ingressos" (Figma 8622:206568), desktop e mobile. Clicar na linha abre os detalhes. */
export function TicketRankingCard({
  tickets,
  totals,
  count,
  page,
  totalPages,
  onPageChange,
  onSelect,
  className,
}: {
  tickets: RankingTicket[];
  totals: { quantity: number; total: number } | null;
  /** Ingressos em todas as páginas. */
  count: number;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onSelect: (ticket: RankingTicket) => void;
  className?: string;
}) {
  const start = (page - 1) * TICKET_RANKING_PAGE_SIZE;
  const quantityCol = "w-12 shrink-0 text-right md:w-[72px]";
  const totalCol = "w-[104px] shrink-0 text-right md:w-[140px]";
  return (
    <section className={cn("overflow-hidden rounded-xl border border-gray-6 bg-gray-1 font-family-dm-sans leading-[1.3]", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-gray-6 px-4 py-[11px]">
        <h2 className="text-base font-normal text-gray-11">Ranking de ingressos</h2>
        {totals && (
          <p className="flex items-baseline gap-4 text-xs text-gray-11">
            <span>
              <span className="text-base font-bold text-gray-12">{totals.quantity.toLocaleString("pt-BR")}</span> vendidos
            </span>
            <span>{formatBRLFromCents(totals.total)}</span>
          </p>
        )}
      </div>
      <div className="flex h-[38px] items-center gap-2 border-b border-gray-6 bg-gray-3 pl-4 pr-3 text-sm text-gray-12">
        <span className="flex-1">Nome</span>
        <span className={quantityCol}>QT</span>
        <span className={totalCol}>Total</span>
        <span className="w-[30px] shrink-0" />
      </div>
      {tickets.length === 0 && <p className="px-4 py-6 text-center text-sm text-gray-11">Nenhum ingresso vendido no período</p>}
      {tickets.map((ticket) => (
        <button
          key={ticket.ticketId}
          type="button"
          aria-haspopup="dialog"
          onClick={() => onSelect(ticket)}
          className="flex min-h-[54px] w-full cursor-pointer items-center gap-2 border-b border-gray-6 py-2 pl-4 pr-3 text-left text-sm font-bold text-gray-12 transition-colors last:border-b-0 hover:bg-gray-2 focus-visible:bg-gray-3 focus-visible:outline-none"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            {rankingCategory(ticket.category) && (
              <span className="truncate text-xs font-normal text-gray-11">{ticket.category}</span>
            )}
            <span className="truncate" title={ticket.name}>{ticket.name}</span>
          </span>
          <span className={quantityCol}>{ticket.quantity.toLocaleString("pt-BR")}</span>
          <span className={totalCol}>{formatBRLFromCents(ticket.total)}</span>
          <span className="flex size-[30px] shrink-0 items-center justify-center text-gray-11">
            <ArrowButton />
          </span>
        </button>
      ))}
      {tickets.length > 0 && count > TICKET_RANKING_PAGE_SIZE && (
        <div className="flex items-center justify-between gap-3 px-4 py-2 text-xs text-gray-11">
          <span className="shrink-0">
            {start + 1} a {start + tickets.length} de {count}
          </span>
          <Pagination currentPage={page} totalPages={totalPages} onPageChange={onPageChange} className="w-auto min-w-0 py-0" />
        </div>
      )}
    </section>
  );
}

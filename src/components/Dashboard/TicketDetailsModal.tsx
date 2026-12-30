"use client";

import { useEffect, useMemo } from "react";
import { KitOverlayDialog } from "@/components/Kit/KitOverlayDialog";
import { Loading } from "@/components/Loading";
import { useDashboardRankings } from "@/hooks/useDashboard";
import { registrationsByKit, toSoldItems, type SoldItem } from "@/lib/dashboardProducts";
import { formatBRLFromCents } from "@/lib/money";
import type { DashboardRankingsData } from "@/services/organizer/OrganizerService.types";
import { SalesDonut, SoldItemFields, SoldQuantity, optionSlices, useSoldItemSelection } from "./SoldItemBreakdown";
import { rankingCategory, type RankingTicket } from "./TicketRankingCard";

type Period = NonNullable<Parameters<typeof useDashboardRankings>[1]["period"]>;

/** "Detalhes do ingresso" (Figma 8622:206820, 8622:226689, 8622:215629): aberto pelo ranking. */
export function TicketDetailsModal({
  eventId,
  period,
  ticket,
  onClose,
}: {
  eventId: string;
  period: string;
  ticket: RankingTicket | null;
  onClose: () => void;
}) {
  // O foco continua na linha do ranking, então o Esc é ouvido na janela. `defaultPrevented` =
  // o Esc fechou a lista de um seletor, não o modal.
  useEffect(() => {
    if (!ticket) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ticket, onClose]);

  return (
    <KitOverlayDialog
      open={!!ticket}
      idBase="ticket-details"
      title="Detalhes do ingresso"
      onClose={onClose}
      widthClassName="max-w-[676px]"
      headerClassName="py-4"
    >
      {ticket && (
        <div className="flex flex-col gap-6 px-4 pb-8 pt-6 font-family-dm-sans leading-[1.3] sm:px-6">
          <section className="flex flex-col gap-3">
            <h3 className="text-base font-bold text-gray-12">Ingresso</h3>
            <dl className="grid grid-cols-2 rounded-lg border border-gray-6 bg-gray-2 sm:flex">
              <div className="col-span-2 min-w-0 flex-1 border-b border-gray-6 px-4 py-2 sm:border-b-0">
                <dt className="text-sm text-gray-11">{rankingCategory(ticket.category) ?? "Nome"}</dt>
                <dd className="break-words text-base font-bold text-gray-12">{ticket.name}</dd>
              </div>
              <div className="px-4 py-2 sm:border-l sm:border-gray-6">
                <dt className="text-sm text-gray-11">Inscrições</dt>
                <dd className="text-base font-bold text-gray-12">{ticket.quantity.toLocaleString("pt-BR")}</dd>
              </div>
              <div className="border-l border-gray-6 px-4 py-2">
                <dt className="text-sm text-gray-11">Total arrecadado</dt>
                <dd className="text-base font-bold text-gray-12">{formatBRLFromCents(ticket.total)}</dd>
              </div>
            </dl>
          </section>
          <section className="flex flex-col gap-3">
            <h3 className="text-base font-bold text-gray-12">Produtos</h3>
            <TicketSoldItems eventId={eventId} period={period as Period} ticketId={ticket.ticketId} />
          </section>
        </div>
      )}
    </KitOverlayDialog>
  );
}

/** Mesma rota do ranking, filtrada pelo ingresso (cache de 30s no servidor). */
function TicketSoldItems({ eventId, period, ticketId }: { eventId: string; period: Period; ticketId: string }) {
  const { data, isError } = useDashboardRankings(eventId, {
    period,
    ticketIds: [ticketId],
    ticketRankingLimit: 1,
    ticketsLimit: 1,
  });
  const items = useMemo(() => toSoldItems(data?.topProductVariations ?? []), [data]);

  if (!data && !isError) {
    return (
      <div className="flex min-h-[212px] items-center justify-center rounded-lg border border-gray-6 bg-gray-2">
        <Loading />
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-gray-6 bg-gray-2 px-4 py-6 text-center text-sm text-gray-11">
        {isError ? "Não foi possível carregar os produtos deste ingresso" : "Nenhum kit ou produto vendido neste ingresso"}
      </p>
    );
  }
  return <TicketSoldItem items={items} byKit={data?.registrationsByKit ?? []} />;
}

function TicketSoldItem({
  items,
  byKit,
}: {
  items: SoldItem[];
  byKit: NonNullable<DashboardRankingsData["registrationsByKit"]>;
}) {
  const selection = useSoldItemSelection(items);
  const { item, group } = selection;
  const kits = group ? null : registrationsByKit(item, items, byKit);
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-gray-6 bg-gray-2 p-4">
      <SoldItemFields items={items} itemLabel="Kit ou produto" showKind selection={selection} />
      {group ? (
        <SalesDonut size="sm" title={group.name} unit="vendidos" slices={optionSlices(group)} />
      ) : kits ? (
        <SalesDonut size="sm" title="Inscrições por kit" unit="inscrições" slices={kits} />
      ) : (
        <SoldQuantity item={item} />
      )}
    </div>
  );
}

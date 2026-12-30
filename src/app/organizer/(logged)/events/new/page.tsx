"use client";

import { useEffect, useRef } from "react";
import { useOrganizerNavigate } from "@/hooks/useOrganizerNavigate";
import { useIsAdminCreateEventWizard } from "@/hooks/useIsAdminCreateEventWizard";
import { Loading } from "@/components/Loading";
import { useCreateEvent } from "@/contexts/CreateEventContext";
import {
  DEFAULT_CREATE_EVENT_WIZARD_PATH,
  getCreationDraftInfo,
  loadLastCreateEventWizardPath,
} from "@/lib/createEventWizardPersistence";
import { organizerService } from "@/services";
import { toUtcDate } from "@/utils/datetimeBR";

export const dynamic = "force-dynamic";

function getNextIncompleteStep(event: any, ticketCount: number): string {
  // Imagem do evento = BANNER apenas (a antiga "imagem do card" foi descontinuada).
  const hasBanner =
    typeof event.bannerUrl === "string" && event.bannerUrl.trim().length > 0;
  const topics: any[] = event.topics ?? [];
  const hasConfiguredTopics =
    topics.some((t: any) => !t.isDefault) ||
    topics.some((t: any) => typeof t.content === "string" && t.content.trim().length > 0);

  // Página feita (banner + tópicos) → ingressos → produtos. Produto é opcional: a etapa só
  // conta como feita quando a exibição das imagens do kit foi gravada (botão dela).
  if (hasBanner && hasConfiguredTopics) {
    if (ticketCount === 0) return "/organizer/events/new/tickets";
    return event.kitSelectionDisplay
      ? "/organizer/events/new/questionnaire"
      : "/organizer/events/new/products";
  }

  // Nome existe → info já foi feita; vai para a Página (banner + tópicos)
  if (typeof event.name === "string" && event.name.trim().length > 0) {
    return "/organizer/events/new/banner";
  }

  return "/organizer/events/new/information";
}

/**
 * Ordem das etapas do wizard — a MESMA do stepper (`new/layout.tsx`).
 * Serve para comparar "onde o organizador parou" com "próxima etapa pendente"
 * e nunca mandá-lo para TRÁS.
 */
const WIZARD_STEP_ORDER = [
  "/organizer/events/new/information",
  "/organizer/events/new/banner",
  "/organizer/events/new/tickets",
  "/organizer/events/new/products",
  "/organizer/events/new/questionnaire",
  "/organizer/events/new/financial",
] as const;

function wizardStepIndex(path: string): number {
  return WIZARD_STEP_ORDER.findIndex((step) => path.startsWith(step));
}

/**
 * Escolhe a etapa MAIS AVANÇADA entre a calculada pelos dados e a última
 * visitada.
 *
 * `getNextIncompleteStep` só enxerga o que o backend persiste, e o questionário
 * pode ser concluído com ZERO perguntas — então ele nunca devolve "financeiro" e
 * jogava de volta pro questionário quem já tinha passado dali. A última rota
 * visitada cobre esse buraco; o `max` garante que ela também nunca faça o
 * organizador RETROCEDER (ex.: saiu no meio da etapa 1 de um evento já completo).
 */
function furthestWizardStep(computed: string, lastVisited: string): string {
  return wizardStepIndex(lastVisited) > wizardStepIndex(computed)
    ? lastVisited
    : computed;
}

// Datas/horas do evento são WALL-CLOCK (backend devolve ISO com `Z`). Ler em UTC
// (mesmo padrão do EditEventContext/datetimeBR) pra não deslocar dia/hora ao
// re-hidratar um rascunho existente no fluxo de criação.
function formatDateOnly(iso: string | null | undefined): string {
  const d = toUtcDate(iso);
  if (!d) return "";
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatTimeOnly(iso: string | null | undefined): string {
  const d = toUtcDate(iso);
  if (!d) return "";
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

function formatCEP(raw: string | null | undefined): string {
  if (!raw) return "";
  const n = raw.replace(/\D/g, "");
  return n.length > 5 ? `${n.slice(0, 5)}-${n.slice(5, 8)}` : n;
}

export default function CreateEventRedirectPage() {
  const orgNav = useOrganizerNavigate();
  const { clearFormData, updateFormData } = useCreateEvent();
  const isAdminWizard = useIsAdminCreateEventWizard();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;
    if (typeof window === "undefined") return;

    const url = new URL(window.location.href);

    if (url.searchParams.get("reset") === "1") {
      clearFormData();
      // Admin: organizador escolhido no modal "Criar evento".
      const organizationId = url.searchParams.get("organizationId");
      if (isAdminWizard && organizationId) updateFormData({ organizationId });
      orgNav.replace(DEFAULT_CREATE_EVENT_WIZARD_PATH);
      return;
    }

    const resumeId = url.searchParams.get("resume");
    /* "Fazer ajustes" (evento recusado): hidrata o rascunho igual ao resume
     * normal, mas ABRE NA PRIMEIRA ETAPA. O evento recusado está completo, então
     * `getNextIncompleteStep` mandaria pro fim do wizard — e o organizador tem
     * que revisar desde as informações para atender ao motivo da recusa. */
    const restartFromFirstStep = url.searchParams.get("restart") === "1";
    if (resumeId) {
      Promise.all([
        organizerService.getEventById(resumeId),
        organizerService.getTickets(resumeId, { page: 1, limit: 1 }),
        // Config financeira é persistida por endpoint próprio (saveFinancialSettings),
        // não pelo payload do evento — precisa ser restaurada à parte no resume, senão
        // o passo "Pagamento" volta aos defaults e ao re-salvar SOBRESCREVE o que foi
        // configurado. `.catch` → mantém os defaults do contexto.
        organizerService.getFinancialSettings(resumeId).catch(() => null),
      ])
        .then(([event, ticketsRes, financial]: [any, any, any]) => {
          updateFormData({
            createdEventId: resumeId,
            organizationId: isAdminWizard ? (event.organization?.id ?? "") : "",
            name: event.name ?? "",
            eventDate: formatDateOnly(event.eventDate),
            eventTime: formatTimeOnly(event.eventDate),
            registrationStartDate: formatDateOnly(event.registrationStartDate),
            registrationStartTime: formatTimeOnly(event.registrationStartDate),
            registrationEndDate: formatDateOnly(event.registrationEndDate),
            registrationEndTime: formatTimeOnly(event.registrationEndDate),
            cep: formatCEP(event.zipCode ?? event.cep),
            street: event.location ?? "",
            neighborhood: event.neighborhood ?? "",
            city: event.city ?? "",
            state: event.state ?? "",
            googleMapsLink: event.googleMapsLink ?? "",
            /* Vagas e LOCAL do evento. O resume nunca os restaurou: enquanto
               "Fazer ajustes" caía na última etapa, ninguém via o formulário de
               informações e o buraco passou batido. Sem localStorage do rascunho
               (outro navegador, ou evento devolvido pelo admin) os dois voltavam
               vazios — e salvar por cima apagaria o que já estava no banco.
               Conversão idêntica à do `EditEventContext`: o contexto guarda
               string, a API devolve número. */
            maxParticipants:
              event.maxParticipants != null ? String(event.maxParticipants) : "",
            /* O mapa decide "tem local?" por `hasValidCoordinates(lat, lng)` —
               só o `googleMapsLink` acima não preenche o campo. */
            latitude: event.latitude != null ? String(event.latitude) : "",
            longitude: event.longitude != null ? String(event.longitude) : "",
            locationName: event.locationName ?? "",
            bannerUrl: event.bannerUrl ?? "",
            regulationUrl: event.regulationUrl ?? "",
            emergencyContactRequired: !!event.emergencyContactRequired,
            allowMultipleTicketsPerCpf: !!event.allowMultipleTicketsPerCpf,
            // Contato + redes sociais (salvos no create, mas o resume não os
            // restaurava → resetavam ao reabrir o rascunho sem localStorage).
            contactEmail: event.contactEmail ?? "",
            instagram: event.instagram ?? "",
            facebook: event.facebook ?? "",
            youtube: event.youtube ?? "",
            tiktok: event.tiktok ?? "",
            website: event.website ?? "",
            // Financeiro (do endpoint próprio) — só sobrescreve quando veio.
            ...(financial
              ? {
                  organizerFeePercent: financial.organizerFeePercent,
                  maxInstallments: financial.maxInstallments,
                  acceptedPaymentMethods: financial.acceptedPaymentMethods,
                }
              : {}),
          });
          const ticketCount = ticketsRes?.tickets?.length ?? 0;
          const computed = getNextIncompleteStep(event, ticketCount);
          /* A última rota salva é GLOBAL (uma só no localStorage), então só vale
             quando o rascunho local é DESTE evento — senão retomar o evento A
             herdaria a etapa em que o organizador parou no evento B. */
          const draft = getCreationDraftInfo();
          const target =
            draft.createdEventId === resumeId
              ? furthestWizardStep(computed, draft.lastPath)
              : computed;
          orgNav.replace(
            restartFromFirstStep ? DEFAULT_CREATE_EVENT_WIZARD_PATH : target,
          );
        })
        .catch(() => {
          orgNav.replace(DEFAULT_CREATE_EVENT_WIZARD_PATH);
        });
      return;
    }

    const last = loadLastCreateEventWizardPath();
    orgNav.replace(last);
  }, [clearFormData, updateFormData, orgNav, isAdminWizard]);

  return <Loading />;
}

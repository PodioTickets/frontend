"use client";

import { useState, useRef, useCallback } from "react";
import { useOrganizerNavigate } from "@/hooks/useOrganizerNavigate";
import { useWizardAuth } from "@/hooks/useWizardAuth";
import { useCreateEvent } from "@/contexts/CreateEventContext";
import { Button } from "@/components/Button";
import { TicketsSection, type TicketsSectionRef } from "@/components/Organizer/TicketsSection";
import toast from "react-hot-toast";

export default function IngressosPage() {
  const orgNav = useOrganizerNavigate();
  const { authChecked } = useWizardAuth();
  const { formData } = useCreateEvent();
  const eventId = formData.createdEventId;
  const ticketsSectionRef = useRef<TicketsSectionRef>(null);
  const [savingConfirm, setSavingConfirm] = useState(false);

  const handleBack = useCallback(() => {
    orgNav.push("/organizer/events/new/banner");
  }, [orgNav]);

  const handleConfirmIngressos = useCallback(async () => {
    if (!eventId) {
      toast.error("Evento não encontrado.");
      return;
    }
    setSavingConfirm(true);
    try {
      await ticketsSectionRef.current?.flushAndPersistAll();
      orgNav.push("/organizer/events/new/products");
    } catch (e) {
      console.error(e);
      toast.error("Não foi possível salvar os ingressos.");
    } finally {
      setSavingConfirm(false);
    }
  }, [eventId, orgNav]);

  const handleOpenPreview = useCallback(() => {
    orgNav.push("/organizer/events/new/tickets/preview");
  }, [orgNav]);

  return (
    <div className="flex-1 bg-gray-2 px-4 pb-4 mt-0 pt-0 md:px-5 md:pb-20 md:pt-10">
      <div className="max-w-7xl w-full mx-auto">
        <TicketsSection
          ref={ticketsSectionRef}
          eventId={eventId}
          authChecked={authChecked}
          persistMode="draft"
          onBack={handleBack}
          onCreateTicket={() => orgNav.push("/organizer/events/new/tickets/create")}
          onEditTicket={(ticketId) =>
            orgNav.push(`/organizer/events/new/tickets/edit/${ticketId}`)
          }
          innerClassName="flex w-full flex-col gap-5 md:gap-9"
          actionSlot={(ticketCount) => (
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={handleOpenPreview}
                disabled={ticketCount === 0 || !eventId}
                className="rounded-lg sm:px-8 font-manrope text-gray-12 border-gray-6 text-lg sm:text-base font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                Prévia
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirmIngressos()}
                variant="default"
                disabled={savingConfirm || ticketCount === 0}
                className="rounded-lg font-manrope text-lg sm:text-base font-bold disabled:cursor-not-allowed disabled:opacity-50 sm:px-8"
              >
                {savingConfirm ? "Salvando..." : "Confirmar ingressos"}
              </Button>
            </div>
          )}
        />
      </div>
    </div>
  );
}

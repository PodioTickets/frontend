"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { useOrganizerNavigate } from "@/hooks/useOrganizerNavigate";
import { userService } from "@/services";
import { Button } from "@/components/Button";
import { TicketsSection } from "@/components/Organizer/TicketsSection";
import type { TicketsManagementBundle } from "@/hooks/useTicketsManagement";

interface TicketsEditClientProps {
  /**
   * Bundle (já formatado) pré-carregado pelo Server Component (RSC). Hidrata
   * o React Query no primeiro render — usuário vê o HTML já preenchido, sem
   * flash de loading. `null` quando: usuário não autenticado no servidor,
   * backend off ou erro.
   */
  initialBundle: TicketsManagementBundle | null;
}

export function TicketsEditClient({ initialBundle }: TicketsEditClientProps) {
  const router = useRouter();
  const orgNav = useOrganizerNavigate();
  const params = useParams();
  const eventId = params.id as string;
  // Quando o servidor já trouxe o bundle, podemos pular a checagem inicial de
  // auth — significa que o cookie existia e foi aceito. Renderização imediata.
  const [authChecked, setAuthChecked] = useState(() => initialBundle !== null);

  useEffect(() => {
    // Se o servidor já validou (initialBundle existe), pula a checagem.
    if (initialBundle !== null) return;
    if (!userService.isAuthenticated()) {
      orgNav.push("/organizer/login");
      return;
    }
    const timer = setTimeout(() => setAuthChecked(true), 300);
    return () => clearTimeout(timer);
  }, [router, orgNav, initialBundle]);

  const basePath = `/organizer/events/${eventId}/edit/tickets`;

  return (
    <div className="bg-gray-2 pb-32 pt-0 md:bg-transparent md:px-0 md:pb-20 md:pt-0">
      <TicketsSection
        eventId={eventId}
        authChecked={authChecked}
        persistMode="immediate"
        initialBundle={initialBundle ?? undefined}
        onCreateTicket={() => orgNav.push(`${basePath}/create`)}
        onEditTicket={(ticketId) =>
          orgNav.push(`${basePath}/${ticketId}`)
        }
        innerClassName="flex w-full flex-col gap-5 md:gap-9"
        actionSlot={(ticketCount) => (
          <div className="flex w-full justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={ticketCount === 0}
              onClick={() => orgNav.push(`${basePath}/preview`)}
              className="h-14 w-full rounded-lg border-gray-6 font-manrope text-lg font-bold text-gray-12 sm:h-12 sm:w-auto sm:px-8 sm:text-base disabled:cursor-not-allowed disabled:opacity-50"
            >
              Prévia
            </Button>
          </div>
        )}
      />
    </div>
  );
}

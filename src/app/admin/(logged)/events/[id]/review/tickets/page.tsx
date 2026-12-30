"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { userService } from "@/services";
import { Button } from "@/components/Button";
import { TicketsSection } from "@/components/Organizer/TicketsSection";

export default function ReviewTicketsPage() {
  const router = useRouter();
  const params = useParams();
  const eventId = params.id as string;
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    if (!userService.isAuthenticated()) {
      router.push("/admin/login");
      return;
    }
    const timer = setTimeout(() => setAuthChecked(true), 300);
    return () => clearTimeout(timer);
  }, [router]);

  const basePath = `/admin/events/${eventId}/review/tickets`;

  return (
    <div className="bg-gray-2 pb-32 pt-0 md:bg-transparent md:px-0 md:pb-20 md:pt-0">
      <TicketsSection
        eventId={eventId}
        authChecked={authChecked}
        persistMode="immediate"
        onBack={() => router.push(`/admin/events/${eventId}/review/banner`)}
        onCreateTicket={() => router.push(`${basePath}/create`)}
        onEditTicket={(ticketId) => router.push(`${basePath}/${ticketId}`)}
        innerClassName="flex w-full flex-col gap-5 md:gap-9"
        actionSlot={(ticketCount) => (
          <div className="flex w-full justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={ticketCount === 0}
              onClick={() => router.push(`${basePath}/preview`)}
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

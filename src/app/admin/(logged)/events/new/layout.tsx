"use client";

import { ReactNode, useEffect } from "react";
import { useRouter } from "next/navigation";
import CreateEventLayout from "@/app/organizer/(logged)/events/new/layout";
import { Loading } from "@/components/Loading";
import { useAdminAppSurface } from "@/contexts/AdminAppSurfaceContext";
import { useCreateEvent } from "@/contexts/CreateEventContext";
import { AdminOrganizerPermissionsProvider } from "@/contexts/OrganizerPermissionsContext";
import { useAdminPathname } from "@/hooks/useAdminPathname";
import { adminExternalHref } from "@/lib/adminPathPresentation";

/**
 * Sem organizador escolhido (URL digitada, rascunho limpo) não há para quem criar
 * o evento: volta à lista, onde o modal "Criar evento" faz a escolha.
 */
function RequireOrganization({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = useAdminPathname();
  const adminSurface = useAdminAppSurface();
  const { formData } = useCreateEvent();

  // A raiz (`/new?reset=1&organizationId=...`) é quem preenche a organização.
  const isEntry = pathname === "/admin/events/new";
  const blocked = !isEntry && !formData.organizationId && !formData.createdEventId;

  useEffect(() => {
    if (blocked) router.replace(adminExternalHref("/admin/events", adminSurface));
  }, [blocked, router, adminSurface]);

  return blocked ? <Loading /> : <>{children}</>;
}

/** Wizard de criação do organizador rodando dentro do admin. */
export default function AdminCreateEventLayout({ children }: { children: ReactNode }) {
  return (
    <AdminOrganizerPermissionsProvider>
      <CreateEventLayout>
        <RequireOrganization>{children}</RequireOrganization>
      </CreateEventLayout>
    </AdminOrganizerPermissionsProvider>
  );
}

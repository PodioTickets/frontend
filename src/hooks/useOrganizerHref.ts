"use client";

import { useCallback } from "react";
import { useAdminAppSurface } from "@/contexts/AdminAppSurfaceContext";
import { useOrganizerAppSurface } from "@/contexts/OrganizerAppSurfaceContext";
import { useIsAdminCreateEventWizard } from "@/hooks/useIsAdminCreateEventWizard";
import { adminExternalHref, organizerToAdminPath } from "@/lib/adminPathPresentation";
import { organizerExternalHref } from "@/lib/organizerPathPresentation";

/**
 * Path interno (/organizer/...) → href da superfície atual. No wizard de criação
 * aberto pelo admin, aponta para a rota equivalente em /admin/....
 */
export function useOrganizerHref(): (internalPath: string) => string {
  const appSurface = useOrganizerAppSurface();
  const adminSurface = useAdminAppSurface();
  const isAdminWizard = useIsAdminCreateEventWizard();

  return useCallback(
    (internalPath: string) =>
      isAdminWizard
        ? adminExternalHref(organizerToAdminPath(internalPath), adminSurface)
        : organizerExternalHref(internalPath, appSurface),
    [isAdminWizard, adminSurface, appSurface],
  );
}

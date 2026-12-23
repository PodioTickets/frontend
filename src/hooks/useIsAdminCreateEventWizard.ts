"use client";

import { useAdminPathname } from "@/hooks/useAdminPathname";
import { isAdminCreateEventWizardPath } from "@/lib/adminPathPresentation";

/**
 * O wizard de criação de evento está rodando no ADMIN (`/admin/events/new/*`)?
 * As páginas são as mesmas do organizador; isto liga as diferenças (navegação,
 * organização escolhida no modal). Usa o pathname, e não um contexto, porque o
 * `PublishEventModal` é global e fica fora do layout do wizard.
 */
export function useIsAdminCreateEventWizard(): boolean {
  return isAdminCreateEventWizardPath(useAdminPathname());
}

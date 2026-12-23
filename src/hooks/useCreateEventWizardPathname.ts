"use client";

import { useAdminPathname } from "@/hooks/useAdminPathname";
import { useOrganizerPathname } from "@/hooks/useOrganizerPathname";
import { adminToOrganizerPath, isAdminCreateEventWizardPath } from "@/lib/adminPathPresentation";

/** Pathname do wizard sempre na forma `/organizer/events/new/...`, inclusive no admin. */
export function useCreateEventWizardPathname(): string {
  const organizerPathname = useOrganizerPathname();
  const adminPathname = useAdminPathname();
  return isAdminCreateEventWizardPath(adminPathname)
    ? adminToOrganizerPath(adminPathname)
    : organizerPathname;
}

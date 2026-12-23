"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useOrganizerHref } from "@/hooks/useOrganizerHref";

/**
 * Navegação com path interno (/organizer/...) mas URL curta no host app (sem 307 extra).
 * Referências estáveis para poder usar em dependências de useEffect sem refetch em loop.
 */
export function useOrganizerNavigate() {
  const router = useRouter();
  const toHref = useOrganizerHref();

  const push = useCallback(
    (internalPath: string) => {
      router.push(toHref(internalPath));
    },
    [router, toHref],
  );

  const replace = useCallback(
    (internalPath: string) => {
      router.replace(toHref(internalPath));
    },
    [router, toHref],
  );

  return useMemo(() => ({ push, replace }), [push, replace]);
}

import { useQuery } from "@tanstack/react-query";
import { organizerService } from "@/services";
import { queryKeys } from "@/services/cache/QueryClient";

/** Produtos e kits do evento como a API devolve (com `variationGroups`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EventProduct = { id: string; name: string } & Record<string, any>;

/** O padrão da API é 20: acima disso produtos sumiam da lista e das miniaturas dos ingressos. */
const PRODUCTS_LIMIT = 500;

export function useEventProducts(eventId: string | null | undefined, enabled: boolean = true) {
  return useQuery<{ products: EventProduct[] }>({
    queryKey: queryKeys.events.products(eventId ?? ""),
    queryFn: async () => {
      if (!eventId) return { products: [] };
      return organizerService.getProducts(eventId, { limit: PRODUCTS_LIMIT });
    },
    enabled: enabled && !!eventId,
    staleTime: 5 * 60 * 1000,
  });
}

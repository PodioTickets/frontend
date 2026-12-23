"use client";

import { useEffect, useState, type UIEvent } from "react";
import Image from "next/image";
import { useInfiniteQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/Button";
import { adminService } from "@/services";
import { queryKeys } from "@/services/cache/QueryClient";
import { cn } from "@/utils/cn";
import { formatCPFOrCNPJ } from "@/utils/masks";

const PAGE_SIZE = 20;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/** O documento é gravado só com dígitos: "12.345.678/0001" precisa virar "123456780001". */
function normalizeSearch(raw: string): string {
  const term = raw.trim();
  return /^[\d.\-/\s]+$/.test(term) ? term.replace(/\D/g, "") : term;
}

interface SelectEventOrganizerModalProps {
  open: boolean;
  onClose: () => void;
  onContinue: (organizationId: string) => void;
}

/** "Criar evento" no admin (Figma 8623:224304): escolhe o organizador dono do evento. */
export function SelectEventOrganizerModal({ open, ...props }: SelectEventOrganizerModalProps) {
  // Conteúdo só monta aberto: cada abertura começa sem busca nem seleção.
  return <AnimatePresence>{open && <ModalContent {...props} />}</AnimatePresence>;
}

function ModalContent({
  onClose,
  onContinue,
}: Omit<SelectEventOrganizerModalProps, "open">) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(normalizeSearch(search)), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const { data, isLoading, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery({
      queryKey: queryKeys.admin.organizations.picker(debouncedSearch),
      queryFn: ({ pageParam }) =>
        adminService.getAdminOrganizations({
          page: pageParam,
          limit: PAGE_SIZE,
          search: debouncedSearch || undefined,
          isActive: true,
        }),
      initialPageParam: 1,
      getNextPageParam: ({ pagination }) =>
        pagination.page < pagination.totalPages ? pagination.page + 1 : undefined,
    });

  const organizations = data?.pages.flatMap((page) => page.items) ?? [];
  // Só continua com alguém visível: a busca pode ter tirado o selecionado da lista.
  const canContinue = organizations.some((org) => org.id === selectedId);

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const nearEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (nearEnd && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  };

  const messageClass =
    "flex h-full flex-col items-center justify-center gap-3 px-4 text-center font-family-dm-sans text-sm leading-[1.3] text-gray-11";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="select-event-organizer-title"
        className="flex max-h-full w-full max-w-[460px] flex-col overflow-y-auto rounded-xl bg-gray-1"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-6 p-4">
          <h2
            id="select-event-organizer-title"
            className="font-family-dm-sans text-xl font-semibold leading-[1.3] text-gray-12"
          >
            Criar evento
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-gray-3"
          >
            <Image src="/images/modal-close-gray.svg" alt="" width={32} height={32} />
          </button>
        </div>

        <div className="flex flex-col gap-4 px-6 py-4">
          <p className="font-family-dm-sans text-base leading-none text-gray-11">
            Selecione o organizador do evento.
          </p>

          <label className="flex h-11 shrink-0 items-center gap-2 rounded-lg border border-gray-6 px-3 transition-colors focus-within:border-gray-8 hover:border-gray-8">
            <Image src="/images/search-gray.svg" alt="" width={20} height={20} />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, CPF ou CNPJ"
              aria-label="Buscar organizador por nome, CPF ou CNPJ"
              className="min-w-0 flex-1 bg-transparent font-family-dm-sans text-sm leading-[1.3] text-gray-12 outline-none placeholder:text-gray-11"
            />
          </label>

          <div className="overflow-hidden rounded-lg border border-gray-6 bg-gray-1">
            <div
              role="radiogroup"
              aria-label="Organizadores"
              className="h-[212px] overflow-y-auto"
              onScroll={handleScroll}
            >
              {isLoading ? (
                <p className={messageClass}>Carregando organizadores...</p>
              ) : isError && organizations.length === 0 ? (
                <div className={messageClass}>
                  <p>Não foi possível carregar os organizadores.</p>
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="cursor-pointer font-semibold text-primary-11 hover:underline"
                  >
                    Tentar novamente
                  </button>
                </div>
              ) : organizations.length === 0 ? (
                <p className={messageClass}>Nenhum organizador encontrado.</p>
              ) : (
                organizations.map((org, index) => {
                  const name = org.tradeName?.trim() || org.name?.trim() || "Sem nome";
                  const selected = org.id === selectedId;
                  return (
                    <button
                      key={org.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSelectedId(org.id)}
                      className={cn(
                        "flex h-[53px] w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors",
                        index > 0 && "border-t border-gray-4",
                        selected ? "bg-primary-3" : "hover:bg-gray-2",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-lg font-family-dm-sans text-sm font-semibold leading-[1.3] text-primary-11",
                          selected ? "bg-gray-1" : "bg-primary-3",
                        )}
                      >
                        {getInitials(name)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col font-family-dm-sans leading-[1.3]">
                        <span className="truncate text-sm font-semibold text-gray-12">{name}</span>
                        <span className="truncate text-xs text-gray-11">
                          {formatCPFOrCNPJ(org.document) || "Sem documento"}
                        </span>
                      </span>
                      {selected ? (
                        <Image
                          src="/images/radio-checked-green.svg"
                          alt=""
                          width={20}
                          height={20}
                          className="shrink-0"
                        />
                      ) : (
                        <span className="size-5 shrink-0 rounded-full border-[1.5px] border-gray-6 bg-gray-1" />
                      )}
                    </button>
                  );
                })
              )}
              {isFetchingNextPage && (
                <p className="py-3 text-center font-family-dm-sans text-xs text-gray-11">
                  Carregando mais...
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 gap-2.5 px-6 py-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-12 flex-1 border-gray-6 text-base font-bold text-gray-12"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!canContinue}
            onClick={() => selectedId && onContinue(selectedId)}
            className="h-12 flex-1 text-base font-bold"
          >
            Continuar
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}

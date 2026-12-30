"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Plus, X } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/Button";
import { isVariationSoldOut, type Product as CheckoutProduct } from "@/components/Checkout/SubscriptionStep.utils";
import { PencilIcon } from "@/components/Icons/PencilIcon";
import { KitBoxIcon, ProductBoxIcon } from "@/components/Icons/ProductKindIcons";
import { ImageWithInitialFallback } from "@/components/ImageWithInitialFallback";
import { Loading } from "@/components/Loading";
import { WizardStepLayout } from "@/components/Organizer/WizardStepLayout";
import { Pagination } from "@/components/Pagination";
import { KitImagePositionDrawer } from "@/components/Ticket/KitImagePositionDrawer";
import { TicketAdvancedKitDisplayOptions } from "@/components/Ticket/TicketAdvancedKitDisplayOptions";
import { UnsavedChangesModal } from "@/components/UnsavedChangesModal";
import { useEventProducts, type EventProduct } from "@/hooks/useEventProducts";
import { useOrganizerNavigate } from "@/hooks/useOrganizerNavigate";
import type { Ticket } from "@/hooks/useTickets";
import { useTicketsManagement, type TicketsManagementBundle } from "@/hooks/useTicketsManagement";
import { useUnsavedLeaveGuard } from "@/hooks/useUnsavedLeaveGuard";
import { useWizardAuth } from "@/hooks/useWizardAuth";
import {
  applyKitDrawerPayload,
  defaultEventKitSelectionDisplay,
  initialEventKitSelectionDisplayForCreation,
  layoutToDrawerMode,
  parseEventKitSelectionDisplay,
  type EventKitSelectionDisplay,
  type KitImagePositionPayload,
} from "@/lib/eventKitSelectionDisplay";
import { sortedTicketsInScope } from "@/lib/organizerTicketListDnD";
import { formatPriceFromApi } from "@/lib/productValidation";
import { getVariationGroups } from "@/lib/productVariationGroups";
import {
  clearTicketsCheckoutPreviewDraft,
  consumeTicketsCheckoutPreviewDraftReopenFlag,
  readTicketsCheckoutPreviewDraft,
  writeTicketsCheckoutPreviewDraft,
} from "@/lib/ticketsCheckoutPreviewDraft";
import { organizerService } from "@/services";
import { queryKeys } from "@/services/cache/QueryClient";
import { cn } from "@/utils/cn";
import type { ProductKind } from "./ProductForm";

const PAGE_SIZE = 9;

/** Esgotado = alguma variação sem nenhuma opção disponível (o participante precisa escolher uma de cada). */
export function isProductSoldOut(product: EventProduct): boolean {
  const p = product as unknown as CheckoutProduct;
  return getVariationGroups<CheckoutProduct["variations"][number]>(p).some((group) =>
    group.options.every((o) => isVariationSoldOut(p, o.variation)),
  );
}

/**
 * Etapa "Produtos" do evento (Figma 8622:185042): produtos e kits, e como as imagens deles aparecem
 * na escolha de ingressos. A mesma tela na criação, na edição e na auditoria — só muda `basePath`.
 */
export function ProductsStep({
  eventId,
  basePath,
  creation = false,
  className,
}: {
  eventId: string;
  /** Ex.: `/organizer/events/new`, `/organizer/events/<id>/edit`, `/admin/events/<id>/review`. */
  basePath: string;
  /** Criação do evento: o botão principal salva e avança para o questionário. */
  creation?: boolean;
  className?: string;
}) {
  const orgNav = useOrganizerNavigate();
  const queryClient = useQueryClient();
  const { authChecked } = useWizardAuth();
  const { event, categories, tickets, loading: ticketsLoading } = useTicketsManagement(eventId, authChecked);
  const { data, isLoading: productsLoading, isError } = useEventProducts(eventId, authChecked);
  const products = useMemo(() => data?.products ?? [], [data]);
  const loading = !authChecked || ticketsLoading || productsLoading;

  const [page, setPage] = useState(1);
  const [kindModalOpen, setKindModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  /* ── Imagens do kit na escolha de ingressos ─────────────────────────────── */
  const rawKitSelection = event.kitSelectionDisplay;
  const savedKitSelection = useMemo(
    () =>
      // Evento novo, nada salvo ainda: começa em "Não" (decisão de produto).
      !rawKitSelection && creation
        ? initialEventKitSelectionDisplayForCreation()
        : parseEventKitSelectionDisplay(rawKitSelection),
    [rawKitSelection, creation],
  );
  /** Escolha ainda não salva; null = igual ao salvo. */
  const [draft, setDraft] = useState<EventKitSelectionDisplay | null>(null);
  const kitSelection = draft ?? savedKitSelection;
  // O drawer salva posição/ocultas na hora; a página só salva o "Sim/Não".
  const isDirty =
    !loading && kitSelection.showKitImagesOnSelection !== savedKitSelection.showKitImagesOnSelection;

  // Volta da prévia ou do formulário de produto: retoma a escolha pendente (sessionStorage).
  useEffect(() => {
    const stored = readTicketsCheckoutPreviewDraft(eventId);
    if (!stored) return;
    setDraft({ ...defaultEventKitSelectionDisplay(), ...stored.kitSelectionDisplay });
    if (stored.reopenKitDrawer) {
      setDrawerOpen(true);
      consumeTicketsCheckoutPreviewDraftReopenFlag();
    }
  }, [eventId]);

  const persistKitSelection = useCallback(
    async (value: EventKitSelectionDisplay) => {
      await organizerService.updateEvent(
        eventId,
        { kitSelectionDisplay: value },
        { clientPage: creation ? "events/new/products" : `events/${eventId}/products` },
      );
      clearTicketsCheckoutPreviewDraft();
      queryClient.setQueryData<TicketsManagementBundle>(
        queryKeys.events.ticketsManagement(eventId),
        (prev) => prev && { ...prev, event: { ...prev.event, kitSelectionDisplay: value } },
      );
      // A prévia e as outras etapas leem o evento por esta chave.
      void queryClient.invalidateQueries({ queryKey: queryKeys.events.detail(eventId) });
    },
    [eventId, creation, queryClient],
  );

  const drawerData = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    const toRow = (t: Ticket) => ({
      id: t.id,
      name: t.name,
      images: (t.products ?? []).map((productId) => {
        const p = byId.get(productId);
        return {
          productId,
          url: (p?.image as string | null) ?? null,
          images: Array.isArray(p?.images) ? p.images.filter(Boolean) : [],
          name: p?.name ?? null,
        };
      }),
    });
    const rows = (categoryId: string | null) => sortedTicketsInScope(tickets, categoryId, categories).map(toRow);
    const uncategorized = rows(null);
    return {
      sections: [...categories]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((c) => ({ id: c.id, name: c.name, tickets: rows(c.id) })),
      uncategorized: uncategorized.length > 0 ? { id: "uncategorized", name: "", tickets: uncategorized } : null,
    };
  }, [products, tickets, categories]);

  const drawerSelection = useMemo(
    () => ({
      layout: layoutToDrawerMode(kitSelection.kitImagesLayout),
      primaryByTicket: kitSelection.primaryKitProductByTicketId,
      primaryByCategory: kitSelection.primaryKitProductByCategoryId,
      hiddenByTicket: kitSelection.hiddenKitImageUrlsByTicketId,
      hiddenByCategory: kitSelection.hiddenKitImageUrlsByCategoryId,
    }),
    [kitSelection],
  );

  const handleDrawerSave = async (payload: KitImagePositionPayload) => {
    // Persiste com o "Sim/Não" já salvo; a troca pendente continua sendo do botão da página.
    const persisted = applyKitDrawerPayload(savedKitSelection, payload);
    await persistKitSelection(persisted);
    setDraft({ ...persisted, showKitImagesOnSelection: kitSelection.showKitImagesOnSelection });
  };

  const handleDrawerPreview = (payload: KitImagePositionPayload) => {
    writeTicketsCheckoutPreviewDraft({
      v: 1,
      eventId,
      kitSelectionDisplay: applyKitDrawerPayload(kitSelection, payload),
      reopenKitDrawer: true,
    });
    orgNav.push(`${basePath}/tickets/preview?from=products`);
  };

  /* ── Navegação ──────────────────────────────────────────────────────────── */
  const {
    leavePromptOpen,
    confirmLeaveWithoutSaving,
    beginNavigationAfterSave,
    dismissLeavePrompt,
  } = useUnsavedLeaveGuard(isDirty && !creation, {
    navigateTarget: `${basePath}/tickets`,
    onDiscard: () => {
      clearTicketsCheckoutPreviewDraft();
      setDraft(null);
    },
  });

  /** Guarda a escolha pendente para a volta, em vez de perguntar se quer sair. */
  const keepDraftAndGo = (href: string) => {
    if (isDirty) writeTicketsCheckoutPreviewDraft({ v: 1, eventId, kitSelectionDisplay: kitSelection });
    orgNav.push(href);
  };
  const openForm = (path: string) => keepDraftAndGo(`${basePath}/products/${path}`);

  const save = async (): Promise<boolean> => {
    setSaving(true);
    try {
      await persistKitSelection(kitSelection);
      setDraft(null);
      return true;
    } catch (e) {
      console.error(e);
      toast.error("Não foi possível salvar as opções de exibição do kit.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handlePrimary = async () => {
    if (!(await save())) return;
    if (creation) orgNav.push(`${basePath}/questionnaire`);
    else toast.success("Alterações salvas com sucesso!");
  };

  return (
    <>
      <WizardStepLayout
        title="Produtos"
        description="Crie kits e produtos para o evento e defina a quais ingressos cada um estará vinculado"
        showDescriptionOnMobile
        onBack={creation ? () => keepDraftAndGo(`${basePath}/tickets`) : undefined}
        maxWidth="max-w-7xl"
        className={cn("px-0 pt-0 max-md:pb-40 md:px-0 md:pb-20", className)}
        actionsClassName="mt-0"
        actions={
          <Button
            type="button"
            onClick={() => void handlePrimary()}
            disabled={loading || saving || (!creation && !isDirty)}
            className="h-[52px] px-11 text-xl font-bold max-md:h-12 max-md:w-full max-md:text-base"
          >
            {saving ? "Salvando..." : creation ? "Salvar e continuar" : "Salvar alterações"}
          </Button>
        }
      >
        <div className="flex flex-col gap-6 rounded-xl border border-gray-6 bg-gray-3 p-5 max-md:p-3">
          <Button
            type="button"
            onClick={() => setKindModalOpen(true)}
            className="h-11 self-end px-5 text-base font-bold has-[>svg]:px-5 max-md:w-full"
          >
            <Plus className="size-5" />
            Criar produto
          </Button>

          <div className="flex flex-col gap-7 rounded-xl border border-gray-6 bg-gray-2 p-5 max-md:p-3">
            {loading ? (
              <div className="flex justify-center py-16">
                <Loading />
              </div>
            ) : products.length === 0 ? (
              <p className="py-16 text-center font-family-dm-sans text-base leading-[1.3] text-gray-11">
                {isError ? "Não foi possível carregar os produtos." : "Nenhum produto criado ainda."}
              </p>
            ) : (
              <>
                <ul className="grid gap-x-3 gap-y-6 max-md:gap-y-3 md:grid-cols-2 lg:grid-cols-3">
                  {products.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      linked={tickets.some((t) => t.products?.includes(product.id))}
                      onEdit={() => openForm(product.id)}
                    />
                  ))}
                </ul>
                {totalPages > 1 && (
                  // `data-nav`: paginar e abrir continuam valendo para quem só visualiza.
                  <div data-nav>
                    <Pagination
                      currentPage={currentPage}
                      totalPages={totalPages}
                      onPageChange={setPage}
                      className="justify-end py-0"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <TicketAdvancedKitDisplayOptions
          showKitImagesOnSelection={kitSelection.showKitImagesOnSelection}
          onShowKitImagesOnSelectionChange={(show) =>
            setDraft({ ...kitSelection, showKitImagesOnSelection: show })
          }
          kitImagesLayout={kitSelection.kitImagesLayout}
          onOpenKitImagePositionDrawer={() => setDrawerOpen(true)}
          defaultOpen={isDirty}
        />
      </WizardStepLayout>

      <ProductKindModal
        open={kindModalOpen}
        onClose={() => setKindModalOpen(false)}
        onChoose={(kind) => openForm(`create?kind=${kind}`)}
      />

      <KitImagePositionDrawer
        isOpen={drawerOpen && !loading}
        onClose={() => setDrawerOpen(false)}
        sections={drawerData.sections}
        uncategorized={drawerData.uncategorized}
        initialKitSelection={drawerSelection}
        onSave={handleDrawerSave}
        onPreview={handleDrawerPreview}
        saveSuccessMessage="Posição das imagens salva."
      />

      <UnsavedChangesModal
        open={leavePromptOpen}
        onClose={dismissLeavePrompt}
        title="Alterações não salvas"
        description="Você alterou a exibição das imagens do kit. Se sair agora, a alteração será perdida."
        onSaveAndLeave={async () => {
          if (await save()) beginNavigationAfterSave();
        }}
        onLeaveWithoutSaving={confirmLeaveWithoutSaving}
      />
    </>
  );
}

function ProductCard({ product, linked, onEdit }: { product: EventProduct; linked: boolean; onEdit: () => void }) {
  return (
    <li className="flex flex-col rounded-xl border border-gray-6 bg-gray-2">
      <div className="flex gap-3 border-b border-gray-6 p-4">
        <div className="relative size-[100px] shrink-0 overflow-hidden rounded border border-gray-6">
          <ImageWithInitialFallback
            src={product.image}
            alt={product.name}
            name={product.name}
            fill
            sizes="100px"
            className="size-full border-0 border-transparent object-cover"
            letterClassName="text-2xl font-semibold"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 py-2">
          <p className="line-clamp-3 font-manrope text-base leading-[1.1] font-semibold wrap-break-word text-gray-12">
            {product.name}
          </p>
          <p className="font-family-dm-sans text-sm leading-[1.3] font-semibold text-gray-11">
            {product.isIncludedInTicket !== false
              ? "Incluso no ingresso"
              : `R$ ${formatPriceFromApi(product.basePrice) || "0,00"}`}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 p-4">
        <span className="flex items-center gap-1 font-family-dm-sans text-base leading-[1.3] text-[#ab6400]">
          {!linked ? (
            <span className="flex items-center gap-1" title="Não está vinculado a nenhum ingresso">
              <CircleAlert className="size-5 shrink-0" strokeWidth={1.5} />
              Atenção
            </span>
          ) : isProductSoldOut(product) ? (
            "Esgotado"
          ) : null}
        </span>
        <button
          type="button"
          data-nav
          onClick={onEdit}
          aria-label={`Editar ${product.name}`}
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-gray-6 bg-gray-2 text-gray-12 transition-colors hover:bg-gray-3"
        >
          <PencilIcon className="size-4" />
        </button>
      </div>
    </li>
  );
}

const KINDS: { kind: ProductKind; label: string; Icon: typeof KitBoxIcon }[] = [
  { kind: "product", label: "Produto", Icon: ProductBoxIcon },
  { kind: "kit", label: "Kit", Icon: KitBoxIcon },
];

/** "O que você quer criar?" (Figma 8622:189463). */
function ProductKindModal({
  open,
  onClose,
  onChoose,
}: {
  open: boolean;
  onClose: () => void;
  onChoose: (kind: ProductKind) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-kind-title"
        className="relative w-full max-w-[460px] overflow-hidden rounded-xl bg-gray-1"
      >
        <div className="flex items-center justify-between border-b border-gray-6 p-4">
          <h2 id="product-kind-title" className="font-family-dm-sans text-xl leading-[1.3] font-semibold text-gray-12">
            O que você quer criar?
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-gray-11 hover:text-gray-12"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="flex flex-col gap-4 px-6 pt-4 pb-5">
          <p className="font-family-dm-sans text-base leading-[1.3] text-gray-11">Escolha uma opção para continuar.</p>
          <div className="flex gap-3">
            {KINDS.map(({ kind, label, Icon }) => (
              <button
                key={kind}
                type="button"
                onClick={() => onChoose(kind)}
                className="flex h-[58px] flex-1 cursor-pointer items-center gap-2 rounded-xl border border-gray-6 bg-gray-1 p-3 transition-colors hover:border-primary-8 hover:bg-gray-2"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-gray-6 text-gray-12">
                  <Icon className="size-5" />
                </span>
                <span className="font-family-dm-sans text-sm leading-[1.3] font-semibold text-gray-12">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

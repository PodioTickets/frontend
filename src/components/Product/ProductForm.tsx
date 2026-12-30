"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ArrowButton } from "@/components/ArrowButton";
import { Button } from "@/components/Button";
import { SelectTicketsModal } from "@/components/Coupon/SelectTicketsModal";
import { BookIcon } from "@/components/Icons/BookIcon";
import { CalendarIcon } from "@/components/Icons/CalendarIcon";
import { ImageUploadWithCrop } from "@/components/ImageUploadWithCrop";
import { Input } from "@/components/Input";
import { KitImageGallery, KIT_MAX_IMAGES } from "@/components/Kit/KitImageGallery";
import { KitVariationsSection, YesNo } from "@/components/Kit/KitVariationsSection";
import {
  groupsFromApiProduct,
  validateGroups,
  variationGroupsPayload,
  type KitVariationGroup,
} from "@/components/Kit/kitVariationGroups";
import { WizardStepLayout } from "@/components/Organizer/WizardStepLayout";
import { Tooltip } from "@/components/Tooltip";
import { UnsavedChangesModal } from "@/components/UnsavedChangesModal";
import { useOrganizerPermissions } from "@/contexts/OrganizerPermissionsContext";
import { useEvent } from "@/hooks/useEvent";
import {
  formatRawTicket,
  markTicketPendingWrite,
  optimisticUpdateTickets,
  type Ticket,
} from "@/hooks/useTickets";
import { useTicketsManagement } from "@/hooks/useTicketsManagement";
import { useUnsavedLeaveGuard } from "@/hooks/useUnsavedLeaveGuard";
import { useWizardAuth } from "@/hooks/useWizardAuth";
import type { EventProduct } from "@/hooks/useEventProducts";
import { EVENT_IMAGE_SPECS } from "@/lib/eventImageSpecs";
import { productTicketLinkChanges } from "@/lib/productTicketLinks";
import {
  buyerVariationEditStateFromApiProduct,
  formatPriceFromApi,
  maskPriceInputFromDigits,
  parsePriceReais,
  validateProductForm,
} from "@/lib/productValidation";
import { organizerService } from "@/services";
import { queryKeys } from "@/services/cache/QueryClient";
import { cn } from "@/utils/cn";
import { formatDateBR, toUtcDate } from "@/utils/datetimeBR";
import { CheckoutProductPreview } from "./CheckoutProductPreview";
import { ProductLinkedTicketsConfirmDialog } from "./ProductLinkedTicketsConfirmDialog";
import { useProductImageUpload } from "./useProductImageUpload";

const IMAGE_ACCEPT = "image/jpeg,image/jpg,image/png";
const IMAGE_MAX_MB = 10;
const IMAGE_RULE_ERROR = "PNG ou JPG, máximo 10MB cada";

export type ProductKind = "product" | "kit";

/** Kit e produto são iguais para o participante; só o nome muda. */
const TEXTS = {
  product: {
    noun: "produto",
    missingVariation: "Adicione uma variação ou marque que o produto não tem variação.",
  },
  kit: {
    noun: "kit",
    missingVariation: "Escolha uma variação ou marque que o kit não tem variação.",
  },
} as const;

interface ProductFormProps {
  eventId: string;
  /** Lista da etapa Produtos: destino do voltar, do cancelar e do salvar. */
  backUrl: string;
  /** Ausente = criação. */
  productId?: string;
  /** Tipo na criação; na edição vem do próprio produto. */
  kind?: ProductKind;
  className?: string;
}

/** Página de criação/edição de produto e de kit (Figma 8622:185817). Carrega os dados e monta o formulário. */
export function ProductForm({ eventId, productId, ...rest }: ProductFormProps) {
  const { authChecked } = useWizardAuth();
  const { tickets, loading: ticketsLoading } = useTicketsManagement(eventId, authChecked);
  const { data: product, isError } = useQuery<EventProduct>({
    queryKey: ["product", productId],
    queryFn: () => organizerService.getProductById(productId!),
    enabled: authChecked && !!productId,
    // Sempre o produto atual ao abrir; sem refetch no meio da edição.
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  if (isError) {
    return (
      <p className="py-20 text-center font-family-dm-sans text-base text-gray-11">
        Não foi possível carregar o produto. Volte para a lista e tente novamente.
      </p>
    );
  }
  if (!authChecked || ticketsLoading || (productId && !product)) {
    return (
      <WizardStepLayout title="" isLoading>
        {null}
      </WizardStepLayout>
    );
  }
  return <ProductFormFields eventId={eventId} product={product} tickets={tickets} {...rest} />;
}

function QuestionWithTooltip({ label, tooltip, ariaLabel }: { label: string; tooltip: string; ariaLabel: string }) {
  return (
    <div className="flex items-center gap-1">
      <p className="font-family-dm-sans text-base leading-[1.3] text-gray-12">{label}</p>
      <Tooltip
        content={<p className="text-left font-family-dm-sans text-sm leading-[1.4] font-normal text-gray-12">{tooltip}</p>}
        position="topRight"
        usePortal
      >
        <button
          type="button"
          className="inline-flex cursor-help rounded text-gray-11 hover:text-gray-12 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-8"
          aria-label={ariaLabel}
        >
          <BookIcon className="size-5 shrink-0" />
        </button>
      </Tooltip>
    </div>
  );
}

function ProductFormFields({
  eventId,
  product,
  tickets,
  backUrl,
  kind: createKind = "product",
  className,
}: Omit<ProductFormProps, "productId"> & { product?: EventProduct; tickets: Ticket[] }) {
  const queryClient = useQueryClient();
  const { hasPermission } = useOrganizerPermissions();
  const readOnly = !hasPermission("edit_event") && hasPermission("view_event");
  const isEditing = !!product;
  const kind: ProductKind = product ? (product.isKit === true ? "kit" : "product") : createKind;
  const { noun, missingVariation } = TEXTS[kind];

  const [initial] = useState(() => {
    const images = (Array.isArray(product?.images) ? product.images : []).filter(
      (i: unknown): i is string => typeof i === "string",
    );
    const groups = product ? groupsFromApiProduct(product) : [];
    const linkedIds = product ? tickets.filter((t) => t.products?.includes(product.id)).map((t) => t.id) : [];
    return {
      images: images.length > 0 ? images : product?.image ? [product.image as string] : [],
      groups,
      buyerEdit: buyerVariationEditStateFromApiProduct(product),
      linkedIds,
      allTickets: !product || (tickets.length > 0 && linkedIds.length === tickets.length),
    };
  });

  const [name, setName] = useState<string>(product?.name ?? "");
  const {
    productImages,
    setProductImages,
    primaryImageIndex,
    setPrimaryImageIndex,
    productCropRef,
    cropTargetIndexRef,
    handleProductCropped,
    handleDrop,
    handleDragOver,
  } = useProductImageUpload(initial.images, product?.primaryImageIndex ?? 0);
  // Criação: incluso e obrigatório vêm "Sim"; variação vem "Sim" só no kit.
  const [isIncluded, setIsIncluded] = useState(product?.isIncludedInTicket !== false);
  const [isRequired, setIsRequired] = useState(product?.isRequired !== false);
  const [basePrice, setBasePrice] = useState(formatPriceFromApi(product?.basePrice));
  const [groups, setGroups] = useState<KitVariationGroup[]>(initial.groups);
  const [hasVariations, setHasVariations] = useState(product ? initial.groups.length > 0 : kind === "kit");
  const [buyerCanEdit, setBuyerCanEdit] = useState(initial.buyerEdit.allowed);
  const [deadlineDays, setDeadlineDays] = useState(initial.buyerEdit.deadlineDays);
  const [allTickets, setAllTickets] = useState(initial.allTickets);
  const [ticketIds, setTicketIds] = useState<string[]>(initial.linkedIds);

  /** Erros por variação aparecem só depois de tentar salvar. */
  const [showGroupErrors, setShowGroupErrors] = useState(false);
  const [selectTicketsOpen, setSelectTicketsOpen] = useState(false);
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const busy = saving || deleting;

  const { event } = useEvent(eventId, buyerCanEdit);
  /* Data-limite = data do evento − N dias, em UTC (padrão datetimeBR). */
  const deadlineLabel = useMemo(() => {
    const days = parseInt(deadlineDays, 10);
    const base = toUtcDate(event?.eventDate);
    if (!base || !Number.isFinite(days)) return null;
    const limit = new Date(base.getTime());
    limit.setUTCDate(limit.getUTCDate() - days);
    return formatDateBR(limit, { day: "numeric", month: "long", year: "numeric" });
  }, [event?.eventDate, deadlineDays]);

  const basePriceInvalid = !isIncluded && parsePriceReais(basePrice) <= 0;
  /** O aviso só aparece depois que o organizador mexe no campo. */
  const showBasePriceError = basePriceInvalid && basePrice !== "";
  const activeGroups = hasVariations ? groups : [];
  const groupErrors = showGroupErrors ? validateGroups(activeGroups) : {};
  // Produto pago não libera edição da variação depois da compra; sem variação não há o que alterar.
  const canOfferBuyerEdit = activeGroups.length > 0 && (kind === "kit" || isIncluded);
  const buyerEditAllowed = canOfferBuyerEdit && buyerCanEdit;
  const linkedTicketIds = allTickets ? tickets.map((t) => t.id) : ticketIds;

  /** Só o que vai no payload: ligar a variação, criar opção e desligar volta a "sem alteração". */
  const snapshot = JSON.stringify({
    name: name.trim(),
    productImages,
    primaryImageIndex,
    isIncluded,
    isRequired: isIncluded && isRequired,
    basePrice: isIncluded ? null : basePrice,
    groups: activeGroups.map((g) => [g.name, g.options.map((o) => [o.name, o.stockLimited, o.available])]),
    deadlineDays: buyerEditAllowed ? deadlineDays : null,
    tickets: [...linkedTicketIds].sort(),
  });
  const [baseline] = useState(snapshot);
  const isDirty = snapshot !== baseline;

  const {
    leavePromptOpen,
    setLeavePromptOpen,
    handleBack,
    confirmLeaveWithoutSaving,
    beginNavigationAfterSave,
    dismissLeavePrompt,
  } = useUnsavedLeaveGuard(isDirty && !readOnly, { navigateTarget: backUrl, onDiscard: () => {} });

  const linkedRows = tickets
    .filter((t) => initial.linkedIds.includes(t.id))
    .map((t) => ({ name: t.name, categoryLabel: t.categoryName ?? "—" }));

  /** Grava o vínculo nos ingressos que mudaram; `false` se algum falhar. */
  const syncTickets = async (savedId: string): Promise<boolean> => {
    const results = await Promise.allSettled(
      productTicketLinkChanges(tickets, savedId, linkedTicketIds).map(async ({ ticketId, ...data }) => {
        const saved = formatRawTicket(await organizerService.updateTicket(eventId, ticketId, data));
        // A resposta já traz o vínculo novo; a réplica de leitura pode demorar (ver useTickets).
        optimisticUpdateTickets(queryClient, eventId, (prev) => prev.map((t) => (t.id === ticketId ? saved : t)));
        markTicketPendingWrite(eventId, saved, "update");
      }),
    );
    return results.every((r) => r.status === "fulfilled");
  };

  const refreshLists = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.events.products(eventId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.events.ticketsManagement(eventId) });
  };

  const errorMessage = (error: unknown, fallback: string) =>
    (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

  const save = async () => {
    setSaving(true);
    try {
      const days = parseInt(deadlineDays, 10);
      const payload = {
        name: name.trim(),
        image: productImages[primaryImageIndex] ?? productImages[0] ?? null,
        images: productImages.length > 0 ? productImages : undefined,
        primaryImageIndex: productImages.length > 1 ? primaryImageIndex : undefined,
        isIncludedInTicket: isIncluded,
        // Só incluso pode ser obrigatório; pago é sempre opcional.
        isRequired: isIncluded && isRequired,
        basePrice: Math.round(parsePriceReais(basePrice) * 100),
        // `[]` = sem variação. Preço próprio de opção antiga volta intacto no payload.
        variationGroups: variationGroupsPayload(activeGroups),
        buyerVariationEditAllowed: buyerEditAllowed,
        variationEditDeadlineDays: buyerEditAllowed ? (Number.isFinite(days) ? days : 30) : 0,
      };
      const saved = product
        ? await organizerService.updateProduct(eventId, product.id, payload)
        : // `isKit` só existe na criação (o PATCH recusa o campo).
          await organizerService.createProduct(eventId, kind === "kit" ? { ...payload, isKit: true } : payload);

      const linked = await syncTickets(product?.id ?? saved.id);
      refreshLists();
      const label = noun === "kit" ? "Kit" : "Produto";
      if (linked) toast.success(`${label} ${isEditing ? "atualizado" : "criado"} com sucesso!`);
      else toast.error(`${label} salvo, mas nem todos os ingressos foram atualizados. Abra e salve novamente.`);
      beginNavigationAfterSave();
    } catch (error) {
      console.error("Error saving product:", error);
      toast.error(errorMessage(error, `Erro ao salvar ${noun}`));
      dismissLeavePrompt();
    } finally {
      setSaving(false);
    }
  };

  const requestSave = () => {
    const result = validateProductForm({ productName: name, eventId, isIncludedInTicket: isIncluded, basePrice });
    const invalidGroups = hasVariations && (groups.length === 0 || Object.keys(validateGroups(groups)).length > 0);
    if (!result.ok || invalidGroups) {
      if (!result.ok) toast.error(result.message);
      else setShowGroupErrors(true);
      dismissLeavePrompt();
      return;
    }
    setLeavePromptOpen(false);
    if (linkedRows.length > 0) setSaveConfirmOpen(true);
    else void save();
  };

  const remove = async () => {
    if (!product) return;
    setDeleting(true);
    try {
      await organizerService.deleteProduct(eventId, product.id);
      // O back desfaz os vínculos; tira daqui também para a lista não piscar com o produto antigo.
      optimisticUpdateTickets(queryClient, eventId, (prev) =>
        prev.map((t) => ({ ...t, products: t.products?.filter((id) => id !== product.id) })),
      );
      refreshLists();
      toast.success(`${noun === "kit" ? "Kit" : "Produto"} excluído com sucesso`);
      setDeleteConfirmOpen(false);
      beginNavigationAfterSave();
    } catch (error) {
      console.error("Error deleting product:", error);
      toast.error(errorMessage(error, `Erro ao excluir ${noun}`));
    } finally {
      setDeleting(false);
    }
  };

  const removeImage = (idx: number) => {
    const last = productImages.length - 2;
    setProductImages((prev) => prev.filter((_, i) => i !== idx));
    setPrimaryImageIndex((p) => (p === idx ? 0 : p > idx ? p - 1 : Math.min(p, Math.max(0, last))));
  };

  const openCrop = (targetIndex: number | null) => {
    cropTargetIndexRef.current = targetIndex;
    productCropRef.current?.open();
  };

  const saveDisabled = busy || !name.trim() || basePriceInvalid || (isEditing && !isDirty);
  const labelClass = "font-family-dm-sans text-base leading-[1.3] text-gray-12";
  const includedQuestion = `Este ${noun} está incluso no ingresso?`;
  const requiredQuestion = `Este ${noun} é obrigatório ou opcional?`;
  const buyerEditQuestion = "Deseja liberar a edição da variação pelo comprador após a compra?";
  const ticketsQuestion = `Deseja aplicar este ${noun} em todos os ingressos?`;
  const desktopTitle = !isEditing ? `Criação de ${noun}` : readOnly ? `Visualizar ${noun}` : `Editar ${noun}`;

  return (
    <>
      <WizardStepLayout
        title={isEditing ? desktopTitle : `Criar ${noun}`}
        desktopTitle={desktopTitle}
        onBack={handleBack}
        maxWidth="max-w-7xl"
        className={cn("px-0 pt-0 max-md:pb-52 md:px-0 md:pb-20", className)}
        actions={
          readOnly ? undefined : (
            <>
              {isEditing && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setDeleteConfirmOpen(true)}
                  disabled={busy}
                  className="h-[52px] px-0 text-base text-red-11 hover:bg-transparent hover:text-red-12 max-md:order-last max-md:h-8 max-md:w-full md:mr-auto"
                >
                  Excluir {noun}
                </Button>
              )}
              <div className="flex gap-3 max-md:w-full">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBack}
                  disabled={busy}
                  className="h-[52px] border-gray-6 px-8 text-base text-gray-12 max-md:h-12 max-md:flex-1 max-md:px-4"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={requestSave}
                  disabled={saveDisabled}
                  className="h-[52px] px-8 text-base max-md:h-12 max-md:flex-1 max-md:px-4"
                >
                  {saving ? "Salvando..." : isEditing ? "Salvar alterações" : `Criar ${noun}`}
                </Button>
              </div>
            </>
          )
        }
      >
        <div className="flex flex-col gap-11 max-md:gap-8">
          <section className="flex flex-col gap-6">
            <div className="flex flex-col gap-1.5">
              <h2 className="font-manrope text-lg leading-[1.1] font-semibold text-gray-12">Adicione imagens do {noun}</h2>
              <p className="font-family-dm-sans text-base leading-[1.3] text-gray-11">
                Boas fotos ajudam na decisão do participante
              </p>
            </div>
            <KitImageGallery
              images={productImages}
              primaryIndex={primaryImageIndex}
              productName={name}
              onAdd={() => openCrop(null)}
              onRemove={removeImage}
              onMakePrimary={setPrimaryImageIndex}
              onReplacePrimary={() => openCrop(primaryImageIndex)}
              onDrop={(e) => {
                if (productImages.length >= KIT_MAX_IMAGES) return void e.preventDefault();
                handleDrop(e);
              }}
              onDragOver={handleDragOver}
            />
          </section>

          <section className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <label htmlFor="product-name" className={labelClass}>
                Título
              </label>
              <Input
                id="product-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Kit básico, camisa, mochila"
                maxLength={80}
                showCharCount
                // `pl-3` (não `px-3`): mantém o `pr-16` do Input reservado para o contador.
                className="h-12 pl-3"
              />
            </div>

            <div className="flex flex-col gap-3">
              <QuestionWithTooltip
                label={includedQuestion}
                tooltip={`Ao comprar este ingresso, o participante receberá este ${noun} sem custo adicional.`}
                ariaLabel={`Informação: ${noun} incluso no ingresso`}
              />
              <YesNo value={isIncluded} name={includedQuestion} onChange={setIsIncluded} />
            </div>

            {isIncluded ? (
              <div className="flex flex-col gap-3">
                <QuestionWithTooltip
                  label={requiredQuestion}
                  tooltip="Se for obrigatório, o participante deverá selecioná-lo para concluir a inscrição."
                  ariaLabel={`Informação: ${noun} obrigatório ou opcional`}
                />
                <YesNo
                  value={isRequired}
                  name={requiredQuestion}
                  labels={["Obrigatório", "Opcional"]}
                  onChange={setIsRequired}
                />
              </div>
            ) : (
              <div className="flex w-full flex-col gap-2 md:w-[276px]">
                <label htmlFor="product-price" className={labelClass}>
                  Preço
                </label>
                <Input
                  id="product-price"
                  type="text"
                  inputMode="numeric"
                  value={`R$ ${basePrice || "0,00"}`}
                  onChange={(e) => setBasePrice(maskPriceInputFromDigits(e.target.value) || "0,00")}
                  aria-invalid={showBasePriceError}
                  className={cn(
                    "h-12 px-3",
                    showBasePriceError && "border-red-8 focus-visible:border-red-8 focus-visible:ring-red-8/30",
                  )}
                />
                {showBasePriceError && (
                  <p className="font-family-dm-sans text-sm leading-[1.3] text-red-11">Informe um valor acima de R$ 0,00.</p>
                )}
              </div>
            )}
          </section>

          <KitVariationsSection
            kind={kind}
            hasVariations={hasVariations}
            setHasVariations={(v) => {
              setHasVariations(v);
              if (!v) setShowGroupErrors(false);
            }}
            groups={groups}
            setGroups={setGroups}
            errors={groupErrors}
            missingVariationError={showGroupErrors && hasVariations && groups.length === 0 ? missingVariation : null}
          />

          {canOfferBuyerEdit && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col gap-3">
                <p className={labelClass}>{buyerEditQuestion}</p>
                <YesNo value={buyerCanEdit} name={buyerEditQuestion} onChange={setBuyerCanEdit} />
              </div>
              {buyerCanEdit && (
                <>
                  <div className="flex flex-col gap-3">
                    <p className={labelClass}>Até quantos dias antes do evento o participante pode alterar a variação?</p>
                    <div className="flex h-12 w-fit items-stretch overflow-hidden rounded-lg border border-gray-6 focus-within:border-primary-8">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={deadlineDays}
                        onChange={(e) => setDeadlineDays(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        className="w-16 shrink-0 bg-transparent px-2 text-center font-manrope text-xl leading-[1.1] font-bold text-gray-11 outline-none placeholder:text-gray-11"
                        placeholder="30"
                        aria-label="Dias antes do evento para alterar a variação"
                      />
                      <div className="flex items-center border-l border-gray-6 bg-gray-3 px-3">
                        <span className="font-family-dm-sans text-base leading-[1.3] text-gray-11">Dias antes do evento</span>
                      </div>
                    </div>
                  </div>
                  {deadlineLabel && (
                    <div className="flex w-full flex-col gap-1.5 rounded-lg bg-primary-3 px-4 py-3 font-family-dm-sans text-base leading-[1.3] text-primary-12 md:w-fit">
                      <p className="flex items-center gap-2 font-medium">
                        <CalendarIcon className="size-5 shrink-0" />
                        Participantes podem alterar até dia {deadlineLabel}.
                      </p>
                      <p>Após esta data, o participante não poderá mais editar a variação do {noun}.</p>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <h2 className="font-manrope text-base leading-[1.1] font-bold text-gray-12">Ingressos</h2>
              <p className="font-family-dm-sans text-sm leading-[1.3] text-gray-11">{ticketsQuestion}</p>
            </div>
            <YesNo
              value={allTickets}
              name={ticketsQuestion}
              labels={["Sim", "Ingressos específicos"]}
              onChange={setAllTickets}
            />
            {!allTickets && (
              <button
                type="button"
                onClick={() => setSelectTicketsOpen(true)}
                className="flex h-12 w-full cursor-pointer items-center justify-between rounded-lg border border-gray-6 px-3 text-left transition-colors hover:bg-gray-3 md:w-[276px]"
              >
                <span className="font-family-dm-sans text-base text-gray-11">
                  {ticketIds.length === 0
                    ? "Selecione os ingressos"
                    : ticketIds.length === 1
                      ? "1 ingresso selecionado"
                      : `${ticketIds.length} ingressos selecionados`}
                </span>
                <ArrowButton isOpen={false} />
              </button>
            )}
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="font-manrope text-xl leading-[1.1] font-bold text-gray-12">Prévia</h2>
            <CheckoutProductPreview
              form={{
                name,
                images: productImages,
                primaryImageIndex,
                isIncludedInTicket: isIncluded,
                isRequired,
                basePrice,
                groups: activeGroups,
              }}
            />
          </section>
        </div>
      </WizardStepLayout>

      <ImageUploadWithCrop
        ref={productCropRef}
        spec={EVENT_IMAGE_SPECS.product}
        outputBaseName={kind}
        modalTitle={`Ajustar imagem do ${noun}`}
        onCropped={handleProductCropped}
        accept={IMAGE_ACCEPT}
        maxFileSizeMb={IMAGE_MAX_MB}
        onInvalidFile={() => toast.error(IMAGE_RULE_ERROR)}
        onCropFailed={(msg) => toast.error(msg)}
      />

      <SelectTicketsModal
        isOpen={selectTicketsOpen}
        onClose={() => setSelectTicketsOpen(false)}
        onConfirm={setTicketIds}
        eventId={eventId}
        selectedTicketIds={ticketIds}
        context="product"
      />

      <ProductLinkedTicketsConfirmDialog
        open={saveConfirmOpen}
        idBase="save-product"
        busy={saving}
        onBackdropClose={() => {
          setSaveConfirmOpen(false);
          dismissLeavePrompt();
        }}
        gapClassName="gap-8"
        title={`Salvar alterações no ${noun}?`}
        description={`Este ${noun} está vinculado aos seguintes ingressos. As alterações serão refletidas em todos eles:`}
        items={linkedRows}
        bulletClassName="bg-primary-11"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setSaveConfirmOpen(false);
                dismissLeavePrompt();
              }}
              className="border-gray-6 px-8 text-gray-12 max-md:flex-1"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => {
                setSaveConfirmOpen(false);
                void save();
              }}
              className="px-8 max-md:flex-1"
            >
              Salvar alterações
            </Button>
          </>
        }
      />

      <ProductLinkedTicketsConfirmDialog
        open={deleteConfirmOpen}
        idBase="delete-product"
        busy={deleting}
        onBackdropClose={() => setDeleteConfirmOpen(false)}
        gapClassName="gap-11"
        title={`Deletar ${noun} permanentemente?`}
        description={`Ao deletar este ${noun}, ele será removido de todos os ingressos vinculados:`}
        items={linkedRows}
        bulletClassName="bg-red-11"
        emptyFallback={
          <p className="text-center font-family-dm-sans text-sm leading-[1.3] text-gray-11">Nenhum ingresso vinculado.</p>
        }
        footer={
          <>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void remove()}
              className="px-8 max-md:flex-1"
            >
              {deleting ? "Excluindo..." : `Excluir ${noun}`}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteConfirmOpen(false)}
              className="border-gray-6 px-8 text-gray-12 max-md:flex-1"
            >
              Cancelar
            </Button>
          </>
        }
      />

      <UnsavedChangesModal
        open={leavePromptOpen}
        onClose={dismissLeavePrompt}
        title="Alterações não salvas"
        description={`Você fez alterações no ${noun}. Se sair agora, elas serão perdidas.`}
        onSaveAndLeave={requestSave}
        onLeaveWithoutSaving={confirmLeaveWithoutSaving}
      />
    </>
  );
}

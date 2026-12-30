"use client";
import Image from "next/image";
import { Button } from "../Button";
import type { Event } from "@/interfaces/event";
import { ArrowButton } from "../ArrowButton";
import { ChevronDown } from "lucide-react";
import { ImageWithInitialFallback } from "@/components/ImageWithInitialFallback";
import { Dropdown, DropdownOption } from "../Dropdown";
import { useState, useMemo, useEffect, useRef } from "react";
import { useCheckout } from "@/contexts/CheckoutContext";
import { useCheckoutTimer } from "@/contexts/CheckoutTimerContext";
import { useCheckoutReservation } from "@/hooks/useCheckoutReservation";
import { buildProductsPatchPayload } from "@/lib/checkoutParticipants";
import { ticketUnitPriceForPrePaymentCents } from "@/lib/orderAutoCouponDisplay";
import {
  computeCouponDiscount,
  formatCouponLineLabel,
  formatVoucherLineLabel,
  orderAutoCouponLines,
} from "@/lib/orderCouponDiscount";
import type { Ticket } from "@/hooks/useTickets";
import { isSemInteresseVariation } from "@/utils/semInteresseVariation";
import { hasDisplayableDistance } from "@/utils/checkoutModalityDisplay";
import { buildParticipantTicketSlots, withVariationlessProducts } from "@/lib/checkoutProductStep";
import {
  type VariationOptionView,
  autoSelectableOptions,
  getVariationGroups,
  groupSelection,
  isGroupOptedOut,
  isOptedOut,
  isSelectionComplete,
  offeredOptOutOption,
  productOffersChoice,
  resolveSelection,
  selectionIds,
  selectionLabel,
  setGroupSelection,
} from "@/lib/productVariationGroups";
import { useSubscriptionData } from "@/hooks/useSubscriptionData";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loading } from "../Loading";
import { MobileSummaryBar } from "./MobileSummaryBar";
import { useHidePricing } from "@/contexts/HidePricingContext";
import { ImageCarouselModal } from "./ImageCarouselModal";
import {
  type Product,
  formatPrice,
  previewVariationListPriceLabelForProduct,
  formatProductCardBasePriceLabel,
  variationSectionTitle,
  billableReaisForProductSelection,
  getVariationKey,
  parseVariationKey,
  formatDateShort,
  maskCPF,
  isVariationEffectivelySoldOut,
  canConfirmProductStep,
  primarySelectedVariation,
} from "./SubscriptionStep.utils";
import { useT } from "@/i18n/client";

interface SubscriptionStepProps {
  event: Event;
  onNext: () => void;
  onBack: () => void;
  isSubmitting?: boolean;
  /**
   * Rótulo do botão TERMINAL que avança/finaliza a etapa. Sobrescreve tanto o
   * botão do último participante no desktop (que salva E dispara `onNext`)
   * quanto o "Confirmar produtos" da barra/CTA mobile. Sem valor (checkout
   * público) cada botão mantém seu texto atual — desktop "Salvar e próximo",
   * mobile "Confirmar produtos". O fluxo de cortesia passa "Concluir inscrição"
   * (Produtos é a última etapa antes da conclusão).
   */
  nextLabel?: string;
}

/** Mesmas opções, na mesma ordem (seleções são listas — `===` não serve). */
function sameIds(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  const x = a ?? [];
  const y = b ?? [];
  return x.length === y.length && x.every((id, i) => id === y[i]);
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Capa + galeria do produto, sem repetir, e os itens do carrossel em tela cheia. */
function useProductImages(product: Product) {
  const allImages = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const add = (src: string | null | undefined) => {
      if (src && !seen.has(src)) { seen.add(src); out.push(src); }
    };
    add(product.image);
    for (const img of product.images ?? []) add(img);
    return out;
  }, [product.image, product.images]);

  const modalItems = useMemo(
    () => allImages.map((src, i) => ({ id: `${product.id}-${i}`, name: product.name, src })),
    [allImages, product.id, product.name],
  );
  return { allImages, modalItems };
}

/** Quantas fotos cabem lado a lado no bloco de produto com várias variações (Figma 8561:77501). */
const PRODUCT_BLOCK_MAX_TILES = 3;

/**
 * Fotos do produto lado a lado (112px), no bloco de produto com várias variações. Só fotos inteiras, 3 por vez;
 * passando de 3, as setas (dentro da 1ª e da 3ª foto) andam uma foto por vez, sem ciclo: a da esquerda só aparece
 * depois de avançar e a da direita some na última. Clicar abre o carrossel na foto.
 */
function ProductImageTiles({ product }: { product: Product }) {
  const t = useT("checkoutInfo");
  const { allImages, modalItems } = useProductImages(product);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [start, setStart] = useState(0);
  const count = allImages.length;
  const lastStart = Math.max(0, count - PRODUCT_BLOCK_MAX_TILES);
  // Na prévia as fotos podem ser removidas com a fileira avançada.
  const first = Math.min(start, lastStart);
  const tiles: { src: string | null; index: number }[] =
    count === 0
      ? [{ src: null, index: 0 }]
      : allImages.slice(first, first + PRODUCT_BLOCK_MAX_TILES).map((src, i) => ({ src, index: first + i }));

  const arrow = (dir: "prev" | "next") => (
    <button
      type="button"
      onClick={() => setStart(first + (dir === "next" ? 1 : -1))}
      aria-label={t(dir === "next" ? "nextImage" : "previousImage")}
      className={`absolute top-1/2 -translate-y-1/2 z-10 size-6 bg-gray-4 hover:bg-gray-1 transition-all duration-300 ease-in-out flex items-center justify-center rounded-full cursor-pointer ${dir === "next" ? "right-1" : "left-1 rotate-180"}`}
    >
      <ArrowButton isOpen={false} />
    </button>
  );

  return (
    <>
      <div className="relative flex shrink-0 gap-3">
        {tiles.map(({ src, index }) => (
          <button
            key={src ?? "fallback"}
            type="button"
            disabled={!src}
            onClick={() => setOpenIndex(index)}
            aria-label={product.name}
            className="relative size-[112px] shrink-0 overflow-hidden rounded-lg border border-gray-6 bg-gray-1 enabled:cursor-pointer"
          >
            <ImageWithInitialFallback
              src={src}
              alt={product.name}
              name={product.name}
              fallbackId={product.id}
              fill
              sizes="112px"
              className="size-full border-0"
              letterClassName="text-2xl font-semibold"
            />
          </button>
        ))}
        {first > 0 && arrow("prev")}
        {first < lastStart && arrow("next")}
      </div>
      {modalItems.length > 0 && (
        <ImageCarouselModal
          items={modalItems}
          initialIndex={openIndex ?? 0}
          isOpen={openIndex !== null}
          onClose={() => setOpenIndex(null)}
          ticketName={product.name}
        />
      )}
    </>
  );
}

/**
 * Nome + preço ao lado das fotos do bloco de várias variações. Nome em uma linha: preço logo abaixo do
 * nome. Nome quebrando em mais linhas: preço no pé da coluna de 112px (Figma) — regra do usuário 18/12.
 * A quebra depende da largura e da fonte, então é medida (altura do nome × line-height), não estimada.
 */
function ProductBlockTitle({ name, price }: { name: string; price: string | null }) {
  const nameRef = useRef<HTMLParagraphElement>(null);
  const [multiLine, setMultiLine] = useState(false);

  useEffect(() => {
    const el = nameRef.current;
    if (!el) return;
    const check = () => {
      const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
      setMultiLine(lineHeight > 0 && el.getBoundingClientRect().height > lineHeight * 1.5);
    };
    check();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      className={`flex h-[112px] min-w-0 flex-1 flex-col py-2 text-sm font-semibold leading-[1.3] text-gray-12 ${multiLine ? "justify-between" : "justify-start gap-2"}`}
    >
      <p ref={nameRef} className="line-clamp-3 break-words">{name}</p>
      {price != null && <p>{price}</p>}
    </div>
  );
}

/** `loop={false}`: sem ciclo — seta da esquerda só depois de avançar, a da direita some na última foto. */
function ProductCardGallery({ product, loop = true }: { product: Product; loop?: boolean }) {
  const t = useT("checkoutInfo");
  const { allImages, modalItems } = useProductImages(product);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const safeIndex = Math.min(currentIndex, Math.max(0, allImages.length - 1));
  const currentSrc = allImages[safeIndex] ?? null;
  const hasMultiple = allImages.length > 1;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((i) => (i === 0 ? allImages.length - 1 : i - 1));
  };
  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((i) => (i === allImages.length - 1 ? 0 : i + 1));
  };

  return (
    <>
      <div
        className="w-[100px] h-[100px] rounded border border-gray-6 relative overflow-hidden shrink-0 group cursor-pointer"
        onClick={() => setIsModalOpen(true)}
      >
        <ImageWithInitialFallback
          src={currentSrc}
          alt={product.name}
          name={product.name}
          fallbackId={product.id}
          fill
          sizes="100px"
          className="size-full border-0"
          letterClassName="text-2xl font-semibold"
        />
        {hasMultiple && (
          <>
            {(loop || safeIndex > 0) && (
              <button
                type="button"
                onClick={handlePrev}
                className="absolute left-0 top-0 h-full w-7 flex items-center justify-center"
                aria-label={t("previousImage")}
              >
                <div className="rotate-180 scale-75 size-6 bg-gray-4 hover:bg-gray-1 transition-all duration-300 ease-in-out flex items-center justify-center rounded-full">
                  <ArrowButton isOpen={false} />
                </div>
              </button>
            )}
            {(loop || safeIndex < allImages.length - 1) && (
              <button
                type="button"
                onClick={handleNext}
                className="absolute right-0 top-0 h-full w-7 flex items-center justify-center"
                aria-label={t("nextImage")}
              >
                <div className="scale-75 size-6 bg-gray-4 hover:bg-gray-1 transition-all duration-300 ease-in-out flex items-center justify-center rounded-full">
                  <ArrowButton isOpen={false} />
                </div>
              </button>
            )}
            <div className="absolute bottom-1 left-0 right-0 flex justify-center gap-1">
              {allImages.map((_, idx) => (
                <span
                  key={idx}
                  className={`block rounded-full transition-all ${idx === safeIndex ? "w-3 h-1.5 bg-white" : "w-1.5 h-1.5 bg-white/50"}`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {modalItems.length > 0 && (
        <ImageCarouselModal
          items={modalItems}
          initialIndex={safeIndex}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          ticketName={product.name}
        />
      )}
    </>
  );
}

function DropdownTrigger({
  selected,
  sideLabel,
  variant,
}: {
  selected: Product["variations"][number] | null;
  sideLabel: string | undefined;
  /** "grid": select da grade de variações do bloco de produto (Figma 8550:76353). */
  variant: "mobile" | "desktop" | "grid";
}) {
  const t = useT("checkoutInfo");
  if (variant === "grid") {
    return (
      <div
        className={`w-full h-11 px-3 border rounded-lg cursor-pointer hover:border-gray-8 transition-colors flex items-center justify-between gap-1 min-w-0 ${selected ? "border-gray-6" : "border-gray-7"}`}
      >
        <p className={`text-sm leading-[1.3] truncate min-w-0 ${selected ? "text-gray-12" : "text-gray-11"}`}>
          {selected ? selected.name : t("selectOption")}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          {selected && sideLabel != null ? (
            <p className="text-sm font-bold text-gray-12 tabular-nums">{sideLabel}</p>
          ) : null}
          <Image src="/images/chevron-right-gray.svg" alt="" width={24} height={24} unoptimized className="shrink-0" />
        </div>
      </div>
    );
  }
  if (variant === "mobile") {
    return (
      <div className="w-full h-12 px-3 py-4 border border-gray-7 rounded-lg cursor-pointer hover:border-gray-8 transition-colors flex items-center justify-between gap-2 min-w-0">
        <p className={`text-base truncate min-w-0 ${selected ? "text-gray-12" : "text-gray-11"}`}>
          {selected ? selected.name : t("selectOption")}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          {selected && sideLabel != null ? (
            <p className="text-base font-bold text-gray-12 tabular-nums">{sideLabel}</p>
          ) : null}
          <ChevronDown className="size-5 text-gray-11" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full p-2 border border-gray-6 rounded-lg cursor-pointer hover:border-gray-8 transition-colors flex items-center justify-between gap-2 min-w-0">
      {selected ? (
        <>
          <p className="text-sm text-gray-12 truncate min-w-0">{selected.name}</p>
          {sideLabel != null ? (
            <p className="text-sm font-bold text-gray-12 shrink-0 tabular-nums">{sideLabel}</p>
          ) : null}
        </>
      ) : (
        <>
          <p className="text-sm text-gray-12">{t("selectOption")}</p>
          <span className="text-gray-12 shrink-0">›</span>
        </>
      )}
    </div>
  );
}

type ProductOption = VariationOptionView<Product["variations"][number]>;

/** Estado de uma opção no dropdown (esgotado / preço à direita), decidido pela tela. */
export type ProductOptionState = { disabled?: boolean; suffix?: string };

/** Um select do card: uma variação do kit (ex.: "Tamanho da camisa"). */
type ProductCardSelect = {
  key: string;
  title: string;
  options: DropdownOption[];
  selected: Product["variations"][number] | null;
  selectedId: string | null;
  onSelect: (opt: DropdownOption) => void;
  /** Opt-out escolhido na 1ª variação: as demais ficam desabilitadas e limpas. */
  disabled: boolean;
  dataAttribute: string;
};

/**
 * Card de produto do checkout: foto + nome + preço e UM select por variação. Kit com
 * várias variações (camisa, short…) = um card só com vários selects (23/11); produto
 * sem variação = card sem select.
 */
function ProductCard({
  product,
  selects,
  variant,
  showMissing,
  menuInPortal,
}: {
  product: Product;
  selects: ProductCardSelect[];
  variant: "mobile" | "desktop";
  showMissing: boolean;
  menuInPortal?: boolean;
}) {
  const t = useT("checkoutInfo");
  const hidePricing = useHidePricing();
  const priceLine = formatProductCardBasePriceLabel(product, t("includedInTicketPrice"));

  const missingBadge = showMissing && (
    <span className="self-start inline-flex items-center h-[27px] px-3 rounded-xl bg-[#fff7c2]">
      <span className="text-xs font-semibold leading-none text-[#4f3422]">{t("variationMissing")}</span>
    </span>
  );

  const dropdown = (sel: ProductCardSelect, triggerVariant: "mobile" | "desktop" | "grid") => {
    const sideLabel = sel.selected && !hidePricing
      ? previewVariationListPriceLabelForProduct(product, sel.selected.price, sel.selected.name)
      : undefined;
    return sel.disabled ? (
      <div className="opacity-50 pointer-events-none" aria-disabled>
        <DropdownTrigger selected={sel.selected} sideLabel={undefined} variant={triggerVariant} />
      </div>
    ) : (
      <Dropdown
        options={sel.options}
        // O bloco de várias variações tem `overflow-hidden` (cantos arredondados): a lista vai para o portal.
        menuInPortal={menuInPortal || triggerVariant === "grid"}
        dataAttribute={sel.dataAttribute}
        width="w-full"
        maxHeight="max-h-[200px]"
        selectedIds={sel.selectedId ? [sel.selectedId] : []}
        onSelect={sel.onSelect}
        trigger={() => (
          <DropdownTrigger selected={sel.selected} sideLabel={sideLabel} variant={triggerVariant} />
        )}
      />
    );
  };

  if (variant === "mobile") {
    return (
      <div className="bg-gray-2 border border-gray-6 rounded-xl">
        <div className="flex flex-col gap-3 p-4">
          {missingBadge}
          <div className="flex gap-3">
            <ProductCardGallery product={product} loop={selects.length <= 1} />
            {/* Mobile: preço sempre colado no nome; a regra de nome com 2+ linhas é só do desktop. */}
            <div className="flex flex-col gap-2 flex-1 min-w-0">
              <p className="text-base font-semibold text-gray-12">{product.name}</p>
              {!hidePricing && (
                <p className="text-sm font-semibold text-gray-11">{priceLine}</p>
              )}
            </div>
          </div>
        </div>
        {/* Linha só entre o produto e a 1ª variação; entre variações, apenas o espaço de 16px. */}
        {selects.map((sel, index) => (
          <div key={sel.key} className={index === 0 ? "p-4 border-t border-gray-6" : "px-4 pb-4"}>
            <p className="text-base text-gray-12 mb-2">{sel.title}</p>
            {dropdown(sel, "mobile")}
          </div>
        ))}
      </div>
    );
  }

  // Mais de uma variação (desktop): bloco na largura toda — fotos lado a lado e uma grade de 2
  // colunas com um select por variação (Figma 8550:76331). Os divisores são o `gap-px` sobre gray-6.
  if (selects.length > 1) {
    return (
      <div className="col-span-2 flex flex-col gap-px overflow-hidden rounded-xl border border-gray-6 bg-gray-6">
        <div className="flex flex-col gap-3 bg-gray-2 p-4">
          {missingBadge}
          <div className="flex items-center gap-3">
            <ProductImageTiles product={product} />
            <ProductBlockTitle name={product.name} price={hidePricing ? null : priceLine} />
          </div>
        </div>
        <div className="grid grid-cols-2 bg-gray-2">
          {selects.map((sel) => (
            <div key={sel.key} className="flex min-w-0 flex-col gap-2 p-4">
              <p className="text-sm leading-[1.3] text-gray-12">{sel.title}</p>
              {dropdown(sel, "grid")}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 border border-gray-6 rounded-lg p-4">
      {missingBadge}
      <div className="flex items-start gap-3">
        <ProductCardGallery product={product} />
        <div className="flex flex-col h-[100px] justify-between gap-2 flex-1 min-w-0">
          {/* Nome longo quebra (até 3 linhas cabem com o preço nos 100px), sem cortar em "…" na 1ª linha. */}
          <p className="text-sm text-gray-12 font-semibold line-clamp-3 break-words">{product.name}</p>
          {!hidePricing && (
            <p className="text-sm text-gray-11 font-semibold">{priceLine}</p>
          )}
        </div>
      </div>
      {selects.map((sel) => (
        <div key={sel.key} className="flex flex-col gap-2 border-t border-gray-6 pt-3">
          <p className="text-sm text-gray-12">{sel.title}</p>
          {dropdown(sel, "desktop")}
        </div>
      ))}
    </div>
  );
}

/**
 * Card de UM produto/kit com um select por variação; o opt-out "Sem interesse" entra
 * só no select da 1ª variação. Kit sem variação → card sem select; sem variação mas
 * opcional → select "Quer receber este item?" (Sim padrão / Não = "Sem interesse").
 */
function ProductVariationCards({
  product,
  selection,
  onChange,
  getOptionState,
  variant,
  requiredSection,
  menuInPortal,
}: {
  product: Product;
  selection: readonly string[];
  onChange: (ids: string[]) => void;
  getOptionState?: (product: Product, option: ProductOption) => ProductOptionState;
  variant: "mobile" | "desktop";
  requiredSection?: boolean;
  menuInPortal?: boolean;
}) {
  const t = useT("checkoutInfo");
  const groups = getVariationGroups(product);
  // Kit obrigatório não oferece "Sem interesse" em nenhuma variação.
  const optOut = offeredOptOutOption(product);
  const optedOut = !!optOut && selection.includes(optOut.id);

  // Obrigatório sem variação: "Quer receber este item?" travado em Sim (não dá para recusar).
  if (groups.length === 0 && product.isRequired) {
    const yes: Product["variations"][number] = { name: t("yes"), price: 0, stock: 0 };
    return (
      <ProductCard
        product={product}
        variant={variant}
        showMissing={false}
        selects={[
          {
            key: OPT_OUT_ONLY_GROUP_ID,
            title: t("wantThisItem"),
            options: [],
            selected: yes,
            selectedId: null,
            onSelect: () => {},
            disabled: true,
            dataAttribute: `variation-${product.id}`,
          },
        ]}
      />
    );
  }

  // Sem variação, só o opt-out: "Quer receber este item?" Sim (padrão = seleção vazia) / Não (= "Sem interesse").
  if (groups.length === 0 && optOut) {
    const yes = { ...optOut.variation, name: t("yes"), price: 0 };
    const no = { ...optOut.variation, name: t("no") };
    const yesId = `${product.id}:${OPT_OUT_ONLY_GROUP_ID}`;
    return (
      <ProductCard
        product={product}
        variant={variant}
        showMissing={false}
        menuInPortal={menuInPortal}
        selects={[
          {
            key: OPT_OUT_ONLY_GROUP_ID,
            title: t("wantThisItem"),
            options: [
              { id: yesId, label: yes.name },
              { id: optOut.id, label: no.name },
            ],
            selected: optedOut ? no : yes,
            selectedId: optedOut ? optOut.id : yesId,
            onSelect: (opt) => onChange(opt.id === optOut.id ? [optOut.id] : []),
            disabled: false,
            dataAttribute: `variation-${product.id}`,
          },
        ]}
      />
    );
  }

  const toDropdownOption = (option: ProductOption): DropdownOption => {
    const state = getOptionState?.(product, option) ?? {};
    return { id: option.id, label: option.variation.name, suffix: state.suffix, disabled: state.disabled };
  };

  let missing = false;
  const selects: ProductCardSelect[] = groups.map((group, index) => {
    const isFirst = index === 0;
    // "Sem interesse" em TODA variação e nenhuma trava a outra (27/11). Todas em
    // "Sem interesse" = kit recusado inteiro.
    const options = group.options.map(toDropdownOption);
    if (optOut) options.push(toDropdownOption(optOut));
    const picked =
      groupSelection(group, selection) ?? (optOut && isGroupOptedOut(product, selection, group) ? optOut : null);
    const disabled = false;
    if (options.length > 0 && !picked) missing = true;
    return {
      key: group.id,
      title: group.name ?? variationSectionTitle(product, t("chooseVariation")),
      options,
      selected: picked?.variation ?? null,
      selectedId: picked?.id ?? null,
      onSelect: (opt) => {
        if (opt.id) onChange(setGroupSelection(product, selection, group.id, opt.id));
      },
      disabled,
      dataAttribute: isFirst ? `variation-${product.id}` : `variation-${product.id}-${index}`,
    };
  });

  return (
    <ProductCard
      product={product}
      selects={selects}
      variant={variant}
      showMissing={!!requiredSection && missing}
      menuInPortal={menuInPortal}
    />
  );
}

const OPT_OUT_ONLY_GROUP_ID = "__opt_out_only__";

export function ProductsSection({
  title,
  products,
  participantIndex,
  selectedVariations,
  onSelectionChange,
  getOptionState,
  variant,
  requiredSection,
  menuInPortal,
}: {
  title: string;
  products: Product[];
  participantIndex: number;
  /** `getVariationKey(participantIndex, productId)` → opções escolhidas. */
  selectedVariations: Record<string, readonly string[] | undefined>;
  onSelectionChange: (participantIndex: number, productId: string, variationIds: string[]) => void;
  getOptionState?: (product: Product, option: ProductOption, participantIndex: number) => ProductOptionState;
  variant: "mobile" | "desktop";
  requiredSection?: boolean;
  /** Dentro de modal com rolagem: a lista dos selects abre por cima, sem ser cortada. */
  menuInPortal?: boolean;
}) {
  if (products.length === 0) return null;

  return (
    <div className={variant === "mobile" ? "py-4 border-b border-gray-6" : "mb-6"}>
      <h3 className={variant === "mobile" ? "text-base font-bold text-gray-12 mb-4" : "text-lg font-bold mb-4"}>
        {title}
      </h3>
      <div className={variant === "mobile" ? "flex flex-col gap-3" : "grid grid-cols-2 gap-4"}>
        {products.map((product) => (
          <ProductVariationCards
            key={product.id}
            product={product}
            selection={selectedVariations[getVariationKey(participantIndex, product.id)] ?? []}
            onChange={(ids) => onSelectionChange(participantIndex, product.id, ids)}
            getOptionState={
              getOptionState ? (p, option) => getOptionState(p, option, participantIndex) : undefined
            }
            variant={variant}
            requiredSection={requiredSection}
            menuInPortal={menuInPortal}
          />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function SubscriptionStep({
  event,
  onNext,
  onBack,
  isSubmitting = false,
  nextLabel,
}: SubscriptionStepProps) {
  const { raceQuantities, participants, updateParticipant } = useCheckout();
  const t = useT("checkoutInfo");
  const tCheckout = useT("checkout");
  // `gender` fica salvo com o rótulo pt-BR do InformationStep; aqui só traduz a exibição.
  const genderLabel = (gender: string) => {
    const v = gender.toLowerCase();
    if (v === "masculino") return t("genderMale");
    if (v === "feminino") return t("genderFemale");
    if (v === "outro") return t("genderOther");
    if (v === "prefiro não dizer") return t("genderPreferNotToSay");
    return gender;
  };
  const hidePricing = useHidePricing();
  const eventId = event?.id;

  const {
    loading,
    categories,
    categorizedTickets,
    uncategorizedTickets,
    allProducts,
    ticketProductsMap,
    getProductsForTicket,
    requiredProducts,
    additionalProducts,
  } = useSubscriptionData(eventId);

  // ---- Order autoritativa (backend) ---------------------------------------
  // Os valores de preço/taxa/total exibidos vêm da reserva criada pelo backend.
  // Cálculo local (parsing de `ticket.price`, % do evento) fica apenas como
  // fallback enquanto a query carrega — o estado autoritativo de quanto será
  // cobrado é sempre o do servidor (evita divergência com o que o usuário paga).
  const { orderId, currentOrder: timerCurrentOrder, syncFromOrder } = useCheckoutTimer();
  const { getOrder, patchProducts } = useCheckoutReservation();
  const queryClient = useQueryClient();
  const { data: orderData } = useQuery({
    queryKey: ["checkout-order", orderId],
    queryFn: async () => (orderId ? getOrder(orderId) : null),
    enabled: !!orderId,
    // Checkout exige 100% server-driven: nada de cache.
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
  });

  /* Eager-patch server-driven dos PRODUTOS: ao mudar variação/produto, envia o
   * PATCH /products (mesmo builder do "próximo") com DEBOUNCE e refetch da order
   * — o `pricing` do servidor (taxa/cupom sobre o subtotal com produtos) passa a
   * refletir a escolha sem esperar o "próximo". Guarda por assinatura evita
   * patch idêntico; falha é silenciosa (o "próximo" reenvia). */
  const lastProductsSigRef = useRef<string | null>(null);
  const productsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!orderId) return;
    // Kit com variação faltando fica de fora até completar (o backend rejeitaria o PATCH).
    const chosen = buildProductsPatchPayload(participants, (productId, ids) => {
      const product = allProducts.find((p) => p.id === productId);
      return !product || isSelectionComplete(product, ids);
    }).products;
    // Produtos sem variação (obrigatório / "Sim") também vão — senão não entram na inscrição.
    const payload = {
      products: withVariationlessProducts(
        chosen,
        buildParticipantTicketSlots(categorizedTickets, uncategorizedTickets, raceQuantities),
        participants,
        (ticketId) => allProducts.filter((p) => (ticketProductsMap[ticketId] ?? []).includes(p.id)),
      ),
    };
    const sig = JSON.stringify(payload);
    if (lastProductsSigRef.current === sig) return;
    lastProductsSigRef.current = sig;
    if (productsDebounceRef.current) clearTimeout(productsDebounceRef.current);
    productsDebounceRef.current = setTimeout(() => {
      patchProducts(orderId, payload)
        .then((updated) => {
          syncFromOrder(updated);
          queryClient.invalidateQueries({ queryKey: ["checkout-order", orderId] });
        })
        .catch(() => {
          lastProductsSigRef.current = null; // libera retry
        });
    }, 400);
    return () => {
      if (productsDebounceRef.current) clearTimeout(productsDebounceRef.current);
    };
  }, [
    orderId,
    participants,
    allProducts,
    ticketProductsMap,
    categorizedTickets,
    uncategorizedTickets,
    raceQuantities,
    patchProducts,
    syncFromOrder,
    queryClient,
  ]);

  // Map ticketId → preço unitário (em reais) vindo da order.
  const orderTicketPriceById = useMemo(() => {
    const m = new Map<string, number>();
    orderData?.tickets.forEach((t) => {
      // Pré-pagamento: ignora cupons automáticos (QUANTITY/AGE) — o desconto
      // só deve aparecer no resumo da PaymentStep.
      const cents = ticketUnitPriceForPrePaymentCents(t, orderData?.coupon);
      m.set(t.ticketId, cents / 100);
    });
    return m;
  }, [orderData]);

  const getTicketPrice = (ticket: Ticket): number => {
    const fromOrder = orderTicketPriceById.get(ticket.id);
    if (typeof fromOrder === "number") return fromOrder;
    // Fallback: parse local da string (ex.: "R$ 199,90") enquanto a order
    // ainda não foi carregada.
    try {
      return parseFloat(ticket.price.replace(/[^\d,]/g, "").replace(",", "."));
    } catch {
      return 0;
    }
  };

  /* `getVariationKey(participante, produto)` → opções escolhidas (uma por
   * variação do kit, na ordem dos grupos) ou só o opt-out "Sem interesse". */
  const [selectedVariations, setSelectedVariations] = useState<Record<string, string[]>>({});
  const [selectedParticipant, setSelectedParticipant] = useState<number>(0);
  const [expandedParticipants, setExpandedParticipants] = useState<Record<number, boolean>>({ 0: true });
  const [completedParticipants, setCompletedParticipants] = useState<Record<number, boolean>>({});
  // Expand/collapse dos produtos por participante no detalhe do resumo mobile (igual PaymentStep).
  const [expandedDetailProducts, setExpandedDetailProducts] = useState<Record<number, boolean>>({});

  const isUpdatingFromContextRef = useRef(false);

  const participantsWithTickets = useMemo(
    () => buildParticipantTicketSlots(categorizedTickets, uncategorizedTickets, raceQuantities),
    [raceQuantities, categorizedTickets, uncategorizedTickets],
  );

  const getRequiredProductsForParticipant = (participantIndex: number): Product[] => {
    const participantTicket = participantsWithTickets.find(
      (p) => p.participantIndex === participantIndex
    );
    if (!participantTicket) return [];
    const ticketProducts = getProductsForTicket(participantTicket.ticketId);
    // Seção obrigatória = `isRequired` (organizador marca no modal; sem "Sem interesse").
    // Opcional (padrão) vai para "Produtos adicionais" — incluso ou pago (regra 25/11).
    return ticketProducts.filter((p) => p.isRequired);
  };

  const getAdditionalProductsForParticipant = (participantIndex: number): Product[] => {
    const participantTicket = participantsWithTickets.find(
      (p) => p.participantIndex === participantIndex
    );
    if (!participantTicket) return [];
    const ticketProducts = getProductsForTicket(participantTicket.ticketId);
    // Opcionais = não obrigatórios (inclusos ou pagos).
    return ticketProducts.filter((p) => !p.isRequired);
  };

  useEffect(() => {
    if (isUpdatingFromContextRef.current) {
      isUpdatingFromContextRef.current = false;
      return;
    }

    const variationsByParticipant: Record<number, Record<string, string[]>> = {};

    Object.keys(selectedVariations).forEach((key) => {
      try {
        const { participantIndex, productId } = parseVariationKey(key);
        if (!variationsByParticipant[participantIndex]) {
          variationsByParticipant[participantIndex] = {};
        }
        variationsByParticipant[participantIndex][productId] = selectedVariations[key];
      } catch {
        console.warn("Invalid variation key format:", key);
      }
    });

    Object.keys(variationsByParticipant).forEach((participantIndexStr) => {
      const participantIndex = Number(participantIndexStr);
      const participantVariations = variationsByParticipant[participantIndex];
      const currentVariations = participants[participantIndex]?.productVariations || {};
      const hasChanges = JSON.stringify(currentVariations) !== JSON.stringify(participantVariations);

      if (hasChanges) {
        isUpdatingFromContextRef.current = true;
        updateParticipant(participantIndex, { productVariations: participantVariations });
      }
    });
  }, [selectedVariations]);

  useEffect(() => {
    if (isUpdatingFromContextRef.current) {
      isUpdatingFromContextRef.current = false;
      return;
    }

    const updated: Record<string, string[]> = {};

    const allProductsList = [...requiredProducts, ...additionalProducts];
    const productIdMap = new Map<string, string>();
    allProductsList.forEach((product) => {
      productIdMap.set(product.id, product.id);
      if (product.id.length > 8) {
        productIdMap.set(product.id.substring(0, 8), product.id);
      }
    });

    participantsWithTickets.forEach(({ participantIndex }) => {
      const participant = participants[participantIndex];
      if (participant?.productVariations) {
        Object.keys(participant.productVariations).forEach((savedProductId) => {
          const fullProductId =
            productIdMap.get(savedProductId) ||
            allProductsList.find((p) => p.id.startsWith(savedProductId))?.id ||
            savedProductId;

          if (fullProductId) {
            const variationKey = getVariationKey(participantIndex, fullProductId);
            // Sessão antiga guarda id único (string) → normaliza para lista.
            updated[variationKey] = selectionIds(participant.productVariations![savedProductId]);
          }
        });
      }
    });

    setSelectedVariations((prev) => {
      const prevKeys = Object.keys(prev).sort();
      const updatedKeys = Object.keys(updated).sort();
      const keysMatch =
        prevKeys.length === updatedKeys.length &&
        prevKeys.every((key, i) => key === updatedKeys[i]);

      if (keysMatch) {
        const valuesMatch = prevKeys.every((key) => sameIds(prev[key], updated[key]));
        if (valuesMatch) return prev;
      }

      return { ...prev, ...updated };
    });
  }, [participants, participantsWithTickets, requiredProducts, additionalProducts]);

  useEffect(() => {
    if (loading) return;

    setSelectedVariations((prev) => {
      const merged = { ...prev };
      let changed = false;

      for (const { participantIndex, ticketId } of participantsWithTickets) {
        const ticketProductIds = ticketProductsMap[ticketId] || [];
        if (ticketProductIds.length === 0) continue;

        const ticketProducts = allProducts.filter((p) => ticketProductIds.includes(p.id));

        for (const product of ticketProducts) {
          const key = getVariationKey(participantIndex, product.id);
          const current = merged[key] ?? [];
          const next = withAutoSelections(merged, participantIndex, product, current);
          if (!sameIds(current, next)) {
            merged[key] = next;
            changed = true;
          }
        }
      }

      return changed ? merged : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, participantsWithTickets, allProducts, ticketProductsMap]);

  /** Quantos OUTROS participantes já escolheram esta opção (desconta do estoque). */
  const countOthersUsingOption = (
    selections: Record<string, readonly string[] | undefined>,
    participantIndex: number,
    product: Product,
    optionId: string,
  ): number => {
    let count = 0;
    for (const { participantIndex: pi } of participantsWithTickets) {
      if (pi === participantIndex) continue;
      if (selections[getVariationKey(pi, product.id)]?.includes(optionId)) count++;
    }
    return count;
  };

  /* Auto-seleciona as variações de opção única ainda vazias (espelha
   * `autoSelectableOptions`): não mexe em quem escolheu "Sem interesse" e pula
   * opção esgotada (contando as escolhas dos outros participantes). */
  const withAutoSelections = (
    selections: Record<string, readonly string[] | undefined>,
    participantIndex: number,
    product: Product,
    ids: string[],
  ): string[] => {
    if (isOptedOut(product, ids)) return ids;
    const groups = getVariationGroups(product);
    let next = ids;
    for (const { groupId, option } of autoSelectableOptions(product)) {
      const group = groups.find((g) => g.id === groupId);
      if (!group || groupSelection(group, next)) continue;
      const othersUsing = countOthersUsingOption(selections, participantIndex, product, option.id);
      if (isVariationEffectivelySoldOut(product, option.variation, othersUsing)) continue;
      next = setGroupSelection(product, next, groupId, option.id);
    }
    return next;
  };

  const getOptionState = (
    product: Product,
    option: VariationOptionView<Product["variations"][number]>,
    forParticipantIndex: number,
  ): ProductOptionState => {
    const othersUsing = countOthersUsingOption(selectedVariations, forParticipantIndex, product, option.id);
    const soldOut = isVariationEffectivelySoldOut(product, option.variation, othersUsing);
    return {
      suffix: soldOut || hidePricing
        ? undefined
        : previewVariationListPriceLabelForProduct(product, option.variation.price, option.variation.name),
      disabled: soldOut,
    };
  };

  const getSelectionIds = (participantIndex: number, product: Product): string[] =>
    selectedVariations[getVariationKey(participantIndex, product.id)] ??
    selectionIds(participants[participantIndex]?.productVariations?.[product.id]);

  /** Opção que define o preço (a 1ª escolhida; opt-out quando recusou o kit). */
  const getSelectedVariation = (
    participantIndex: number,
    product: Product,
  ): Product["variations"][number] | null =>
    primarySelectedVariation(product, getSelectionIds(participantIndex, product));

  const handleSelectionChange = (participantIndex: number, productId: string, ids: string[]) => {
    const variationKey = getVariationKey(participantIndex, productId);
    const product = allProducts.find((p) => p.id === productId);
    setSelectedVariations((prev) => {
      // Voltar de "Sem interesse" para uma opção real re-preenche as variações de opção única.
      const next = product ? withAutoSelections(prev, participantIndex, product, ids) : ids;
      return { ...prev, [variationKey]: next };
    });
  };

  const handleParticipantSelect = (participantIndex: number) => {
    setExpandedParticipants({ [participantIndex]: true });
    setSelectedParticipant(participantIndex);
  };

  const hasAllRequiredVariations = (participantIndex: number): boolean => {
    const allParticipantProducts = [
      ...getRequiredProductsForParticipant(participantIndex),
      ...getAdditionalProductsForParticipant(participantIndex),
    ];
    // Produto com escolha real (alguma variação com >1 opção, ou opt-out) exige
    // UMA opção por variação — ou o opt-out sozinho.
    const productsNeedingSelection = allParticipantProducts.filter(productOffersChoice);
    if (productsNeedingSelection.length === 0) return true;

    return productsNeedingSelection.every((product) =>
      isSelectionComplete(product, getSelectionIds(participantIndex, product)),
    );
  };

  /* Sem o atalho de `completedParticipants`: com várias variações dá para
   * "descompletar" depois de salvar (sair do "Sem interesse" esvazia as outras
   * variações), e o selo/CTA precisam refletir isso. Salvar já exige completo. */
  const isParticipantComplete = (participantIndex: number): boolean =>
    hasAllRequiredVariations(participantIndex);

  /* Existe outro participante PENDENTE além deste? Usado pra decidir o label do
   * botão do card no mobile: "Salvar e próximo" quando há um próximo pra abrir,
   * "Salvar" no último/único. Espelha exatamente o filtro de `nextParticipant`
   * em `handleSaveAndNext` (exclui o atual + os já confirmados + os que já têm
   * todas as variações). */
  const hasNextPendingParticipant = (participantIndex: number): boolean =>
    participantsWithTickets.some((p) => {
      if (p.participantIndex === participantIndex) return false;
      if (completedParticipants[p.participantIndex]) return false;
      return !hasAllRequiredVariations(p.participantIndex);
    });

  /* Ao montar a página, se o primeiro participante já está completo (ex.:
   * todos os produtos têm variação única auto-preenchida pelo effect da linha
   * 495, ou usuário voltou da próxima etapa com seleções salvas), abre o
   * primeiro pendente em vez de manter o 0 expandido. Roda uma única vez por
   * mount — depois disso, navegação entre cards fica nas mãos do usuário
   * (toggle/save-and-next). */
  const initialFocusRef = useRef(false);
  useEffect(() => {
    if (initialFocusRef.current) return;
    if (loading) return;
    if (participantsWithTickets.length === 0) return;

    const firstPending = participantsWithTickets.find(
      (p) => !hasAllRequiredVariations(p.participantIndex)
    );
    if (firstPending && firstPending.participantIndex !== selectedParticipant) {
      setSelectedParticipant(firstPending.participantIndex);
      setExpandedParticipants({ [firstPending.participantIndex]: true });
    }
    initialFocusRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, participantsWithTickets, selectedVariations]);

  /* `advanceOnComplete`: quando NÃO há próximo pendente (último/único
   * participante), avança a etapa via `onNext()`. O desktop usa o default
   * `true` (o botão do resumo é o único meio de avançar). No mobile passamos
   * `false`: o card apenas salva/minimiza e o avanço fica a cargo do botão
   * "Confirmar produtos" do menu fixo. */
  const handleSaveAndNext = (participantIndex: number, advanceOnComplete = true) => {
    if (!isParticipantComplete(participantIndex)) return;

    const newCompleted = { ...completedParticipants, [participantIndex]: true };
    setCompletedParticipants(newCompleted);

    setExpandedParticipants((prev) => {
      const newState = { ...prev };
      delete newState[participantIndex];
      return newState;
    });

    const nextParticipant = participantsWithTickets.find((p) => {
      if (p.participantIndex === participantIndex) return false;
      if (newCompleted[p.participantIndex]) return false;
      return !hasAllRequiredVariations(p.participantIndex);
    });

    if (nextParticipant) {
      setSelectedParticipant(nextParticipant.participantIndex);
      setExpandedParticipants((prev) => ({
        ...prev,
        [nextParticipant.participantIndex]: true,
      }));
    } else if (advanceOnComplete) {
      onNext();
    }

    // Mobile: ao salvar, sobe o scroll da tela (após o reflow do colapso/expansão).
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  };

  const getAdditionalProductsTotal = (participantIndex: number): number => {
    const participantAdditionalProducts = getAdditionalProductsForParticipant(participantIndex);
    return participantAdditionalProducts.reduce((total, product) => {
      const selectedVariation = getSelectedVariation(participantIndex, product);
      if (!selectedVariation) return total;
      return total + billableReaisForProductSelection(product, selectedVariation);
    }, 0);
  };

  const getRequiredProductsTotal = (participantIndex: number): number => {
    const participantRequiredProducts = getRequiredProductsForParticipant(participantIndex);
    return participantRequiredProducts.reduce((total, product) => {
      const selectedVariation = getSelectedVariation(participantIndex, product);
      return total + billableReaisForProductSelection(product, selectedVariation);
    }, 0);
  };

  const getAllProductsTotal = (participantIndex: number): number =>
    getRequiredProductsTotal(participantIndex) + getAdditionalProductsTotal(participantIndex);

  const getAdditionalProductsCount = (participantIndex: number): number => {
    const participantAdditionalProducts = getAdditionalProductsForParticipant(participantIndex);
    return participantAdditionalProducts.filter((product) => {
      // Incluso é grátis → nunca conta como item adicional (mesmo selecionado).
      if (product.isIncludedInTicket) return false;
      if (getSelectionIds(participantIndex, product).length === 0) return false;
      // "Sem interesse" = opt-out: não conta como item adicional (nem soma — o
      // total já zera via billableReaisForProductSelection). Sem isso, aparecia
      // "1x Item adicional: R$ 0,00".
      const selectedVariation = getSelectedVariation(participantIndex, product);
      if (selectedVariation && isSemInteresseVariation(selectedVariation)) return false;
      return true;
    }).length;
  };

  const { totalParticipants, totalPrice } = useMemo(() => {
    let participantsCount = 0;
    let total = 0;
    participantsWithTickets.forEach(({ ticket }) => {
      participantsCount++;
      total += getTicketPrice(ticket);
    });
    return { totalParticipants: participantsCount, totalPrice: total };
  }, [participantsWithTickets]);

  const groupedTickets = useMemo(() => {
    const grouped: Array<{
      quantity: number;
      raceName: string;
      categoryName?: string;
      distance: string;
      price: number;
      total: number;
    }> = [];

    const ticketMap = new Map<string, { ticket: Ticket; quantity: number }>();
    const categoryById = new Map(categories.map((c) => [c.id, c.name]));

    participantsWithTickets.forEach(({ ticket }) => {
      const existing = ticketMap.get(ticket.id);
      if (existing) {
        existing.quantity++;
      } else {
        ticketMap.set(ticket.id, { ticket, quantity: 1 });
      }
    });

    ticketMap.forEach(({ ticket, quantity }) => {
      grouped.push({
        quantity,
        raceName: ticket.name,
        categoryName: ticket.groupId ? categoryById.get(ticket.groupId) : undefined,
        distance: hasDisplayableDistance(ticket.distance) ? `${ticket.distance} ${ticket.distanceUnit || ""}` : "",
        price: getTicketPrice(ticket),
        total: getTicketPrice(ticket) * quantity,
      });
    });

    return grouped;
  }, [participantsWithTickets, categories]);

  const totalProductsPrice = useMemo(() => {
    return participantsWithTickets.reduce((total, { participantIndex }) => {
      return total + getAllProductsTotal(participantIndex);
    }, 0);
  }, [participantsWithTickets, selectedVariations, allProducts]);

  // Cupom aplicado + cálculo de desconto. No SubscriptionStep o estado local
  // de produtos é SEMPRE a fonte da verdade — o backend só recebe via
  // `patchProducts` no `handleNext`, então o `pricing.couponDiscount` /
  // `pricing.total` podem refletir um snapshot stale (produto antigo,
  // variação trocada por gratuita, etc.). Calculamos tudo client-side com
  // `computeCouponDiscount` espelhando a regra do backend, e ele reconcilia
  // no save.
  //
  // Prioriza `currentOrder` do CheckoutTimerContext: ele é populado pela
  // response do `patchCoupon` (que tem certeza de incluir `applyToProducts`).
  // O GET /orders pode omitir esse campo em algumas versões do backend, então
  // usamos o snapshot do timer como fonte primária e o orderData como fallback.
  const appliedCoupon = timerCurrentOrder?.coupon ?? orderData?.coupon ?? null;
  // Todo cupom (inclusive QUANTITY, desde 2026-09-30) aparece pré-pagamento. Cupom é
  // UMA linha só (qualquer tipo): valor de `pricing.couponDiscount`, rótulo por `couponType`.
  const showCouponDiscount = !!appliedCoupon;
  const appliedVoucher = timerCurrentOrder?.voucher ?? orderData?.voucher ?? null;

  // Pricing do servidor (centavos). O backend recomputa a cada PATCH /products
  // (debounce acima) e devolve a linha de cupom + voucher + taxa + total. Usa
  // server sempre que há pricing; o fallback client-side cobre só o load.
  const serverPricing = orderData?.pricing ?? timerCurrentOrder?.pricing ?? null;
  const useServerPricing = !!serverPricing;

  // ── Fallback client-side (só durante o load, antes do 1º pricing) ──
  const couponBreakdown = useMemo(
    () => computeCouponDiscount(appliedCoupon, totalPrice, totalProductsPrice),
    [appliedCoupon, totalPrice, totalProductsPrice],
  );
  const voucherFallback = useMemo(() => {
    if (!appliedVoucher) return 0;
    const cents =
      timerCurrentOrder?.pricing?.voucherDiscount ??
      orderData?.pricing?.voucherDiscount ??
      0;
    return Math.min(totalPrice, Math.max(0, cents / 100));
  }, [appliedVoucher, timerCurrentOrder, orderData, totalPrice]);

  // ── Valores exibidos: SERVER quando há pricing, senão fallback ──
  const couponDiscountAmount = !showCouponDiscount
    ? 0
    : useServerPricing
      ? (serverPricing!.couponDiscount ?? 0) / 100
      : couponBreakdown.totalDiscount;
  const hasCouponLine = !!appliedCoupon && showCouponDiscount && couponDiscountAmount > 0;
  // Cupons automáticos além do principal/manual (uma linha cada, acima do cupom).
  const autoCouponLines = orderAutoCouponLines(timerCurrentOrder?.autoCoupons ?? orderData?.autoCoupons, tCheckout);
  const autoCouponDiscountAmount = autoCouponLines.reduce((s, line) => s + line.amount, 0);

  const voucherDiscountAmount = useServerPricing
    ? (serverPricing!.voucherDiscount ?? 0) / 100
    : voucherFallback;
  const hasVoucherLine = !!appliedVoucher && voucherDiscountAmount > 0;

  // Subtotal pós-desconto — base da taxa no FALLBACK ((tickets+produtos) -
  // cupom - voucher), clamp em 0.
  const subtotalAfterCoupon = useMemo(
    () =>
      Math.max(
        0,
        totalPrice + totalProductsPrice - couponDiscountAmount - autoCouponDiscountAmount - voucherDiscountAmount,
      ),
    [totalPrice, totalProductsPrice, couponDiscountAmount, autoCouponDiscountAmount, voucherDiscountAmount],
  );

  // Taxa e total: no caminho SERVER vêm direto da order; no FALLBACK, recomputa.
  const serviceFee = useServerPricing
    ? (serverPricing!.serviceFee ?? 0) / 100
    : subtotalAfterCoupon * ((event.participantFeePercent ?? 0) / 100);
  const totalAmount = useServerPricing
    ? (serverPricing!.total ?? 0) / 100
    : subtotalAfterCoupon + serviceFee;

  if (loading) return <Loading />;

  const currentParticipant = participants[selectedParticipant];
  const currentParticipantTicket = participantsWithTickets.find(
    (p) => p.participantIndex === selectedParticipant
  );
  if (!currentParticipant || !currentParticipantTicket) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <p className="text-gray-11">{t("noParticipantFound")}</p>
      </div>
    );
  }

  /* Confirmação liberada quando nenhum card está ABERTO e todos os participantes
   * estão completos — pelo MESMO `isParticipantComplete` que pinta o selo
   * "Concluído" no card. Ver `canConfirmProductStep` para o porquê de não exigir
   * mais a confirmação explícita: ela travava a etapa quando não havia card a
   * abrir. Reusado pelo botão "Confirmar produtos" (mobile) e pelo CTA da barra. */
  const canConfirmProducts = canConfirmProductStep({
    totalParticipants,
    anyParticipantExpanded: Object.values(expandedParticipants).some(Boolean),
    participantsComplete: participantsWithTickets.map(({ participantIndex }) =>
      isParticipantComplete(participantIndex),
    ),
  });

  /* Detalhe rico do resumo mobile (cards de participante + produtos com imagem),
   * renderizado dentro do bottom-sheet do MobileSummaryBar via `extraDetails`.
   * Mesma estrutura da tela de Pagamento pra manter paridade. */
  const productsSummaryDetails = (
    <div className="flex flex-col">
      {participantsWithTickets.map(({ ticket, participantIndex }, index) => {
        const participant = participants[participantIndex];
        const ticketPrice = getTicketPrice(ticket);
        const categoryName = ticket.groupId
          ? categories.find((c) => c.id === ticket.groupId)?.name
          : undefined;

        const allProducts = [
          ...getRequiredProductsForParticipant(participantIndex),
          ...getAdditionalProductsForParticipant(participantIndex),
        ]
          .map((product) => ({
            product,
            variation: getSelectedVariation(participantIndex, product),
          }))
          // Só lista o produto depois que a variação foi escolhida (e não é "sem
          // interesse"). Antes de selecionar/salvar nada, o detalhe não mostra
          // produtos — evitava aparecer item do kit com "Tamanho: N/A".
          .filter(
            ({ variation }) => variation != null && !isSemInteresseVariation(variation),
          )
          .map(({ product, variation }) => {
            const priceReais = billableReaisForProductSelection(product, variation);
            const ids = getSelectionIds(participantIndex, product);
            return {
              product,
              name: product.name,
              priceReais,
              // 1 escolha: "M" (com o prefixo "Tamanho:"); várias: "Grupo: Opção · Grupo: Opção".
              size: selectionLabel(product, ids) || (variation?.name ?? null),
              multiChoice: resolveSelection(product, ids).length > 1,
              isIncluded: priceReais === 0,
            };
          });
        const optional = allProducts.filter((p) => !p.isIncluded);
        const included = allProducts.filter((p) => p.isIncluded);
        const optionalTotal = optional.reduce((sum, p) => sum + p.priceReais, 0);
        const hasAnyProduct = allProducts.length > 0;
        const expanded = !!expandedDetailProducts[participantIndex];

        return (
          <div
            key={participantIndex}
            className={`${index > 0 ? "border-t border-gray-6 pt-4" : "pb-4"}`}
          >
            {/* Card do participante */}
            <div className="border border-gray-6 rounded-xl p-2 mb-4 w-full">
              <div className="flex items-center gap-2">
                <div className="size-10 rounded-full bg-gray-5 flex items-center justify-center shrink-0 overflow-hidden relative">
                  {participant?.name ? (
                    <span className="text-sm font-bold text-gray-12">
                      {participant.name.charAt(0).toUpperCase()}
                    </span>
                  ) : (
                    <ImageWithInitialFallback
                      src={event.bannerUrl}
                      alt={event.name}
                      name={event.name}
                      fallbackId={event.id}
                      fill
                      sizes="40px"
                      className="size-full"
                      imgClassName="object-cover"
                      letterClassName="text-sm font-bold"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-12 font-family-dm-sans">
                    {participant?.name || t("participantN", { n: participantIndex + 1 })}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-gray-11 font-family-dm-sans">
                    {participant?.birthDate && (
                      <>
                        {formatDateShort(participant.birthDate)}
                        {(participant?.gender || participant?.cpf) && (
                          <span className="size-1 bg-gray-11 rounded-full" />
                        )}
                      </>
                    )}
                    {participant?.gender && (
                      <>
                        {genderLabel(participant.gender).charAt(0).toUpperCase()}
                        {participant?.cpf && (
                          <span className="size-1 bg-gray-11 rounded-full" />
                        )}
                      </>
                    )}
                    {participant?.cpf && maskCPF(participant.cpf)}
                  </div>
                </div>
              </div>
            </div>

            {/* Ingresso — categoria acima do nome */}
            <div className="flex items-end justify-between gap-3 mb-3">
              <div className="flex flex-col gap-0.5 min-w-0">
                <p className="font-family-dm-sans font-normal text-xs leading-[1.3] text-gray-11">
                  {categoryName || t("standaloneTicket")}
                </p>
                <p className="font-manrope font-bold text-sm leading-[1.2] text-gray-12 truncate">
                  {ticket.name}
                </p>
              </div>
              {!hidePricing && (
                <p className="font-manrope font-bold text-sm leading-[1.2] text-gray-12 shrink-0">
                  {formatPrice(ticketPrice)}
                </p>
              )}
            </div>

            {/* Resumo de produtos: adicionais (cobrados) + inclusos (grátis). */}
            {optional.length > 0 && (
              <div className="mb-3">
                <p className="text-sm font-medium text-gray-12 flex items-center justify-between">
                  <span>
                    {optional.length}x{" "}
                    {optional.length > 1 ? t("additionalItemsOther") : t("additionalItemsOne")}
                  </span>
                  {!hidePricing && <span className="font-bold">{formatPrice(optionalTotal)}</span>}
                </p>
              </div>
            )}
            {included.length > 0 && (
              <div className="mb-3 flex items-baseline gap-1 text-gray-12 font-family-manrope">
                <span className="text-sm font-medium">
                  {included.length}x{" "}
                  {included.length > 1 ? t("includedItemsOther") : t("includedItemsOne")}
                </span>
              </div>
            )}

            {/* Lista expandida — todos os produtos com imagem + tamanho. */}
            {expanded && hasAnyProduct && (
              <div className="mb-4">
                {allProducts.map((item, productIndex) => (
                  <div
                    key={item.product.id ?? productIndex}
                    className="bg-gray-2 border border-gray-6 rounded-xl mb-3"
                  >
                    <div className="flex gap-3 p-3 border-b border-gray-6">
                      <div className="relative w-[64px] h-[64px] shrink-0 overflow-hidden rounded border border-gray-6">
                        <ImageWithInitialFallback
                          src={item.product.image}
                          alt={item.name}
                          name={item.name}
                          fallbackId={item.product.id}
                          fill
                          sizes="64px"
                          className="size-full border-0"
                          imgClassName="object-cover"
                          letterClassName="text-lg font-semibold"
                        />
                      </div>
                      <div className="flex flex-col justify-between flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-12 font-family-dm-sans line-clamp-2 flex-1 min-w-0">
                          {item.name}
                        </p>
                        {!hidePricing && (
                          <p className="text-sm font-semibold text-gray-12 font-manrope">
                            {item.isIncluded ? t("included") : formatPrice(item.priceReais)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="px-3 py-2.5">
                      <div className="flex gap-1 items-center">
                        {!item.multiChoice && (
                          <p className="text-sm text-gray-12 font-family-dm-sans">{t("sizeLabel")}</p>
                        )}
                        <p className="text-sm font-semibold text-gray-12 font-manrope">
                          {item.size || "N/A"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {hasAnyProduct && (
              <button
                type="button"
                onClick={() =>
                  setExpandedDetailProducts((prev) => ({
                    ...prev,
                    [participantIndex]: !prev[participantIndex],
                  }))
                }
                className="text-sm font-medium text-gray-11 font-family-dm-sans underline"
              >
                {expanded ? t("showLess") : t("showMore")}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      {/* Mobile Layout */}
      <div className="w-full md:hidden flex flex-col pb-52">
        <div className="pb-4 md:pb-0 md:py-6">
          <p className="text-sm text-gray-11">
            {t("configureKitHint")}
          </p>
        </div>

        <div className="pb-6 flex flex-col gap-4">
          {participantsWithTickets.map(({ ticket, participantIndex }, index) => {
            const participant = participants[participantIndex];
            const isExpanded = expandedParticipants[participantIndex] || false;
            const ticketPrice = getTicketPrice(ticket);
            const isCompleted = isParticipantComplete(participantIndex);

            return (
              <div
                key={participantIndex}
                className="border border-gray-6 rounded-xl bg-white"
              >
                {/* Header */}
                <div
                  className={`p-2 border-b border-gray-6 ${!isExpanded ? "hover:bg-gray-2 transition-colors cursor-pointer" : ""}`}
                  onClick={!isExpanded ? () => handleParticipantSelect(participantIndex) : undefined}
                >
                  <div className="flex items-center gap-2 p-2 border border-gray-6 rounded-xl">
                    <div className="w-10 h-10 rounded-full bg-gray-5 flex items-center justify-center shrink-0 overflow-hidden relative">
                      {participant?.name ? (
                        <span className="text-sm font-bold text-gray-12">
                          {participant.name.charAt(0).toUpperCase()}
                        </span>
                      ) : (
                        <ImageWithInitialFallback
                          src={event.bannerUrl}
                          alt={event.name}
                          name={event.name}
                          fallbackId={event.id}
                          fill
                          sizes="40px"
                          className="size-full"
                          imgClassName="object-cover"
                          letterClassName="text-sm font-bold"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-12">
                        {participant?.name || t("participantN", { n: index + 1 })}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-gray-11">
                        {participant?.birthDate && (
                          <>
                            {formatDateShort(participant.birthDate)}
                            <span className="size-1 bg-gray-11 rounded-full" />
                          </>
                        )}
                        {participant?.gender && (
                          <>
                            {genderLabel(participant.gender)}
                            {participant?.cpf && (
                              <span className="size-1 bg-gray-11 rounded-full" />
                            )}
                          </>
                        )}
                        {participant?.cpf && maskCPF(participant.cpf)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Collapsed View */}
                <div
                  className={`transition-all duration-300 ease-in-out ${!isExpanded ? "max-h-[200px] opacity-100" : "max-h-0 opacity-0 overflow-hidden"}`}
                >
                  <div className="px-3 py-5 border-b border-gray-6">
                    {getAdditionalProductsCount(participantIndex) > 0 && (
                      <div className="flex items-center justify-between mb-6">
                        <p className="text-sm font-semibold text-gray-12">
                          {getAdditionalProductsCount(participantIndex)}x {getAdditionalProductsCount(participantIndex) > 1 ? t("additionalItemsOther") : t("additionalItemsOne")}:
                        </p>
                        {!hidePricing && (
                          <p className="text-base font-bold text-gray-12">
                            {formatPrice(getAdditionalProductsTotal(participantIndex))}
                          </p>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex flex-col gap-0.5 min-w-0">
                        {ticket.groupId && categories.find((c) => c.id === ticket.groupId)?.name ? (
                          <span className="text-xs font-normal text-gray-11">
                            {categories.find((c) => c.id === ticket.groupId)?.name}
                          </span>
                        ) : (
                          <span className="text-xs font-normal text-gray-11">{t("standaloneTicket")}</span>
                        )}
                        <span className="text-sm font-semibold text-gray-12">{ticket.name}</span>
                      </span>
                      {!hidePricing && <p className="text-base font-bold text-gray-12 shrink-0">{formatPrice(ticketPrice)}</p>}
                    </div>
                  </div>
                  <div className="px-3 py-4 flex items-center justify-between">
                    <div
                      className={`px-3 py-1 rounded-full text-sm font-medium ${isCompleted ? "bg-primary-3 text-primary-12" : "bg-yellow-3 text-yellow-12"}`}
                    >
                      {isCompleted ? t("completed") : t("pending")}
                    </div>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleParticipantSelect(participantIndex);
                      }}
                      variant="ghost"
                      size="sm"
                      className="border border-gray-6"
                    >
                      {isCompleted ? t("edit") : t("selectAction")}
                    </Button>
                  </div>
                </div>

                {/* Expanded View */}
                <div
                  className={`transition-all duration-300 ease-in-out ${isExpanded ? "max-h-[5000px] opacity-100" : "max-h-0 opacity-0 overflow-hidden pointer-events-none"}`}
                >
                  <div className="p-4 border-b border-gray-6">
                    <div className="pb-4 border-b border-gray-6">
                      {getAdditionalProductsCount(participantIndex) > 0 && (
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-sm font-semibold text-gray-12">
                            {getAdditionalProductsCount(participantIndex)}x {getAdditionalProductsCount(participantIndex) > 1 ? t("additionalItemsOther") : t("additionalItemsOne")}:
                          </p>
                          <p className="text-base font-bold text-gray-12">
                            {formatPrice(getAdditionalProductsTotal(participantIndex))}
                          </p>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex flex-col gap-0.5 min-w-0">
                          {ticket.groupId && categories.find((c) => c.id === ticket.groupId)?.name ? (
                            <span className="text-xs font-normal text-gray-11">
                              {categories.find((c) => c.id === ticket.groupId)?.name}
                            </span>
                          ) : (
                            <span className="text-xs font-normal text-gray-11">{t("standaloneTicket")}</span>
                          )}
                          <span className="text-sm font-semibold text-gray-12">{ticket.name}</span>
                        </span>
                        {!hidePricing && <p className="text-base font-bold text-gray-12 shrink-0">{formatPrice(ticketPrice)}</p>}
                      </div>
                    </div>

                    <ProductsSection
                      title={t("kitProducts")}
                      requiredSection
                      products={getRequiredProductsForParticipant(participantIndex)}
                      participantIndex={participantIndex}
                      selectedVariations={selectedVariations}
                      onSelectionChange={handleSelectionChange}
                      getOptionState={getOptionState}
                      variant="mobile"
                    />

                    <div className={getAdditionalProductsForParticipant(participantIndex).length > 0 ? "py-4" : ""}>
                      <ProductsSection
                        title={t("additionalProductsOther")}
                        products={getAdditionalProductsForParticipant(participantIndex)}
                        participantIndex={participantIndex}
                        selectedVariations={selectedVariations}
                        onSelectionChange={handleSelectionChange}
                        getOptionState={getOptionState}
                        variant="mobile"
                      />
                    </div>

                    <Button
                      className="w-full mt-4"
                      onClick={() => handleSaveAndNext(participantIndex, false)}
                      disabled={!isParticipantComplete(participantIndex)}
                    >
                      {hasNextPendingParticipant(participantIndex) ? t("saveAndNext") : t("save")}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Botão de confirmação abaixo da lista — habilita só quando todos os
            participantes estão confirmados (mesma regra do CTA da barra). */}
        {canConfirmProducts && (
          <Button
            className="w-full mt-2"
            onClick={onNext}
            disabled={!canConfirmProducts}
            isLoading={isSubmitting}
          >
            {nextLabel ?? t("confirmProducts")}
          </Button>
        )}
      </div>

      {/* Mobile Footer Summary */}
      <MobileSummaryBar
        eventName={event.name}
        totalParticipants={totalParticipants}
        tickets={groupedTickets.map((t) => ({
          categoryName: t.categoryName,
          name: t.raceName,
          quantity: t.quantity,
          total: t.total,
        }))}
        subtotal={totalPrice + totalProductsPrice}
        discount={
          hasCouponLine
            ? autoCouponLines.length > 0
              ? { label: t("discounts"), amount: couponDiscountAmount + autoCouponDiscountAmount }
              : { label: formatCouponLineLabel(appliedCoupon!, tCheckout), amount: couponDiscountAmount }
            : hasVoucherLine
              ? { label: formatVoucherLineLabel(appliedVoucher!.code, tCheckout), amount: voucherDiscountAmount }
              : null
        }
        additionalProducts={totalProductsPrice > 0 ? { total: totalProductsPrice } : null}
        extraDetails={productsSummaryDetails}
        serviceFee={serviceFee}
        total={totalAmount}
        cta={{
          label: nextLabel ?? t("confirmProducts"),
          onClick: onNext,
          // Mesma regra do botão "Confirmar produtos" abaixo da lista.
          disabled: !canConfirmProducts,
        }}
      />

      {/* Desktop Layout */}
      <div className="hidden md:flex w-full items-start gap-11">
        <div className="flex-1 flex flex-col gap-6">
          <div className="w-full">
            <div className="flex items-center gap-2 text-2xl font-bold">
              <button
                className="cursor-pointer rotate-180 size-8 flex items-center justify-center rounded-full border border-gray-6"
                onClick={onBack}
              >
                <ArrowButton isOpen={false} />
              </button>
              <p className="text-2xl font-bold">{t("selectYourProducts")}</p>
            </div>
            <p className="text-sm text-gray-11 mt-4">
              {t("configureKitHint")}
            </p>
          </div>

          <div className="rounded-lg border border-gray-5 p-4">
            <div className="flex items-center gap-3 rounded-lg p-3 border border-gray-6 mb-6">
              <div className="w-12 h-12 rounded-full bg-gray-5 flex items-center justify-center shrink-0 overflow-hidden relative">
                {currentParticipant.name ? (
                  <span className="text-sm font-bold text-gray-12">
                    {currentParticipant.name.charAt(0).toUpperCase()}
                  </span>
                ) : (
                  <ImageWithInitialFallback
                    src={event.bannerUrl}
                    alt={event.name}
                    name={event.name}
                    fallbackId={event.id}
                    fill
                    sizes="48px"
                    className="size-full border-transparent border-0"
                    imgClassName="object-cover "
                    letterClassName="text-lg font-bold"
                  />
                )}
              </div>
              <div>
                <p className="text-sm font-medium text-gray-12">
                  {currentParticipant.name || t("participantN", { n: selectedParticipant + 1 })}
                </p>
                <p className="text-sm text-gray-11 flex items-center gap-2 truncate">
                  {currentParticipant.birthDate && formatDateShort(currentParticipant.birthDate)}
                  {currentParticipant.gender && (
                    <>
                      <span className="size-1 bg-gray-11 rounded-full" />
                      {genderLabel(currentParticipant.gender)}
                    </>
                  )}
                  {currentParticipant.cpf && (
                    <>
                      <span className="size-1 bg-gray-11 rounded-full" />
                      {maskCPF(currentParticipant.cpf)}
                    </>
                  )}
                </p>
              </div>
            </div>

            <ProductsSection
              title={t("kitProducts")}
              requiredSection
              products={getRequiredProductsForParticipant(selectedParticipant)}
              participantIndex={selectedParticipant}
              selectedVariations={selectedVariations}
              onSelectionChange={handleSelectionChange}
              getOptionState={getOptionState}
              variant="desktop"
            />

            <ProductsSection
              title={t("additionalProductsOther")}
              products={getAdditionalProductsForParticipant(selectedParticipant)}
              participantIndex={selectedParticipant}
              selectedVariations={selectedVariations}
              onSelectionChange={handleSelectionChange}
              getOptionState={getOptionState}
              variant="desktop"
            />

          </div>
        </div>

        <div className="w-1/3 shrink-0">
          <div className="rounded-xl overflow-hidden bg-gray-2 shadow-[0px_2px_6px_0px_rgba(17,17,17,0.15)]">
            <div className="aspect-1660/930 w-full relative shrink-0">
              <ImageWithInitialFallback
                src={event.bannerUrl}
                alt={event.name}
                name={event.name}
                fallbackId={event.id}
                fill
                sizes="100%"
                className="size-full border-transparent border-0 object-cover"
                letterClassName="text-5xl"
              />
            </div>

            <div className="flex flex-col justify-center px-4 py-4 border-r border-gray-6 flex-1 min-w-0">
              <div className="flex flex-col gap-2">
                <p className="text-base text-gray-11">{t("yourOrder")}</p>
                <h1 className="text-xl font-bold text-gray-12 leading-tight">{event.name}</h1>
              </div>
            </div>

            <div className="p-4 pt-2">
              <h1 className="text-lg font-bold mb-4">{t("participants")}</h1>
              <div className="flex flex-col gap-4">
                {participantsWithTickets.map(({ ticket, participantIndex }, index) => {
                  const participant = participants[participantIndex];
                  const isSelected = selectedParticipant === participantIndex;
                  const ticketPrice = getTicketPrice(ticket);

                  return (
                    <div
                      key={participantIndex}
                      className={`rounded-lg p-3 border border-gray-6 cursor-pointer transition-colors ${isSelected ? "bg-gray-3" : "hover:bg-gray-3"}`}
                      onClick={() => setSelectedParticipant(participantIndex)}
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2 flex-1">
                          <div className="w-12 h-12 rounded-full bg-gray-5 flex items-center justify-center shrink-0 overflow-hidden relative">
                            {participant?.name ? (
                              <span className="text-sm font-bold text-gray-12">
                                {participant.name.charAt(0).toUpperCase()}
                              </span>
                            ) : null}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-12 truncate">
                              {participant?.name || t("participantN", { n: index + 1 })}
                            </p>
                            <p className="text-sm text-gray-11 flex items-center gap-2">
                              {participant?.birthDate && formatDateShort(participant.birthDate)}
                              {participant?.gender && (
                                <>
                                  <span className="size-1 bg-gray-11 rounded-full" />
                                  {genderLabel(participant.gender)}
                                </>
                              )}
                              {participant?.cpf && (
                                <>
                                  <span className="size-1 bg-gray-11 rounded-full" />
                                  {maskCPF(participant.cpf)}
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 border-y border-gray-6 py-4 mb-3">
                        <p className="text-sm font-medium text-gray-12 flex items-center justify-between">
                          <span className="flex flex-col gap-0.5">
                            {ticket.groupId && categories.find((c) => c.id === ticket.groupId)?.name ? (
                              <span className="text-xs font-normal text-gray-11">
                                {categories.find((c) => c.id === ticket.groupId)?.name}
                              </span>
                            ) : (
                              <span className="text-xs font-normal text-gray-11">{t("standaloneTicket")}</span>
                            )}
                            {ticket.name}
                          </span>
                          {!hidePricing && (
                            <span className="text-gray-12 font-bold shrink-0">
                              {formatPrice(ticketPrice)}
                            </span>
                          )}
                        </p>
                        {getAdditionalProductsCount(participantIndex) > 0 && (
                          <p className="text-sm font-medium text-gray-12 flex items-center justify-between">
                            {getAdditionalProductsCount(participantIndex)}x {getAdditionalProductsCount(participantIndex) > 1 ? t("additionalItemsOther") : t("additionalItemsOne")}:
                            {!hidePricing && (
                              <span className="text-gray-12 font-bold">
                                {formatPrice(getAdditionalProductsTotal(participantIndex))}
                              </span>
                            )}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between">
                        <p
                          className={`text-sm font-medium rounded-full px-3 py-1 ${isParticipantComplete(participantIndex) ? "bg-primary-3 text-primary-12" : "bg-yellow-3 text-yellow-12"}`}
                        >
                          {isParticipantComplete(participantIndex) ? t("completed") : t("pending")}
                        </p>
                        <Button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedParticipant(participantIndex);
                          }}
                          variant="ghost"
                          size="sm"
                          className="border border-gray-6"
                        >
                          {isParticipantComplete(participantIndex) ? t("edit") : t("selectAction")}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {!hidePricing && (
              <div className="flex flex-col gap-2 mt-6">
                <p className="text-sm font-medium text-gray-12 flex items-center justify-between">
                  {t("subtotal")}
                  <span className="text-gray-12">{formatPrice(totalPrice + totalProductsPrice)}</span>
                </p>
              </div>
              )}
              {!hidePricing && autoCouponLines.map((line) => (
                <div key={line.id} className="flex flex-col gap-2 mt-2">
                  <p className="text-sm font-medium text-gray-12 flex items-center justify-between">
                    {line.label}:
                    <span className="text-gray-12">-{formatPrice(line.amount)}</span>
                  </p>
                </div>
              ))}
              {!hidePricing && hasCouponLine && (
                <div className="flex flex-col gap-2 mt-2">
                  <p className="text-sm font-medium text-gray-12 flex items-center justify-between">
                    {formatCouponLineLabel(appliedCoupon!, tCheckout)}:
                    <span className="text-gray-12">-{formatPrice(couponDiscountAmount)}</span>
                  </p>
                </div>
              )}
              {!hidePricing && hasVoucherLine && (
                <div className="flex flex-col gap-2 mt-2">
                  <p className="text-sm font-medium text-gray-12 flex items-center justify-between">
                    {formatVoucherLineLabel(appliedVoucher!.code, tCheckout)}:
                    <span className="text-gray-12">-{formatPrice(voucherDiscountAmount)}</span>
                  </p>
                </div>
              )}
              {!hidePricing && serviceFee > 0 && (
                <div className={`flex flex-col gap-2 mt-2`}>
                  <p className="text-sm font-medium text-gray-12 flex items-center justify-between">
                    {t("serviceFee")}
                    <span className="text-gray-12">{formatPrice(serviceFee)}</span>
                  </p>
                </div>
              )}

              {!hidePricing && (
              <div className="flex items-center justify-between text-xl font-bold text-gray-12 mt-4 border-t border-gray-6 pt-4">
                <p>{t("total")}</p>
                <p>{formatPrice(totalAmount)}</p>
              </div>
              )}

              <Button
                onClick={() => handleSaveAndNext(selectedParticipant)}
                className="w-full mt-8 font-bold"
                isLoading={isSubmitting}
                disabled={isSubmitting || totalParticipants === 0 || !isParticipantComplete(selectedParticipant)}
              >
                {/* No último participante pendente (demais já concluídos), este
                    botão salva E avança (handleSaveAndNext com advanceOnComplete):
                    é o terminal do fluxo. Público mantém "Salvar e próximo"; a
                    cortesia sobrescreve via `nextLabel` ("Concluir inscrição"). */}
                {hasNextPendingParticipant(selectedParticipant)
                  ? t("saveAndNext")
                  : nextLabel ?? t("saveAndNext")}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
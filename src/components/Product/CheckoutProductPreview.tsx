"use client";

import { useState } from "react";
import { ProductsSection } from "@/components/Checkout/SubscriptionStep";
import {
  type Product,
  getVariationKey,
  isVariationSoldOut,
  previewVariationListPriceLabelForProduct,
} from "@/components/Checkout/SubscriptionStep.utils";
import { SEM_INTERESSE_NAME, type KitVariationGroup } from "@/components/Kit/kitVariationGroups";
import { useT } from "@/i18n/client";
import { parsePriceReais } from "@/lib/productValidation";
import {
  autoSelectableOptions,
  getVariationGroups,
  groupSelection,
  setGroupSelection,
} from "@/lib/productVariationGroups";

const PREVIEW_ID = "preview";

export interface ProductPreviewForm {
  name: string;
  images: string[];
  primaryImageIndex: number;
  isIncludedInTicket: boolean;
  isRequired: boolean;
  /** Preço do formulário ("205,75"). */
  basePrice: string;
  groups: KitVariationGroup[];
}

/** Formulário do organizador → produto como o checkout o recebe depois de salvo. */
function toCheckoutProduct(form: ProductPreviewForm): Product {
  const isRequired = form.isIncludedInTicket && form.isRequired;
  const variationGroups = form.groups.map((group) => ({
    id: group.key,
    name: group.name,
    variations: group.options.map((option) => {
      // Limite ligado e ainda sem quantidade: não mostrar "Esgotado" enquanto o organizador digita.
      const limited = option.stockLimited && option.available.trim() !== "";
      return {
        id: option.key,
        name: option.name,
        price: (option.price ?? 0) / 100,
        stock: limited ? 1 : 0,
        availableStock: limited ? parseInt(option.available, 10) || 0 : undefined,
        groupId: group.key,
      };
    }),
  }));
  return {
    id: PREVIEW_ID,
    name: form.name,
    image: form.images[form.primaryImageIndex] ?? form.images[0] ?? null,
    images: form.images,
    basePrice: parsePriceReais(form.basePrice),
    isRequired,
    isIncludedInTicket: form.isIncludedInTicket,
    variationGroups,
    variations: [
      ...variationGroups.flatMap((group) => group.variations),
      // O back cria o "Sem interesse" ao salvar todo produto opcional.
      ...(isRequired ? [] : [{ id: `${PREVIEW_ID}-opt-out`, name: SEM_INTERESSE_NAME, price: 0, stock: 0 }]),
    ],
  };
}

/** Prévia com o MESMO card da etapa Produtos do checkout: mudou lá, muda aqui. As escolhas são só locais. */
export function CheckoutProductPreview({ form }: { form: ProductPreviewForm }) {
  const t = useT("checkoutInfo");
  const [picked, setPicked] = useState<string[]>([]);
  const product = toCheckoutProduct(form);

  const groups = getVariationGroups(product);
  let selection = picked;
  for (const { groupId, option } of autoSelectableOptions(product)) {
    const group = groups.find((g) => g.id === groupId);
    if (!group || groupSelection(group, selection) || isVariationSoldOut(product, option.variation)) continue;
    selection = setGroupSelection(product, selection, groupId, option.id);
  }

  const section = (variant: "mobile" | "desktop") => (
    <ProductsSection
      title={t(product.isRequired ? "kitProducts" : "additionalProductsOther")}
      requiredSection={product.isRequired}
      products={[product]}
      participantIndex={0}
      selectedVariations={{ [getVariationKey(0, product.id)]: selection }}
      onSelectionChange={(_participant, _productId, ids) => setPicked(ids)}
      getOptionState={(p, option) => {
        const soldOut = isVariationSoldOut(p, option.variation);
        return {
          disabled: soldOut,
          suffix: soldOut
            ? undefined
            : previewVariationListPriceLabelForProduct(p, option.variation.price, option.variation.name),
        };
      }}
      variant={variant}
      menuInPortal
    />
  );

  return (
    <>
      <div className="md:hidden">{section("mobile")}</div>
      {/* 754px = largura da coluna de produtos no checkout desktop. */}
      <div className="hidden w-full max-w-[754px] md:block">{section("desktop")}</div>
    </>
  );
}

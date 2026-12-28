"use client";

import { Radio } from "@/components/Radio";
import { CalendarIcon } from "../Icons/CalendarIcon";
import type { KitVariationGroup } from "../Kit/kitVariationGroups";
import { CheckoutProductPreview } from "./CheckoutProductPreview";

/**
 * Coluna direita do `CreateProductModal`: configuração de edição da variação pelo
 * comprador (radios + prazo) e a prévia do produto (o card real do checkout). Apresentacional — todo o estado vem por props.
 * Extraído no Bloco 3 (Fase 5).
 */
export function ProductPreview({
  isIncludedInTicket,
  isRequired,
  groups,
  buyerCanEditVariation,
  setBuyerCanEditVariation,
  variationChangeDeadlineDays,
  setVariationChangeDeadlineDays,
  variationDeadlineDateLabel,
  productImages,
  primaryImageIndex,
  productName,
  basePrice,
}: {
  isIncludedInTicket: boolean;
  isRequired: boolean;
  /** Vazio = sem variação: nada a escolher nem a alterar depois da compra. */
  groups: KitVariationGroup[];
  buyerCanEditVariation: boolean;
  setBuyerCanEditVariation: (v: boolean) => void;
  variationChangeDeadlineDays: string;
  setVariationChangeDeadlineDays: (v: string) => void;
  variationDeadlineDateLabel: string | null;
  productImages: string[];
  primaryImageIndex: number;
  productName: string;
  basePrice: string;
}) {
  const hasVariations = groups.length > 0;
  return (
    <div className="flex w-full shrink-0 flex-col gap-4 md:sticky md:top-5">
      <div className="flex w-full flex-col gap-3 md:gap-5">
        {isIncludedInTicket && hasVariations && (
          <div className="flex flex-col gap-3">
            <p className="text-gray-12 text-base font-normal font-family-dm-sans leading-[1.3]">
              Deseja liberar a edição da variação pelo comprador após a compra?
            </p>
            <div className="flex flex-wrap items-center gap-x-[10px] gap-y-2">
              <div className="flex items-center gap-2">
                <Radio
                  name="buyerVariationEdit"
                  checked={buyerCanEditVariation}
                  onChange={() => setBuyerCanEditVariation(true)}
                />
                <button
                  type="button"
                  className="cursor-pointer select-none border-none bg-transparent p-0 text-left text-base font-normal font-family-dm-sans leading-[1.3] text-gray-12 hover:text-gray-12 md:text-sm"
                  onClick={() => setBuyerCanEditVariation(true)}
                >
                  Sim
                </button>
              </div>
              <div className="flex items-center gap-2">
                <Radio
                  name="buyerVariationEdit"
                  checked={!buyerCanEditVariation}
                  onChange={() => setBuyerCanEditVariation(false)}
                />
                <button
                  type="button"
                  className="cursor-pointer select-none border-none bg-transparent p-0 text-left text-base font-normal font-family-dm-sans leading-[1.3] text-gray-12 hover:text-gray-12 md:text-sm"
                  onClick={() => setBuyerCanEditVariation(false)}
                >
                  Não
                </button>
              </div>
            </div>
          </div>
        )}
        {isIncludedInTicket && hasVariations && buyerCanEditVariation && (
          <div className="flex flex-col gap-4">
            <p className="text-gray-12 text-base font-normal font-family-dm-sans leading-[1.3]">
              Até quantos dias antes do evento o participante pode alterar a
              variação?
            </p>
            {/* Campo composto (número + sufixo acoplado) — Figma 4906:166308 */}
            <div className="flex h-12 w-fit items-stretch overflow-hidden rounded-lg border border-gray-6 focus-within:border-primary-8">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={variationChangeDeadlineDays}
                onChange={(e) =>
                  setVariationChangeDeadlineDays(
                    e.target.value.replace(/\D/g, "").slice(0, 4),
                  )
                }
                className="w-18 shrink-0 bg-transparent px-2 text-center font-manrope text-xl font-bold leading-[1.1] text-gray-11 placeholder:text-gray-11 outline-none"
                placeholder="30"
                aria-label="Dias antes do evento para alterar variação"
              />
              <div className="flex items-center border-l border-gray-6 bg-gray-3 px-3">
                <span className="text-base font-normal font-family-dm-sans leading-[1.3] text-gray-11">
                  Dias antes do evento
                </span>
              </div>
            </div>
            {/* Data-limite calculada (evento − N dias) — Figma 4895:156352 */}
            {variationDeadlineDateLabel && (
              <div className="flex flex-col gap-2.5 rounded-lg bg-primary-3 px-4 py-3">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="size-5 shrink-0 text-primary-12" />
                  <p className="text-base font-medium font-family-dm-sans leading-[1.3] text-primary-12">
                    Participantes podem alterar até dia {variationDeadlineDateLabel}
                  </p>
                </div>
                <p className="text-base font-normal font-family-dm-sans leading-[1.3] text-primary-12">
                  Após esta data, o participante não poderá mais editar a variação
                  do produto.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <h3 className="text-lg font-bold font-manrope leading-[1.1] text-gray-12 md:text-xl">
        Prévia
      </h3>
      <CheckoutProductPreview
        form={{
          name: productName.trim() || "Nome do produto",
          images: productImages,
          primaryImageIndex,
          isIncludedInTicket,
          isRequired,
          basePrice,
          groups,
        }}
      />
    </div>
  );
}

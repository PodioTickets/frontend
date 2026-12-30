"use client";

import { Plus, X } from "lucide-react";
import { Button } from "@/components/Button";
import { ImageWithInitialFallback } from "@/components/ImageWithInitialFallback";
import { StarIcon } from "@/components/Icons/StarIcon";

export const KIT_MAX_IMAGES = 7;

/**
 * Fotos do produto/kit (Figma 8622:185817): a principal primeiro, separada das outras por uma
 * linha; clique em outra foto = ela vira a principal; × remove; "+" adiciona; "Alterar imagem"
 * troca a principal. O card inteiro aceita arrastar e soltar.
 */
export function KitImageGallery({
  images,
  primaryIndex,
  productName,
  onAdd,
  onRemove,
  onMakePrimary,
  onReplacePrimary,
  onDrop,
  onDragOver,
}: {
  images: string[];
  primaryIndex: number;
  productName: string;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onMakePrimary: (index: number) => void;
  onReplacePrimary: () => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
}) {
  const canAdd = images.length < KIT_MAX_IMAGES;
  const primary = images[primaryIndex] ? primaryIndex : 0;
  const hasMany = images.length > 1;

  const thumb = (idx: number) => {
    const isPrimary = idx === primary;
    return (
      <div key={`${idx}-${images[idx].slice(-24)}`} className="relative size-[86px] shrink-0">
        <button
          type="button"
          onClick={() => onMakePrimary(idx)}
          className="relative size-full cursor-pointer overflow-hidden rounded-lg"
          aria-label={isPrimary ? "Imagem principal" : "Definir como principal"}
        >
          <ImageWithInitialFallback
            src={images[idx]}
            alt={`Foto ${idx + 1}`}
            name={productName || "Produto"}
            fill
            sizes="86px"
            className="size-full border-0 border-transparent object-cover"
            letterClassName="text-2xl font-semibold"
          />
        </button>
        {isPrimary && hasMany && (
          <span className="pointer-events-none absolute bottom-0 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded bg-primary-3 px-1 py-0.5 font-family-dm-sans text-[10px] leading-none whitespace-nowrap text-primary-11">
            <StarIcon className="size-2.5 shrink-0" />
            Imagem principal
          </span>
        )}
        <button
          type="button"
          onClick={() => onRemove(idx)}
          className="absolute -top-3 -right-3 flex size-6 cursor-pointer items-center justify-center rounded border border-gray-6 bg-gray-2 text-gray-11 hover:border-red-8 hover:text-red-11"
          aria-label="Remover foto"
          title="Remover foto"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  };

  return (
    <div
      onDrop={onDrop}
      onDragOver={onDragOver}
      className="flex w-full flex-col gap-6 rounded-xl border-2 border-dashed border-gray-6 p-6 max-md:p-4 md:w-fit"
    >
      <div className="flex flex-wrap gap-6 max-md:gap-5">
        {images.length > 0 && thumb(primary)}
        {hasMany && <div className="w-px self-stretch bg-gray-6" aria-hidden />}
        {images.map((_, idx) => (idx === primary ? null : thumb(idx)))}
        {canAdd && (
          <button
            type="button"
            aria-label="Adicionar foto"
            onClick={onAdd}
            className="flex size-[86px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-gray-6 text-gray-12 transition-colors hover:border-primary-8"
          >
            <Plus className="size-8" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={onAdd}
          disabled={!canAdd}
          className="cursor-pointer text-left font-family-dm-sans text-base leading-[1.3] font-bold text-primary-11 disabled:cursor-default"
        >
          <span className="md:hidden">Toque para adicionar fotos</span>
          <span className="hidden md:inline">Arraste uma imagem para este campo ou clique aqui</span>
        </button>
        <p className="font-family-dm-sans text-base leading-[1.3] text-gray-11">
          Envie até {KIT_MAX_IMAGES} fotos · Dimensão recomendada 1:1
        </p>
      </div>
      {images.length > 0 && (
        <Button
          type="button"
          variant="outline"
          onClick={onReplacePrimary}
          className="h-11 self-start border-gray-6 px-6 text-base font-bold text-gray-12"
        >
          Alterar imagem
        </Button>
      )}
    </div>
  );
}

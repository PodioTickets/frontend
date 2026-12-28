"use client";

import type { CSSProperties } from "react";
import { Button } from "@/components/Button";
import { CheckoutProductPreview, type ProductPreviewForm } from "@/components/Product/CheckoutProductPreview";
import { KitOverlayDialog } from "./KitOverlayDialog";

/** "Prévia do kit": o card real da etapa Produtos do checkout, com os dados do formulário. */
export function KitPreviewModal({
  open,
  onClose,
  form,
  kitModalHeight,
}: {
  open: boolean;
  onClose: () => void;
  form: ProductPreviewForm;
  /** Altura (px) do modal de kit que fica atrás, medida ao abrir a prévia. */
  kitModalHeight: number;
}) {
  return (
    <KitOverlayDialog
      open={open}
      idBase="kit-preview"
      title="Prévia do kit"
      onClose={onClose}
      onBack={onClose}
      // Um pouco mais estreito que o modal de kit (1000px), que fica visível atrás.
      widthClassName="max-w-[920px] md:w-[calc(100%-48px)]"
      // Desktop: 80px mais baixo que o modal de kit (40px em cima e embaixo, igual às laterais).
      heightClassName="max-md:min-h-[min(640px,80vh)] md:h-[calc(var(--kit-modal-h)-80px)] md:max-h-[calc(90vh-80px)]"
      style={{ "--kit-modal-h": `${kitModalHeight}px` } as CSSProperties}
      footer={
        <Button type="button" variant="outline" onClick={onClose} className="border-gray-6 px-8 text-gray-12">
          Voltar para a edição
        </Button>
      }
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex flex-col gap-2">
          <h3 className="font-manrope text-base font-bold leading-[1.1] text-gray-12">Como o participante vê</h3>
          <p className="font-family-dm-sans text-sm leading-[1.3] text-gray-11">
            Na inscrição, cada variação aparece como uma pergunta junto da foto do item.
          </p>
        </div>
        <CheckoutProductPreview form={{ ...form, name: form.name.trim() || "Nome do kit" }} />
      </div>
    </KitOverlayDialog>
  );
}

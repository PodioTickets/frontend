"use client";

import type { CSSProperties } from "react";
import { Button } from "@/components/Button";
import { CheckoutProductPreview, type ProductPreviewForm } from "@/components/Product/CheckoutProductPreview";
import { KitOverlayDialog } from "./KitOverlayDialog";

/** "Prévia do kit" / "Prévia do produto": o card real da etapa Produtos do checkout, com os dados do formulário. */
export function KitPreviewModal({
  open,
  onClose,
  form,
  kitModalHeight,
  kind = "kit",
}: {
  open: boolean;
  onClose: () => void;
  form: ProductPreviewForm;
  /** Só muda os textos. */
  kind?: "kit" | "product";
  /** Altura (px) do modal de kit/produto que fica atrás, medida ao abrir a prévia. */
  kitModalHeight: number;
}) {
  const noun = kind === "product" ? "produto" : "kit";
  return (
    <KitOverlayDialog
      open={open}
      idBase={`${kind}-preview`}
      title={`Prévia do ${noun}`}
      onClose={onClose}
      onBack={onClose}
      // Um pouco mais estreito que o modal de kit (1000px), que fica visível atrás.
      widthClassName="max-w-[920px] md:w-[calc(100%-48px)]"
      // Altura acompanha o conteúdo; no desktop o teto é 80px abaixo do modal de kit (40px em cima e embaixo, igual às laterais).
      heightClassName="md:max-h-[min(calc(var(--kit-modal-h)-80px),calc(90vh-80px))]"
      style={{ "--kit-modal-h": `${kitModalHeight}px` } as CSSProperties}
      footer={
        <Button type="button" variant="outline" onClick={onClose} className="border-gray-6 px-8 text-gray-12">
          Voltar para a edição
        </Button>
      }
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex flex-col gap-2">
          <h3 className="font-manrope text-base font-bold leading-[1.1] text-gray-12">Visão do participante</h3>
          <p className="font-family-dm-sans text-sm leading-[1.3] text-gray-11">
            Durante a inscrição, cada variação é exibida como uma pergunta, acompanhada da foto do item.
          </p>
        </div>
        <CheckoutProductPreview form={{ ...form, name: form.name.trim() || `Nome do ${noun}` }} />
      </div>
    </KitOverlayDialog>
  );
}

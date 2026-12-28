"use client";

import { useDeleteCouponModal } from "@/stores/modalStore";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/Button";
import toast from "react-hot-toast";

/** Confirmação de ação destrutiva no cupom (deletar / desabilitar). */
export function CouponConfirmDialog({
  isOpen,
  title,
  description,
  cancelLabel,
  confirmLabel,
  isSubmitting,
  onCancel,
  onConfirm,
}: {
  isOpen: boolean;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-99999 flex items-center justify-center bg-black/90"
          onClick={onCancel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="bg-gray-1 rounded-xl shadow-2xl w-full max-w-[442px] mx-4 relative overflow-hidden"
          >
            <div className="flex flex-col items-center justify-center px-5 pt-6 pb-5 gap-11">
              {/* Conteúdo */}
              <div className="flex flex-col gap-4 items-center justify-center w-full">
                <p className="font-semibold text-[20px] leading-[1.3] text-gray-12 font-family-dm-sans text-center">
                  {title}
                </p>
                <p className="font-normal text-base leading-[1.3] text-gray-11 font-family-dm-sans text-center">
                  {description}
                </p>
              </div>

              {/* Botões */}
              <div className="flex gap-2 items-start w-full">
                <Button
                  variant="outline"
                  onClick={onCancel}
                  className="flex-1 h-12 border-[1.5px] border-gray-6 text-gray-12 font-bold text-base font-manrope hover:bg-gray-2"
                >
                  {cancelLabel}
                </Button>
                <button
                  onClick={onConfirm}
                  disabled={isSubmitting}
                  className="flex-1 h-12 bg-red-11 cursor-pointer disabled:pointer-events-none disabled:opacity-50 text-red-2 font-bold text-base font-manrope hover:bg-red-12 rounded-lg transition-colors duration-200 flex items-center justify-center"
                >
                  {confirmLabel}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function DeleteCouponModal() {
  const { isOpen, closeDeleteCouponModal, data } = useDeleteCouponModal();

  const handleConfirm = async () => {
    if (data?.onConfirm) {
      try {
        await data.onConfirm();
        closeDeleteCouponModal();
      } catch (error: any) {
        console.error("Error deleting coupon:", error);
        toast.error(error.response?.data?.message || "Erro ao deletar cupom");
      }
    } else {
      closeDeleteCouponModal();
    }
  };

  return (
    <CouponConfirmDialog
      isOpen={isOpen}
      title="Deletar cupom permanentemente?"
      description="Esta ação remove o cupom do evento. Você só pode deletar se ele ainda não tiver sido utilizado. Depois de deletar, não será possível recuperar"
      cancelLabel="Fechar"
      confirmLabel="Deletar cupom"
      onCancel={closeDeleteCouponModal}
      onConfirm={handleConfirm}
    />
  );
}

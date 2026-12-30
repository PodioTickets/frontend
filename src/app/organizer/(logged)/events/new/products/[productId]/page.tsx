"use client";

import { useParams } from "next/navigation";
import { useCreateEvent } from "@/contexts/CreateEventContext";
import { ProductForm } from "@/components/Product/ProductForm";

export default function NewEventEditProductPage() {
  const eventId = useCreateEvent().formData.createdEventId;
  const productId = useParams().productId as string;

  if (!eventId) {
    return (
      <p className="py-20 text-center font-family-dm-sans text-base text-gray-11">
        Evento não encontrado. Por favor, crie um evento primeiro.
      </p>
    );
  }

  return (
    <ProductForm eventId={eventId} productId={productId} backUrl="/organizer/events/new/products" className="px-4 md:px-5 md:pt-10" />
  );
}

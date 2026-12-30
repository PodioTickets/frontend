"use client";

import { useSearchParams } from "next/navigation";
import { useCreateEvent } from "@/contexts/CreateEventContext";
import { ProductForm } from "@/components/Product/ProductForm";

export default function NewEventCreateProductPage() {
  const eventId = useCreateEvent().formData.createdEventId;
  const kind = useSearchParams().get("kind") === "kit" ? "kit" : "product";

  if (!eventId) {
    return (
      <p className="py-20 text-center font-family-dm-sans text-base text-gray-11">
        Evento não encontrado. Por favor, crie um evento primeiro.
      </p>
    );
  }

  return (
    <ProductForm key={kind} eventId={eventId} kind={kind} backUrl="/organizer/events/new/products" className="px-4 md:px-5 md:pt-10" />
  );
}

"use client";

import { useCreateEvent } from "@/contexts/CreateEventContext";
import { ProductsStep } from "@/components/Product/ProductsStep";

export default function NewEventProductsPage() {
  const eventId = useCreateEvent().formData.createdEventId;

  if (!eventId) {
    return (
      <p className="py-20 text-center font-family-dm-sans text-base text-gray-11">
        Evento não encontrado. Por favor, crie um evento primeiro.
      </p>
    );
  }

  return <ProductsStep eventId={eventId} basePath="/organizer/events/new" creation className="px-4 md:px-5 md:pt-10" />;
}

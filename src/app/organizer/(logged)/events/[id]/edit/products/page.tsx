"use client";

import { useParams } from "next/navigation";
import { ProductsStep } from "@/components/Product/ProductsStep";

export default function EditProductsPage() {
  const id = useParams().id as string;
  return <ProductsStep eventId={id} basePath={`/organizer/events/${id}/edit`} />;
}

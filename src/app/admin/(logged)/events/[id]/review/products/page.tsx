"use client";

import { useParams } from "next/navigation";
import { ProductsStep } from "@/components/Product/ProductsStep";

export default function ReviewProductsPage() {
  const id = useParams().id as string;
  return <ProductsStep eventId={id} basePath={`/admin/events/${id}/review`} />;
}

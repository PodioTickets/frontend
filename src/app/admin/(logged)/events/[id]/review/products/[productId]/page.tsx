"use client";

import { useParams } from "next/navigation";
import { ProductForm } from "@/components/Product/ProductForm";

export default function ReviewProductPage() {
  const { id, productId } = useParams() as { id: string; productId: string };
  return <ProductForm eventId={id} productId={productId} backUrl={`/admin/events/${id}/review/products`} />;
}

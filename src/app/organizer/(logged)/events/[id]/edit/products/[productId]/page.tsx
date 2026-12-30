"use client";

import { useParams } from "next/navigation";
import { ProductForm } from "@/components/Product/ProductForm";

export default function EditProductPage() {
  const { id, productId } = useParams() as { id: string; productId: string };
  return <ProductForm eventId={id} productId={productId} backUrl={`/organizer/events/${id}/edit/products`} />;
}

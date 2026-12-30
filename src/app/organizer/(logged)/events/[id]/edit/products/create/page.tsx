"use client";

import { useParams, useSearchParams } from "next/navigation";
import { ProductForm } from "@/components/Product/ProductForm";

export default function EditCreateProductPage() {
  const id = useParams().id as string;
  const kind = useSearchParams().get("kind") === "kit" ? "kit" : "product";
  return <ProductForm key={kind} eventId={id} kind={kind} backUrl={`/organizer/events/${id}/edit/products`} />;
}

"use client";

import { useParams } from "next/navigation";
import { ProductsStep } from "@/components/Product/ProductsStep";

export default function AdminEditProductsPage() {
  const id = useParams().id as string;
  return <ProductsStep eventId={id} basePath={`/admin/events/${id}/edit`} />;
}

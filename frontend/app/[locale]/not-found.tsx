"use client";

import { useParams } from "next/navigation";
import NotFoundPage from "@/components/errors/NotFoundPage";

export default function LocaleNotFound() {
  const params = useParams();
  const locale = (params?.locale as string) || "en";

  return <NotFoundPage locale={locale} />;
}

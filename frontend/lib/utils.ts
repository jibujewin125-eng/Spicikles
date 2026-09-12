export { cn } from "@/components/ui/utils";

export function safeDateFormat(
  iso: string | null | undefined,
  locale?: string,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(locale || "en-IN", options);
}

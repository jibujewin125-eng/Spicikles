import { ClientProviders } from "@/components/layout/ClientProviders";
import { AppShell } from "@/components/layout/AppShell";

export default function LocaleLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClientProviders>
      <AppShell>
        {children}
      </AppShell>
    </ClientProviders>
  );
}

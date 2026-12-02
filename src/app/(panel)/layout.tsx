import { Suspense } from "react";
import DeviceProvider from "@/components/DeviceProvider";
import AppHeader from "@/components/AppHeader";

// Üç bölümün (Okumalar · Cihaz Sağlığı · Kurulum) ortak kabuğu. Seçili cihaz
// URL'de (?cihaz=) olduğu için sağlayıcı useSearchParams kullanır; Next 16'da bu,
// statik ön-render sırasında bir Suspense sınırı gerektirir.
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <DeviceProvider>
        <AppHeader />
        <main className="mx-auto box-border flex max-w-[1320px] flex-col gap-6 px-4 pb-12 pt-7 sm:px-8">
          {children}
        </main>
      </DeviceProvider>
    </Suspense>
  );
}

function ShellFallback() {
  return (
    <header className="h-[124px] border-b border-border bg-surface" aria-busy="true" />
  );
}

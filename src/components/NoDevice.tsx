"use client";

import { useDevices } from "./DeviceProvider";
import { ErrorBanner, PageTitle } from "./ui";

// Cihaz seçili değilken (liste boş ya da yükleniyor) sayfa gövdesi.
export default function NoDevice({ loaded, title }: { loaded: boolean; title: string }) {
  const { error } = useDevices();
  return (
    <>
      <PageTitle title={title} />
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <div className="rounded-[14px] border border-dashed border-border bg-surface px-6 py-12 text-center text-muted">
        {loaded
          ? "Henüz kayıtlı cihaz yok. Sağ üstteki “Cihaz ekle” ile bir cihaz ekleyin ya da cihazın ilk okumayı göndermesini bekleyin."
          : "Yükleniyor…"}
      </div>
    </>
  );
}

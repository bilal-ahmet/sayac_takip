"use client";

import { useState } from "react";
import { useDevices } from "./DeviceProvider";
import { RenameDeviceForm } from "./DeviceAdmin";
import { ConfirmDialog, InlineError, Panel } from "./ui";
import { fmtNum } from "@/lib/utils";

type Pending = "reset" | "delete" | null;

// "Cihaz yönetimi" tehlike kartı: yeniden adlandırma + geri alınamaz işlemler
// (okumaları sıfırla, cihazı sil). Eskiden okuma panelinin başlığındaydı.
export default function DeviceManagement() {
  const { selected, selectedDevice, reloadDevices } = useDevices();
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!selected) return null;
  const count = selectedDevice?.reading_count ?? 0;

  async function run() {
    if (!selected || !pending) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const url =
        pending === "reset"
          ? `/api/readings?device_id=${encodeURIComponent(selected)}`
          : `/api/devices?device_id=${encodeURIComponent(selected)}`;
      const res = await fetch(url, { method: "DELETE" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? (pending === "reset" ? "Silinemedi" : "Cihaz silinemedi"));
      if (pending === "reset") setInfo(`${fmtNum(json.deleted ?? count)} okuma silindi.`);
      // Silinen cihaz listeden çıkınca sağlayıcı ilk cihaza düşer.
      await reloadDevices();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bilinmeyen hata");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return (
    <Panel aria-labelledby="tehlike" className="border-red-line">
      <h2 id="tehlike" className="m-0 text-[17px] font-semibold text-red">Cihaz yönetimi</h2>
      <p className="mb-3.5 mt-1 text-sm text-muted">
        <span className="font-mono">{selected}</span> için. Silme işlemleri geri alınamaz; onay penceresi açılır.
      </p>
      <div className="flex flex-col gap-3">
        <RenameDeviceForm key={selected} />
        <button
          type="button"
          onClick={() => setPending("reset")}
          disabled={count === 0 || busy}
          className="flex min-h-11 cursor-pointer flex-col items-start justify-center rounded-[10px] border border-border bg-surface px-3.5 py-2 text-left font-semibold text-red transition hover:bg-red-soft disabled:cursor-not-allowed disabled:opacity-50"
        >
          Verileri sıfırla
          <span className="text-[13px] font-normal text-muted">
            {count === 0 ? "Silinecek okuma yok" : `${fmtNum(count)} okumanın tümü silinir, cihaz kalır`}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setPending("delete")}
          disabled={busy}
          className="flex min-h-11 cursor-pointer flex-col items-start justify-center rounded-[10px] border border-border bg-surface px-3.5 py-2 text-left font-semibold text-red transition hover:bg-red-soft disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cihazı sil
          <span className="text-[13px] font-normal text-muted">Cihaz ve tüm kayıtları kaldırılır</span>
        </button>
        {error && <InlineError>{error}</InlineError>}
        {info && <p className="m-0 text-sm font-medium text-green">{info}</p>}
      </div>

      <ConfirmDialog
        open={pending !== null}
        title={pending === "delete" ? "Cihaz silinsin mi?" : "Tüm okumalar silinsin mi?"}
        message={
          pending === "delete"
            ? `${selected} ve ona ait ${fmtNum(count)} okuma kalıcı olarak silinecek.`
            : `${selected} cihazının ${fmtNum(count)} okuması kalıcı olarak silinecek. Cihaz kaydı kalır.`
        }
        confirmLabel={pending === "delete" ? "Evet, cihazı sil" : "Evet, okumaları sil"}
        busyLabel="Siliniyor…"
        busy={busy}
        onConfirm={run}
        onCancel={() => setPending(null)}
      />
    </Panel>
  );
}

"use client";

import { useState } from "react";
import { useDevices } from "./DeviceProvider";
import { Button, Dialog, Field, InlineError, inputClass } from "./ui";
import { IconPlus } from "./ui/icons";

// Başlıktaki "Cihaz ekle" düğmesi + ekleme penceresi.
export function AddDeviceButton() {
  const { reloadDevices, selectDevice } = useDevices();
  const [open, setOpen] = useState(false);
  const [deviceId, setDeviceId] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    if (busy) return;
    setOpen(false);
    setError(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const id = deviceId.trim();
    if (id === "") return setError("Cihaz kimliği (MAC) girin");

    setBusy(true);
    try {
      const res = await fetch("/api/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_id: id, name: name.trim() || null }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Cihaz eklenemedi");
      setDeviceId("");
      setName("");
      // Önce listeyi tazele: yeni cihaz listede yokken seçilirse sağlayıcı onu
      // geçersiz sayıp ilk cihaza düşerdi.
      await reloadDevices();
      // Sunucu MAC'i kanonik biçime çevirebilir; dönen kimliği seç.
      selectDevice(json.device_id ?? id);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="primary" size="lg" onClick={() => setOpen(true)}>
        <IconPlus />
        Cihaz ekle
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Yeni cihaz ekle"
        description="Kimlik, cihazın gönderdiği değerle birebir aynı olmalı (büyük/küçük harf dahil); eşleşmezse gelen okumalar ayrı bir cihaz olarak görünür."
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          <Field label="Cihaz kimliği (MAC)" required>
            <input
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              placeholder="Örn. 188B0E88947C"
              autoFocus
              className={`${inputClass} font-mono`}
            />
          </Field>
          <Field label="İsim" hint="İsteğe bağlı">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn. Bodrum su sayacı"
              className={inputClass}
            />
          </Field>
          {error && <InlineError>{error}</InlineError>}
          <div className="flex justify-end gap-3">
            <Button size="lg" onClick={close} disabled={busy}>
              Vazgeç
            </Button>
            <Button type="submit" variant="primary" size="lg" disabled={busy}>
              {busy ? "Ekleniyor…" : "Cihazı ekle"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

// Seçili cihazı yeniden adlandırma (Kurulum sayfasındaki "Cihaz yönetimi" kartında).
export function RenameDeviceForm() {
  const { selectedDevice, reloadDevices } = useDevices();
  const [renameTo, setRenameTo] = useState(selectedDevice?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!selectedDevice) return null;

  async function handleRename(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDevice) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await fetch("/api/devices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          device_id: selectedDevice.device_id,
          name: renameTo.trim() || null,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "İsim değiştirilemedi");
      setInfo("İsim güncellendi");
      await reloadDevices();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleRename} className="flex flex-col gap-2">
      <Field label="Cihaz adı" hint="Boş bırakılırsa kaldırılır">
        <div className="flex gap-2">
          <input
            value={renameTo}
            onChange={(e) => {
              setRenameTo(e.target.value);
              setInfo(null);
            }}
            placeholder="Örn. Bodrum su sayacı"
            className={inputClass}
          />
          <Button type="submit" size="lg" disabled={busy || renameTo === (selectedDevice.name ?? "")}>
            {busy ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </div>
      </Field>
      {error && <InlineError>{error}</InlineError>}
      {info && <p className="m-0 text-sm font-medium text-green">{info}</p>}
    </form>
  );
}

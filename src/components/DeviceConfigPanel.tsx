"use client";

import { useState } from "react";
import type {
  CommandStatus,
  CommandType,
  DeviceCommand,
  DeviceWithStats,
  MeterReading,
} from "@/types";
import { fmtNum, formatDuration, formatTimestamp, isoToUnix } from "@/lib/utils";
import { Button, Card, ConfirmDialog, InlineError, MiniField, Pill, inputOnSunkenClass, cx, type Tone } from "./ui";
import { IconSliders } from "./ui/icons";

interface Props {
  deviceId: string;
  latest: MeterReading | null;
  readings: MeterReading[]; // son okumalar (en yeni önce) — son "gerçek" threshold/mid için
  commands: DeviceCommand[];
  device?: DeviceWithStats; // MQTT presence (online / last_seen_at)
  onChanged: () => void; // başarılı komut sonrası listeyi tazelemek için
}

// MQTT'de komut retained mesaj olarak yayınlanır. Broker, mesajın cihaza ulaştığını
// bildirmez — yalnızca kendisinin aldığını (PUBACK) bildirir. Bu yüzden:
//   pending   = brokera yayınlanamadı, kuyrukta (broker erişilemez)
//   delivered = broker aldı, retained mesaj brokerda bekliyor
// "Cihaz gerçekten aldı mı?" sorusunun cevabı statü değil, cihazın çevrimiçi rozeti.
const STATUS: Record<CommandStatus, { label: string; tone: Tone }> = {
  pending: { label: "Kuyrukta", tone: "orange" },
  delivered: { label: "Brokerda bekliyor", tone: "accent" },
  applied: { label: "✓ Uygulandı", tone: "green" },
  failed: { label: "Başarısız", tone: "red" },
  cancelled: { label: "İptal", tone: "muted" },
};

// Oluşturulabilecek komut türleri. Her tür kendi giriş alanını gösterir.
const TYPES: { value: CommandType; label: string }[] = [
  { value: "calibration", label: "Kalibrasyon" },
  { value: "set_counter", label: "Sayacı ayarla" },
  { value: "set_devir", label: "Deviri ayarla" },
  { value: "reset_counter", label: "Sayacı sıfırla" },
  { value: "reset_devir", label: "Deviri sıfırla" },
];

// Komut türünün insan-okunur etiketi (bilinmeyen tür ham değeriyle gösterilir).
export function commandTypeLabel(value: string): string {
  return TYPES.find((t) => t.value === value)?.label ?? value;
}

// Komutun yükü: "period=14000" · "value=11".
export function commandSummary(c: DeviceCommand): string {
  return Object.entries(c.payload)
    .map(([k, v]) => `${k}=${v}`)
    .join(" · ");
}

// Sayaç/devir set eden tipler → sayısal "value" alanı ister.
const VALUE_TYPES: CommandType[] = ["set_counter", "set_devir"];
// Fiziksel cihaz register'ını değiştiren tipler → gönderimden önce onay ister.
const CONFIRM_TYPES: CommandType[] = ["set_counter", "set_devir", "reset_counter", "reset_devir"];

function confirmText(type: CommandType, value: string): string {
  switch (type) {
    case "set_counter":
      return `Cihazın sayacı ${value} değerine ayarlanacak.`;
    case "set_devir":
      return `Cihazın devri ${value} değerine ayarlanacak.`;
    case "reset_counter":
      return "Cihazın sayacı sıfırlanacak.";
    case "reset_devir":
      return "Cihazın devri sıfırlanacak.";
    default:
      return "";
  }
}

export default function DeviceConfigPanel({ deviceId, latest, readings, commands, device, onChanged }: Props) {
  // Cihaz threshold/mid'i her pakette anlamlı göndermez (çoğu pakette 0 gelir).
  // Bu yüzden "en son gerçek (0 olmayan) değeri" gösterip sabit tutuyoruz.
  const lastThreshold = readings.find((r) => r.threshold_y != null && r.threshold_y !== 0);
  const lastMid = readings.find((r) => r.mid_y != null && r.mid_y !== 0);

  const [type, setType] = useState<CommandType>("calibration");
  const [period, setPeriod] = useState("");
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const needsValue = VALUE_TYPES.includes(type);
  const needsConfirm = CONFIRM_TYPES.includes(type);

  function handleTypeChange(next: CommandType) {
    setType(next);
    setConfirming(false);
    setError(null);
  }

  // Girdileri tipe göre doğrula → cihaza gönderilecek payload'ı üret.
  function buildPayload(): Record<string, number> | null {
    if (type === "calibration") {
      if (period.trim() === "") {
        setError("Süre (period) girin");
        return null;
      }
      const n = Number(period);
      if (!Number.isFinite(n) || n < 0) {
        setError("Süre geçerli bir saniye değeri olmalı");
        return null;
      }
      return { period: n };
    }
    if (needsValue) {
      if (value.trim() === "") {
        setError("Bir değer girin");
        return null;
      }
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) {
        setError("Değer geçerli bir sayı olmalı (>= 0)");
        return null;
      }
      return { value: n };
    }
    return {}; // reset_counter / reset_devir → payload taşımaz.
  }

  async function send() {
    const payload = buildPayload();
    if (payload === null) {
      setConfirming(false);
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_id: deviceId, type, payload }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Komut gönderilemedi");
      setPeriod("");
      setValue("");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setSending(false);
      setConfirming(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (buildPayload() === null) return;
    // Fiziksel cihazı etkileyen komutlarda önce onay penceresi.
    if (needsConfirm) {
      setConfirming(true);
      return;
    }
    send();
  }

  const online = device?.online ?? false;
  const seen = device?.last_seen_at ? formatTimestamp(isoToUnix(device.last_seen_at)) : null;

  return (
    <Card
      titleId="kalibrasyon"
      title="Kalibrasyon / Konfigürasyon"
      subtitle="Cihazın ölçüm ayarlarını görün ve yeni komut gönderin"
      icon={<IconSliders />}
      className="flex-[999_1_600px]"
      actions={
        device &&
        (online ? (
          <Pill tone="green" dot>Çevrimiçi · komutlar hemen iletilir</Pill>
        ) : (
          <Pill tone="muted" dot title={seen ? `son görülme ${seen}` : "cihaz henüz MQTT ile bağlanmadı"}>
            {seen ? `MQTT çevrimdışı · ${seen}` : "MQTT bağlantı bilgisi yok"}
          </Pill>
        ))
      }
    >
      <div className="flex flex-wrap gap-6 p-5">
        <div className="flex min-w-0 flex-[1.3_1_340px] flex-col gap-[18px]">
          <div>
            <h3 className="mb-2.5 mt-0 text-sm font-semibold text-muted">Cihazdaki mevcut değerler</h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <CurrentValue
                label="Süre (period)"
                value={latest?.period != null ? `${fmtNum(latest.period)} sn` : null}
                hint={latest?.period != null && latest.period >= 60 ? `≈ ${formatDuration(latest.period)}` : undefined}
              />
              <CurrentValue
                label="Eşik (threshold y)"
                value={lastThreshold ? fmtNum(lastThreshold.threshold_y) : null}
                hint={lastThreshold ? `en son ${formatTimestamp(lastThreshold.timestamp_unix)}` : undefined}
              />
              <CurrentValue
                label="Orta değer (mid y)"
                value={lastMid ? fmtNum(lastMid.mid_y) : null}
                hint={lastMid ? `en son ${formatTimestamp(lastMid.timestamp_unix)}` : undefined}
              />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3 rounded-xl bg-sunken p-4">
            <h3 className="m-0 basis-full text-[15px] font-semibold">Yeni komut gönder</h3>
            <MiniField label="Bildirim türü" className="flex-[1_1_200px]">
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as CommandType)}
                className={`${inputOnSunkenClass} min-h-11`}
              >
                {TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </MiniField>
            {type === "calibration" && (
              <MiniField label="Süre / period (saniye)" className="flex-[1_1_160px]">
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  placeholder="Örn. 120 = 2 dk"
                  className={`${inputOnSunkenClass} min-h-11`}
                />
              </MiniField>
            )}
            {needsValue && (
              <MiniField
                label={type === "set_counter" ? "Yeni sayaç değeri" : "Yeni devir değeri"}
                className="flex-[1_1_160px]"
              >
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="Örn. 100"
                  className={`${inputOnSunkenClass} min-h-11`}
                />
              </MiniField>
            )}
            {(type === "reset_counter" || type === "reset_devir") && (
              <p className="m-0 flex-[1_1_160px] self-center text-sm text-muted">
                {type === "reset_counter" ? "Cihazın sayacı sıfırlanacak." : "Cihazın devri sıfırlanacak."}
              </p>
            )}
            <Button type="submit" variant="primary" size="lg" className="px-5" disabled={sending}>
              {sending ? "Gönderiliyor…" : "Gönder"}
            </Button>
            {error && (
              <div className="basis-full">
                <InlineError>{error}</InlineError>
              </div>
            )}
          </form>
        </div>

        <div className="min-w-0 flex-[1_1_260px]">
          <h3 className="mb-1.5 mt-0 text-sm font-semibold text-muted">Komut geçmişi</h3>
          {commands.length === 0 ? (
            <p className="py-3 text-sm text-muted">Henüz komut yok.</p>
          ) : (
            <ol className="m-0 max-h-80 list-none overflow-y-auto p-0">
              {commands.map((c) => (
                <li key={c.id} className="flex justify-between gap-2 border-b border-border py-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-semibold">{commandTypeLabel(c.type)}</div>
                    <div className="break-words text-[13px] text-muted tabular-nums">
                      {[commandSummary(c), formatTimestamp(isoToUnix(c.created_at))].filter(Boolean).join(" · ")}
                      {c.error && <span className="block text-red">{c.error}</span>}
                    </div>
                  </div>
                  <Pill tone={STATUS[c.status].tone} className="self-center px-2.5 py-0.5">
                    {STATUS[c.status].label}
                  </Pill>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Komut cihaza gönderilsin mi?"
        message={`${confirmText(type, value)} Bu işlem sahadaki sayacın fiziksel kaydını değiştirir.`}
        confirmLabel="Evet, gönder"
        busyLabel="Gönderiliyor…"
        busy={sending}
        onConfirm={send}
        onCancel={() => setConfirming(false)}
      />
    </Card>
  );
}

function CurrentValue({ label, value, hint }: { label: string; value: string | null; hint?: string }) {
  return (
    <div
      className={cx(
        "min-w-0 rounded-[10px] border border-border p-3",
        value == null && "border-dashed"
      )}
    >
      <div className="text-[13px] text-muted">{label}</div>
      <div className={cx("text-xl font-bold tabular-nums", value == null && "text-muted")}>{value ?? "—"}</div>
      <div className="truncate text-xs text-muted">{value == null ? "henüz değer yok" : (hint ?? " ")}</div>
    </div>
  );
}

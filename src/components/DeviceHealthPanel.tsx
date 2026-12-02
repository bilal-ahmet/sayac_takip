"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DeviceHealthResponse } from "@/types";
import {
  formatAgo,
  formatClock,
  formatDate,
  formatDuration,
  formatHourMinute,
  formatTimestamp,
  isoToUnix,
  rssiQuality,
} from "@/lib/utils";
import { useChartColors } from "@/hooks/useTheme";
import { useNow } from "@/hooks/useNow";
import { ONLINE_WINDOW_SEC, REFRESH_MS } from "./DeviceProvider";
import { ErrorBanner, PageTitle, Panel, cx } from "./ui";
import { IconCheck, IconInfo, IconWarning, IconWifi } from "./ui/icons";

// RSSI bölgeleri (dBm).
const RSSI_GOOD = -67;
const RSSI_WEAK = -80;

export default function DeviceHealthPanel({ deviceId }: { deviceId: string }) {
  const [data, setData] = useState<DeviceHealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();
  const c = useChartColors();

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/devices/health?device_id=${encodeURIComponent(deviceId)}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Sağlık verisi yüklenemedi");
      setData(json);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bilinmeyen hata");
    }
  }, [deviceId]);

  // Seçili cihaz değişince yükle + 5 sn'de bir tazele.
  useEffect(() => {
    // setState fetch await'inden SONRA çalışır — set-state-in-effect uyarısı geçersiz.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  const latest = data?.latest ?? null;
  const online = data?.online ?? false;
  const quality = rssiQuality(latest?.rssi);
  const seen = data?.last_seen_unix ?? null;
  const ago = seen != null && now > 0 ? formatAgo(now - seen) : null;

  // RSSI geçmişi: API en yeni önce döner; grafik için kronolojik sıraya çevir.
  const chartData = [...(data?.history ?? [])]
    .filter((h) => h.rssi != null)
    .map((h) => ({ t: isoToUnix(h.reported_at), rssi: h.rssi as number }))
    .sort((a, b) => a.t - b.t);
  const errorEvents = (data?.history ?? []).filter((h) => h.error != null);

  const rssiValues = chartData.map((d) => d.rssi);
  const yMin = Math.min(-95, ...rssiValues.map((v) => v - 5));
  const yMax = Math.max(-40, ...rssiValues.map((v) => v + 5));

  // Bağlama göre durum şeridi.
  let banner: { tone: "accent" | "orange" | "green"; title: string; body: string } | null = null;
  if (data) {
    if (!online) {
      banner = {
        tone: "orange",
        title: seen ? `Cihaz çevrimdışı — son veri ${ago ?? formatTimestamp(seen)}.` : "Cihazdan henüz hiç veri gelmedi.",
        body: "Cihazın elektriğini ve Wi-Fi bağlantısını kontrol edin. Veri gelmeye başladığında durum kendiliğinden güncellenir.",
      };
    } else if (latest?.error) {
      banner = {
        tone: "orange",
        title: `Cihaz bir hata bildirdi: ${latest.error}`,
        body: "Ayrıntılar ve geçmiş hatalar sağdaki “Son hata olayları” listesinde.",
      };
    } else if (!latest) {
      banner = {
        tone: "accent",
        title: "Sayaç okumaları normal geliyor, ancak cihaz henüz sinyal bilgisi göndermedi.",
        body: "Bağlantı durumu son okumaya göre hesaplanır. Sinyal gücü (RSSI) ve çalışma süresi, cihaz bu bilgileri gönderdiğinde aşağıda görünecek.",
      };
    } else if (latest.rssi != null && latest.rssi < RSSI_WEAK) {
      banner = {
        tone: "orange",
        title: `Sinyal zayıf (${latest.rssi} dBm) — bağlantı kopabilir.`,
        body: "Cihazı modeme yaklaştırmayı ya da bir Wi-Fi güçlendirici kullanmayı deneyin.",
      };
    } else {
      banner = {
        tone: "green",
        title: "Cihaz çevrimiçi ve sorunsuz çalışıyor.",
        body: "Bağlantı, sinyal ve hata durumu normal.",
      };
    }
  }

  return (
    <>
      <PageTitle
        title="Cihaz Sağlığı"
        description="ESP32 cihazının bağlantısını, sinyal gücünü ve hata kayıtlarını buradan kontrol edin."
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      {banner && (
        <div
          role="status"
          className={cx(
            "flex items-start gap-3.5 rounded-xl border px-5 py-4",
            banner.tone === "accent" && "border-accent-line bg-accent-soft",
            banner.tone === "orange" && "border-orange/40 bg-orange-soft",
            banner.tone === "green" && "border-green/30 bg-green-soft"
          )}
        >
          <span
            className={cx(
              "mt-px shrink-0",
              banner.tone === "accent" && "text-accent-text",
              banner.tone === "orange" && "text-orange",
              banner.tone === "green" && "text-green"
            )}
          >
            {banner.tone === "green" ? <IconCheck size={22} /> : banner.tone === "orange" ? <IconWarning size={22} /> : <IconInfo size={22} />}
          </span>
          <div>
            <div className="font-semibold">{banner.title}</div>
            <div className="mt-0.5 text-sm text-muted">{banner.body}</div>
          </div>
        </div>
      )}

      <section aria-label="Sağlık özeti" className="flex flex-wrap gap-4">
        <HealthTile label="Bağlantı" sub={ago ? `Son veri ${ago} geldi` : "Henüz veri yok"}>
          <span className={cx("flex items-center gap-2", online ? "text-green" : "text-orange")}>
            <span className="size-2.5 rounded-full bg-current" />
            {data ? (online ? "Çevrimiçi" : "Çevrimdışı") : "—"}
          </span>
        </HealthTile>
        <HealthTile
          label="Sinyal gücü (RSSI)"
          sub={
            latest?.rssi != null
              ? `${quality.label}${latest.signal_quality != null ? ` · sinyal kalitesi %${latest.signal_quality}` : ""}`
              : "Wi-Fi sinyalinin ne kadar güçlü olduğu"
          }
        >
          {latest?.rssi != null ? (
            <span className={quality.colorClass}>{latest.rssi} dBm</span>
          ) : (
            <span className="text-muted">Veri yok</span>
          )}
        </HealthTile>
        <HealthTile
          label="Çalışma süresi"
          sub={
            latest?.uptime_sec != null
              ? `${formatDate(isoToUnix(latest.reported_at))} ${formatClock(isoToUnix(latest.reported_at))} itibarıyla`
              : "Cihazın son yeniden başlatmadan beri açık kaldığı süre"
          }
        >
          {latest?.uptime_sec != null ? formatDuration(latest.uptime_sec) : <span className="text-muted">Veri yok</span>}
        </HealthTile>
        <HealthTile
          label="Hata durumu"
          sub={latest?.error ?? (errorEvents.length ? `Geçmişte ${errorEvents.length} hata kaydı var` : "Kayıtlı hata bulunmuyor")}
        >
          {latest?.error ? (
            <span className="flex items-center gap-2 text-red">
              <IconWarning size={22} />
              Hata var
            </span>
          ) : (
            <span className="flex items-center gap-2 text-green">
              <IconCheck size={22} />
              Sorun yok
            </span>
          )}
        </HealthTile>
      </section>

      <div className="flex flex-wrap items-start gap-6">
        <Panel aria-labelledby="rssi" padded={false} className="flex-[999_1_560px] p-6">
          <h2 id="rssi" className="m-0 text-lg font-semibold">Sinyal gücü geçmişi</h2>
          <p className="mt-1 text-sm text-muted">dBm cinsinden. Sıfıra yakın değer daha güçlü sinyal demektir.</p>
          {chartData.length === 0 ? (
            <div className="relative mt-5 h-60 overflow-hidden rounded-xl bg-sunken">
              <div className="absolute inset-x-0 top-0 h-1/3 bg-green-soft opacity-60" />
              <div className="absolute inset-x-0 bottom-0 h-[30%] bg-orange-soft opacity-70" />
              <span className="absolute left-3 top-2 text-xs font-semibold text-green">
                İyi ({RSSI_GOOD} dBm ve üstü)
              </span>
              <span className="absolute bottom-2 left-3 text-xs font-semibold text-orange">
                Zayıf ({RSSI_WEAK} dBm altı)
              </span>
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-full border border-border bg-surface text-muted">
                  <IconWifi size={24} />
                </span>
                <div className="font-semibold">Henüz sinyal verisi yok</div>
                <div className="max-w-[380px] text-sm text-muted">
                  Cihaz RSSI göndermeye başladığında grafik burada otomatik olarak çizilecek.
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-5 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                  <ReferenceArea y1={RSSI_GOOD} y2={yMax} fill={c["green-soft"]} fillOpacity={0.8} ifOverflow="hidden" />
                  <ReferenceArea y1={yMin} y2={RSSI_WEAK} fill={c["orange-soft"]} fillOpacity={0.9} ifOverflow="hidden" />
                  <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={c.border} />
                  <XAxis
                    dataKey="t"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    tickFormatter={(t: number) => formatHourMinute(t)}
                    tick={{ fontSize: 12, fill: c.muted }}
                    axisLine={{ stroke: c.border }}
                    tickLine={false}
                    minTickGap={32}
                  />
                  <YAxis
                    domain={[yMin, yMax]}
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: c.muted }}
                    axisLine={false}
                    tickLine={false}
                    width={44}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      const p = payload?.[0]?.payload as { t: number; rssi: number } | undefined;
                      if (!active || !p) return null;
                      return (
                        <div className="rounded-[10px] border border-border bg-surface px-3 py-2 text-[13px] shadow-pop">
                          <div className="font-semibold">
                            {formatDate(p.t)} · {formatClock(p.t)}
                          </div>
                          <div>
                            {p.rssi} dBm · {rssiQuality(p.rssi).label}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="rssi"
                    stroke={c.accent}
                    strokeWidth={2.5}
                    dot={chartData.length <= 80 ? { r: 3, fill: c.accent, stroke: c.surface, strokeWidth: 1.5 } : false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <aside className="flex min-w-0 flex-[1_1_340px] flex-col gap-6">
          <Panel aria-labelledby="hatalar">
            <h2 id="hatalar" className="m-0 text-[17px] font-semibold">Son hata olayları</h2>
            {errorEvents.length === 0 ? (
              <div className="mt-3.5 flex items-center gap-3 rounded-[10px] bg-green-soft p-3.5">
                <IconCheck size={22} className="shrink-0 text-green" />
                <span className="text-sm">
                  Kayıtlı hata yok. Bir hata oluşursa tarih ve açıklamasıyla burada listelenir.
                </span>
              </div>
            ) : (
              <ol className="m-0 mt-3 flex max-h-72 list-none flex-col gap-2 overflow-y-auto p-0">
                {errorEvents.map((h) => (
                  <li key={h.id} className="rounded-[10px] border border-red-line bg-red-soft px-3 py-2.5 text-sm">
                    <div className="font-semibold text-red">{h.error}</div>
                    <div className="text-[13px] text-muted tabular-nums">{formatTimestamp(isoToUnix(h.reported_at))}</div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
          <Panel aria-labelledby="rehber">
            <h2 id="rehber" className="m-0 text-[17px] font-semibold">Değerler ne anlama geliyor?</h2>
            <div className="mt-3 flex flex-col gap-3 text-sm">
              <div>
                <strong>Çevrimiçi:</strong>{" "}
                <span className="text-muted">Son {ONLINE_WINDOW_SEC} sn içinde okuma ya da sağlık bildirimi geldi.</span>
              </div>
              <div>
                <strong>Çevrimdışı:</strong>{" "}
                <span className="text-muted">
                  {`${ONLINE_WINDOW_SEC} sn'den uzun süredir veri gelmiyor. Elektriği ve Wi-Fi bağlantısını kontrol edin.`}
                </span>
              </div>
              <div>
                <strong>Sinyal {RSSI_WEAK} dBm altı:</strong>{" "}
                <span className="text-muted">Bağlantı kopabilir; cihazı modeme yaklaştırmayı deneyin.</span>
              </div>
            </div>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function HealthTile({ label, sub, children }: { label: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 flex-[1_1_220px] rounded-[14px] border border-border bg-surface p-5">
      <div className="text-sm text-muted">{label}</div>
      <div className="mt-1.5 text-2xl font-bold tabular-nums">{children}</div>
      <div className="mt-1.5 break-words text-[13px] text-muted">{sub}</div>
    </div>
  );
}

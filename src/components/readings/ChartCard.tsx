"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChartPoint, InstallationPeriod, MeterReading, TimeRange } from "@/types";
import { Button, Card, Pill, Segmented, cx } from "../ui";
import { IconBars, IconPause, IconPlay, IconPulse } from "../ui/icons";
import DateRangeInput from "../DateRangeInput";
import DeltaLineChart, { type DeltaRow } from "./DeltaLineChart";
import ConsumptionChart, { pickBucket, type ConsumptionRange, type Metric } from "./ConsumptionChart";
import { fmtNum, formatDuration } from "@/lib/utils";
import { useNow } from "@/hooks/useNow";

type View = "live" | "hourly";
type LiveWindow = "300" | "600" | "1800" | "range";
type HourlyPreset = "3600" | "21600" | "86400" | "604800" | "range";

const NO_RANGE: TimeRange = { from: null, to: null };

interface Props {
  deviceId: string;
  versionFilter: string | null;
  live: MeterReading[]; // en yeni önce, 5 sn'de bir tazelenir
  lastRefresh: number | null;
  periods: InstallationPeriod[];
  timeoutSec: number;
}

const HOURLY_PRESETS: { value: HourlyPreset; label: string }[] = [
  { value: "3600", label: "1 saat" },
  { value: "21600", label: "6 saat" },
  { value: "86400", label: "24 saat" },
  { value: "604800", label: "7 gün" },
  { value: "range", label: "Tarih seç…" },
];

// Hazır pencerelerde dilim genişliği: 1 sa → 5 dk, 6 sa → 15 dk, 24 sa → 1 sa, 7 gün → 6 sa.
const PRESET_BUCKET: Record<Exclude<HourlyPreset, "range">, number> = {
  "3600": 300,
  "21600": 900,
  "86400": 3600,
  "604800": 21600,
};

// Canlı okumalardan grafik satırları: penceredekiler, kronolojik. Kopma (gap >
// timeout) olan yere boş nokta eklenir → çizgi o aralıkta kesilir.
function liveRows(readings: MeterReading[], from: number, to: number, timeoutSec: number): DeltaRow[] {
  const inWin = readings
    .filter((r) => r.timestamp_unix >= from && r.timestamp_unix <= to)
    .sort((a, b) => a.timestamp_unix - b.timestamp_unix || a.id - b.id);
  const rows: DeltaRow[] = [];
  for (const r of inWin) {
    if (timeoutSec > 0 && r.gap_sec != null && r.gap_sec > timeoutSec && rows.length > 0) {
      rows.push({ t: r.timestamp_unix - r.gap_sec / 2, s: null, d: null, isBreak: true });
    }
    rows.push({
      t: r.timestamp_unix,
      s: r.sayac_delta,
      d: r.devir_delta,
      recordedAt: r.recorded_at,
      sayac: r.sayac,
      devir: r.devir,
      gap: r.gap_sec,
    });
  }
  return rows;
}

export default function ChartCard({ deviceId, versionFilter, live, lastRefresh, periods, timeoutSec }: Props) {
  const [view, setView] = useState<View>("live");
  const now = useNow();

  // --- Canlı görünüm ---
  const [win, setWin] = useState<LiveWindow>("600");
  const [paused, setPaused] = useState<{ readings: MeterReading[]; end: number } | null>(null);
  const [liveRange, setLiveRange] = useState<TimeRange>(NO_RANGE);
  const [rangePoints, setRangePoints] = useState<ChartPoint[] | null>(null);
  const [rangeBucket, setRangeBucket] = useState(0);
  const [rangeError, setRangeError] = useState<string | null>(null);

  // --- Tüketim görünümü ---
  const [metric, setMetric] = useState<Metric>("sayac");
  const [preset, setPreset] = useState<HourlyPreset>("86400");
  const [hourlyRange, setHourlyRange] = useState<TimeRange>(NO_RANGE);

  // Tarih aralığı seçiliyse grafik /api/readings/chart'tan (gerekirse dilimlenmiş).
  const rangeActive = win === "range" && (liveRange.from !== null || liveRange.to !== null);
  useEffect(() => {
    if (!rangeActive) return;
    let cancelled = false;
    (async () => {
      try {
        const qs = new URLSearchParams({ device_id: deviceId });
        if (liveRange.from !== null) qs.set("from", String(liveRange.from));
        if (liveRange.to !== null) qs.set("to", String(liveRange.to));
        if (versionFilter) qs.set("fw_version", versionFilter);
        const res = await fetch(`/api/readings/chart?${qs.toString()}`);
        const json = await res.json();
        if (!json.success) throw new Error(json.error ?? "Grafik yüklenemedi");
        if (!cancelled) {
          setRangePoints(json.points);
          setRangeBucket(json.bucket_sec);
          setRangeError(null);
        }
      } catch (e) {
        if (!cancelled) setRangeError(e instanceof Error ? e.message : "Bilinmeyen hata");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rangeActive, deviceId, versionFilter, liveRange.from, liveRange.to]);

  const source = paused?.readings ?? live;
  const end = paused?.end ?? lastRefresh ?? source[0]?.timestamp_unix ?? 0;
  const winSec = win === "range" ? 600 : Number(win);

  const liveData = useMemo(
    () => liveRows(source, end - winSec, end, timeoutSec),
    [source, end, winSec, timeoutSec]
  );

  const rangeData = useMemo<{ rows: DeltaRow[]; domain: [number, number] } | null>(() => {
    if (!rangeActive || !rangePoints || rangePoints.length === 0) return null;
    const rows = rangePoints.map((p) => ({
      t: Number(p.timestamp_unix),
      s: p.sayac_delta == null ? null : Number(p.sayac_delta),
      d: p.devir_delta == null ? null : Number(p.devir_delta),
      recordedAt: p.recorded_at,
    }));
    const lo = liveRange.from ?? rows[0].t;
    const hi = liveRange.to ?? rows[rows.length - 1].t;
    return { rows, domain: [lo, Math.max(hi, lo + 60)] };
  }, [rangeActive, rangePoints, liveRange.from, liveRange.to]);

  // Pencere istatistikleri (gerçek okumalar üzerinden).
  const stats = useMemo(() => {
    const real = liveData.filter((r) => !r.isBreak);
    const gaps = real.slice(1).map((r) => r.gap ?? 0).filter((g) => g > 0);
    const avg = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
    const max = gaps.length ? Math.max(...gaps) : null;
    const cuts = timeoutSec > 0 ? real.filter((r) => (r.gap ?? 0) > timeoutSec).length : 0;
    return { count: real.length, avg, max, cuts };
  }, [liveData, timeoutSec]);

  // Pencerenin sonu dakikada bir ilerler (her saniye yeni sorgu atılmasın).
  const nowMin = Math.floor(now / 60) * 60;
  const hourlyRangeValue: ConsumptionRange | null = useMemo(() => {
    if (!nowMin) return null;
    if (preset === "range") {
      if (hourlyRange.from === null) return null;
      const to = hourlyRange.to ?? nowMin;
      if (to <= hourlyRange.from) return null;
      return { from: hourlyRange.from, to, bucketSec: pickBucket(to - hourlyRange.from), live: hourlyRange.to === null };
    }
    const span = Number(preset);
    const bucket = PRESET_BUCKET[preset];
    // İlk dilim, pencerenin içine düşen ilk dilim başı.
    const from = Math.floor((nowMin - span) / bucket) * bucket + bucket;
    return { from, to: nowMin, bucketSec: bucket, live: true };
  }, [preset, hourlyRange.from, hourlyRange.to, nowMin]);

  const winLabel = win === "range" ? "seçilen aralıkta" : `Son ${Number(win) / 60} dakikada`;

  return (
    <Card
      titleId="grafik"
      title={
        view === "hourly"
          ? preset === "range"
            ? "Tüketim — seçilen aralık"
            : `Tüketim — son ${HOURLY_PRESETS.find((p) => p.value === preset)?.label}`
          : "Canlı okumalar"
      }
      subtitle={
        view === "hourly"
          ? "Her çubuk, o dilim içinde sayaca eklenen miktarı gösterir. Taralı alanlar veri gelmeyen dönemlerdir."
          : "Her nokta cihazdan gelen bir okumadır. Çizgiler, bir önceki okumaya göre ne kadar arttığını (Δ) gösterir."
      }
      icon={<IconPulse />}
      actions={
        <>
          <Segmented<View>
            role="tablist"
            label="Grafik görünümü"
            size="md"
            value={view}
            onChange={setView}
            options={[
              { value: "live", label: <><IconPulse size={16} />Canlı okumalar</> },
              { value: "hourly", label: <><IconBars size={16} />Saatlik tüketim</> },
            ]}
          />
          <div className="h-0 basis-full" />
          {view === "live" ? (
            <div className="ml-auto flex flex-wrap items-center gap-3">
              {win !== "range" && (
                <Pill tone={paused ? "muted" : "green"} dot>
                  {paused ? "Duraklatıldı" : "Canlı · 5 sn’de bir yenilenir"}
                </Pill>
              )}
              <Segmented<LiveWindow>
                label="Görüntülenen süre"
                value={win}
                onChange={(v) => {
                  setWin(v);
                  if (v !== "range") setLiveRange(NO_RANGE);
                }}
                options={[
                  { value: "300", label: "Son 5 dk" },
                  { value: "600", label: "Son 10 dk" },
                  { value: "1800", label: "Son 30 dk" },
                  { value: "range", label: "Tarih seç…" },
                ]}
              />
              {win !== "range" && (
                <Button
                  size="lg"
                  onClick={() => setPaused(paused ? null : { readings: live, end })}
                >
                  {paused ? <IconPlay size={16} /> : <IconPause size={16} />}
                  {paused ? "Devam et" : "Duraklat"}
                </Button>
              )}
            </div>
          ) : (
            <div className="ml-auto flex flex-wrap items-center gap-3">
              <Segmented<Metric>
                label="Gösterilen değer"
                value={metric}
                onChange={setMetric}
                options={[
                  { value: "sayac", label: "Sayaç artışı" },
                  { value: "devir", label: "Devir artışı" },
                ]}
              />
              <Segmented<HourlyPreset>
                label="Zaman aralığı"
                value={preset}
                onChange={(v) => {
                  setPreset(v);
                  if (v !== "range") setHourlyRange(NO_RANGE);
                }}
                options={HOURLY_PRESETS}
              />
            </div>
          )}
        </>
      }
    >
      <div className="px-4 pb-5 pt-6 sm:px-6">
        {view === "live" && (
          <>
            {win === "range" && (
              <div className="mb-5 rounded-xl bg-sunken p-3.5">
                <DateRangeInput value={liveRange} onChange={setLiveRange} />
                {rangeData && rangeBucket > 0 && (
                  <p className="mt-2 text-[13px] text-muted">
                    Aralık uzun olduğu için her nokta {formatDuration(rangeBucket)} içindeki toplam değişimi gösterir.
                  </p>
                )}
              </div>
            )}

            {win === "range" ? (
              rangeError ? (
                <Empty tone="red">{rangeError}</Empty>
              ) : !rangeActive ? (
                <Empty>Görmek istediğiniz aralığı seçip “Uygula”ya basın.</Empty>
              ) : rangePoints === null ? (
                <Empty>Yükleniyor…</Empty>
              ) : !rangeData ? (
                <Empty>Bu aralıkta okuma yok</Empty>
              ) : (
                <DeltaLineChart rows={rangeData.rows} domain={rangeData.domain} periods={periods} bucketSec={rangeBucket} />
              )
            ) : liveData.length === 0 ? (
              <Empty>{source.length === 0 ? "Grafik için veri yok" : `${winLabel} okuma gelmedi`}</Empty>
            ) : (
              <DeltaLineChart rows={liveData} domain={[end - winSec, end]} periods={periods} />
            )}

            {win !== "range" && (
              <>
                <div className="mt-4 flex flex-wrap gap-3">
                  <StatBox label={winLabel} value={`${stats.count} okuma`} />
                  <StatBox
                    label="Ortalama okuma aralığı"
                    value={stats.avg == null ? "—" : `${stats.avg.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} sn`}
                  />
                  <StatBox label="En uzun aralık" value={stats.max == null ? "—" : `${fmtNum(stats.max)} sn`} />
                  {timeoutSec > 0 ? (
                    <StatBox
                      label={`Kopma (${timeoutSec} sn+)`}
                      value={stats.cuts === 0 ? "Yok" : `${stats.cuts} kez`}
                      tone={stats.cuts === 0 ? "green" : "orange"}
                    />
                  ) : (
                    <StatBox label="Kopma tespiti" value="Kapalı" />
                  )}
                </div>
                <p className="mt-3.5 text-[13px] text-muted">
                  Normalde her okumada Sayaç +1, Devir +2 artar. Farklı bir değer görürseniz noktanın üzerine
                  gelerek ayrıntısına bakın.{" "}
                  {timeoutSec > 0
                    ? `${fmtNum(timeoutSec)} sn'den uzun veri gelmezse çizgi o aralıkta kesilir; bu süreyi Okumalar filtresinden değiştirebilirsiniz.`
                    : "Okumalar filtresinde kopma süresi girerseniz, o süreden uzun veri gelmeyen aralıklarda çizgi kesilir."}
                </p>
              </>
            )}
          </>
        )}

        {view === "hourly" && (
          <>
            {preset === "range" && (
              <div className="mb-5 rounded-xl bg-sunken p-3.5">
                <DateRangeInput value={hourlyRange} onChange={setHourlyRange} />
              </div>
            )}
            {hourlyRangeValue ? (
              <ConsumptionChart
                deviceId={deviceId}
                versionFilter={versionFilter}
                timeoutSec={timeoutSec}
                metric={metric}
                range={hourlyRangeValue}
              />
            ) : (
              <Empty>{preset === "range" ? "Başlangıç tarihini seçip “Uygula”ya basın." : "Yükleniyor…"}</Empty>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

function Empty({ children, tone }: { children: React.ReactNode; tone?: "red" }) {
  return (
    <div
      className={cx(
        "flex h-[300px] items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm",
        tone === "red" ? "text-red" : "text-muted"
      )}
    >
      {children}
    </div>
  );
}

function StatBox({ label, value, tone }: { label: string; value: string; tone?: "green" | "orange" }) {
  return (
    <div
      className={cx(
        "min-w-0 flex-[1_1_170px] rounded-[10px] px-3.5 py-3",
        tone === "green" ? "bg-green-soft" : tone === "orange" ? "bg-orange-soft" : "bg-sunken"
      )}
    >
      <div className="text-[13px] text-muted">{label}</div>
      <div
        className={cx(
          "text-lg font-bold tabular-nums",
          tone === "green" && "text-green",
          tone === "orange" && "text-orange"
        )}
      >
        {value}
      </div>
    </div>
  );
}

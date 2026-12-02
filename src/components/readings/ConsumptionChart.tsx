"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartPoint } from "@/types";
import { useChartColors } from "@/hooks/useTheme";
import { useNow } from "@/hooks/useNow";
import { fmtNum, formatDate, formatDuration, formatHourMinute } from "@/lib/utils";

export type Metric = "sayac" | "devir";

export interface ConsumptionRange {
  from: number;
  to: number;
  bucketSec: number;
  live: boolean; // hazır pencere (sona "şimdi" dahil) → periyodik tazelenir
}

interface Bucket {
  t: number;
  value: number;
  gapSec: number;
  empty: boolean; // bu dilimde hiç okuma yok
  current: boolean; // henüz bitmemiş (son) dilim
}

interface Props {
  deviceId: string;
  versionFilter: string | null;
  timeoutSec: number;
  metric: Metric;
  range: ConsumptionRange;
}

const REFRESH_MS = 30_000;

// Dilim genişliğinin sıfat hali: "5 dakikalık", "1 saatlik", "1 günlük".
export function bucketLabel(sec: number): string {
  if (sec % 86400 === 0) return `${sec / 86400} günlük`;
  if (sec % 3600 === 0) return `${sec / 3600} saatlik`;
  return `${Math.round(sec / 60)} dakikalık`;
}

// Aralığa göre dilim genişliği: en fazla ~48 çubuk.
export function pickBucket(spanSec: number): number {
  const options = [300, 900, 1800, 3600, 10800, 21600, 43200, 86400];
  return options.find((b) => spanSec / b <= 48) ?? 86400;
}

export default function ConsumptionChart({ deviceId, versionFilter, timeoutSec, metric, range }: Props) {
  const c = useChartColors();
  const now = useNow();
  const [points, setPoints] = useState<ChartPoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const { from, to, bucketSec, live } = range;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const qs = new URLSearchParams({
          device_id: deviceId,
          from: String(from),
          to: String(to),
          bucket_sec: String(bucketSec),
          gap_sec: String(timeoutSec > 0 ? timeoutSec : 0),
        });
        if (versionFilter) qs.set("fw_version", versionFilter);
        const res = await fetch(`/api/readings/chart?${qs.toString()}`);
        const json = await res.json();
        if (!json.success) throw new Error(json.error ?? "Tüketim verisi yüklenemedi");
        if (!cancelled) {
          setPoints(json.points);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Bilinmeyen hata");
      }
    }
    load();
    if (!live) return () => void (cancelled = true);
    const id = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [deviceId, versionFilter, timeoutSec, from, to, bucketSec, live]);

  // Sunucu yalnızca okuma olan dilimleri döner; aradaki boş dilimleri doldur.
  const byT = new Map((points ?? []).map((p) => [Number(p.timestamp_unix), p]));
  const first = Math.floor(from / bucketSec) * bucketSec;
  const nowSec = now || to;
  const buckets: Bucket[] = [];
  for (let t = first; t <= to; t += bucketSec) {
    const p = byT.get(t);
    const raw = p ? (metric === "devir" ? p.devir_delta : p.sayac_delta) : null;
    buckets.push({
      t,
      value: Number(raw ?? 0),
      gapSec: Number(p?.gap_total_sec ?? 0),
      empty: !p && t <= nowSec,
      current: t + bucketSec > nowSec,
    });
  }

  const complete = buckets.filter((b) => !b.current && !b.empty && b.gapSec === 0);
  const total = buckets.reduce((a, b) => a + b.value, 0);
  const avg = complete.length > 0 ? Math.round(complete.reduce((a, b) => a + b.value, 0) / complete.length) : null;
  const gapTotal = buckets.reduce((a, b) => a + b.gapSec, 0);
  const unit = metric === "devir" ? "devir" : "darbe";
  const multiDay = to - first > 86400;

  const label = (t: number) =>
    multiDay && bucketSec >= 3600 ? `${formatDate(t).slice(0, 5)} ${formatHourMinute(t)}` : formatHourMinute(t);

  if (error) {
    return <div className="flex h-[260px] items-center justify-center text-sm text-red">{error}</div>;
  }
  if (points === null) {
    return <div className="flex h-[260px] items-center justify-center text-sm text-muted">Yükleniyor…</div>;
  }

  return (
    <>
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={buckets}
            margin={{ top: 16, right: 8, bottom: 4, left: 0 }}
            barCategoryGap={buckets.length > 30 ? 2 : 6}
            onMouseLeave={() => setHover(null)}
          >
            <defs>
              <pattern id="gap-hatch" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="11" height="11" fill="transparent" />
                <rect width="6" height="11" fill={c["orange-soft"]} />
              </pattern>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={c.border} />
            <XAxis
              dataKey="t"
              tickFormatter={label}
              interval="preserveStartEnd"
              minTickGap={24}
              tick={{ fontSize: 12, fill: c.muted }}
              axisLine={{ stroke: c.border }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={(v: number) => fmtNum(v)}
              tick={{ fontSize: 12, fill: c.muted }}
              axisLine={false}
              tickLine={false}
              width={52}
            />
            <Tooltip
              cursor={{ fill: c.border, fillOpacity: 0.35 }}
              content={({ active, payload }) => {
                const b = payload?.[0]?.payload as Bucket | undefined;
                if (!active || !b) return null;
                return (
                  <div className="min-w-[190px] whitespace-nowrap rounded-[10px] bg-text px-3 py-2.5 text-[13px] leading-snug text-bg shadow-pop">
                    <div className="font-semibold">
                      {formatDate(b.t)} · {formatHourMinute(b.t)} –{" "}
                      {b.current ? `${formatHourMinute(nowSec)} (şimdi)` : formatHourMinute(b.t + bucketSec)}
                    </div>
                    <div>{b.empty ? "Veri gelmedi" : `+${fmtNum(b.value)} ${unit}`}</div>
                    {b.gapSec > 0 && (
                      <div className="opacity-80">Bu aralıkta veri kesintisi oldu ({formatDuration(b.gapSec)})</div>
                    )}
                  </div>
                );
              }}
            />
            <Bar
              dataKey="value"
              radius={[5, 5, 0, 0]}
              isAnimationActive={false}
              onMouseEnter={(_d: unknown, i: number) => setHover(i)}
              fill={c.bar}
              shape={(p: { x?: number; y?: number; width?: number; height?: number; index?: number }) => (
                <rect
                  x={p.x}
                  y={p.y}
                  width={p.width}
                  height={Math.max(0, p.height ?? 0)}
                  rx={4}
                  fill={p.index === hover ? c["bar-active"] : c.bar}
                />
              )}
              background={(p: {
                x?: number;
                y?: number;
                width?: number;
                height?: number;
                index?: number;
              }) => {
                const b = buckets[p.index ?? -1];
                if (!b || (!b.empty && b.gapSec === 0)) return <g key={`bg-${p.index}`} />;
                return (
                  <rect
                    key={`bg-${p.index}`}
                    x={p.x}
                    y={p.y}
                    width={p.width}
                    height={p.height}
                    rx={5}
                    fill="url(#gap-hatch)"
                    stroke={c.orange}
                    strokeOpacity={0.35}
                  />
                );
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4 text-sm">
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-bar" />
          {metric === "devir" ? "Devir artışı" : "Sayaç artışı (darbe)"} · {bucketLabel(bucketSec)} dilim
        </span>
        <span className="flex items-center gap-2">
          <span className="hatch-gap size-3 rounded-[3px] border border-orange" />
          Veri gelmedi / kesinti
        </span>
        <span className="grow" />
        <span className="text-muted">
          Toplam artış <strong className="text-text tabular-nums">+{fmtNum(total)}</strong>
        </span>
        <span className="text-muted">
          Dilim ortalaması <strong className="text-text tabular-nums">{avg == null ? "—" : fmtNum(avg)}</strong>
        </span>
        <span className="text-muted">
          Kesinti <strong className={gapTotal > 0 ? "text-orange" : "text-text"}>{gapTotal > 0 ? formatDuration(gapTotal) : "Yok"}</strong>
        </span>
      </div>
    </>
  );
}

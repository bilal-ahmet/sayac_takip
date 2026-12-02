"use client";

import {
  Area,
  CartesianGrid,
  ComposedChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { InstallationPeriod } from "@/types";
import { useChartColors } from "@/hooks/useTheme";
import {
  fmtNum,
  formatClock,
  formatDate,
  formatDelta,
  formatDuration,
  formatHourMinute,
} from "@/lib/utils";

// Grafiğin bir satırı. Ham modda tek okuma; dilimli modda bir zaman dilimindeki
// deltaların toplamı (sayac/devir/gap yok). s/d null ise çizgi o noktada kesilir.
export interface DeltaRow {
  t: number; // unix sn (x ekseni)
  s: number | null; // sayaç Δ
  d: number | null; // devir Δ
  recordedAt?: string;
  sayac?: number;
  devir?: number;
  gap?: number | null; // önceki okumadan bu yana sn
  isBreak?: boolean; // kopma yüzünden eklenen boş nokta
}

interface Props {
  rows: DeltaRow[]; // kronolojik (ASC)
  domain: [number, number];
  periods?: InstallationPeriod[];
  bucketSec?: number; // > 0 → dilimli (toplam) gösterim
  height?: number;
}

// Bu sayının üstünde nokta işaretleri çizilmez; yüzlerce daire hem okunmaz hem yavaştır.
const DOT_LIMIT = 120;

function niceTicks([a, b]: [number, number]): number[] {
  const span = b - a;
  const steps = [60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 604800];
  const step = steps.find((s) => span / s <= 10) ?? 604800;
  // Türkiye UTC+3: dakika/saat başlarına hizalamak için yerel ofsetle yuvarla.
  const off = 3 * 3600;
  const first = Math.ceil((a + off) / step) * step - off;
  const out: number[] = [];
  for (let t = first; t <= b; t += step) out.push(t);
  return out;
}

export default function DeltaLineChart({ rows, domain, periods = [], bucketSec = 0, height = 300 }: Props) {
  const c = useChartColors();
  const bucketed = bucketSec > 0;
  const real = rows.filter((r) => !r.isBreak);
  const last = real[real.length - 1];
  const showDots = real.length <= DOT_LIMIT;
  const longSpan = domain[1] - domain[0] > 86400;

  const values = real.flatMap((r) => [r.s ?? 0, r.d ?? 0]);
  const yMax = Math.max(4, ...values);
  const yMin = Math.min(0, ...values);

  // Kurulum sınırı: x ekseni cihaz zamanı (timestamp_unix), dönem başlangıcı sunucu
  // zamanı. time_synced=false okumalarda ikisi ayrışabildiği için sınır, recorded_at'i
  // dönem başlangıcından sonra olan İLK satırın x değerine oturtulur.
  const markers = periods
    .map((p) => {
      const from = new Date(p.started_at).getTime();
      const idx = real.findIndex((r) => r.recordedAt && new Date(r.recordedAt).getTime() >= from);
      if (idx <= 0) return null; // dönem tüm veriden önce başlamış
      return { x: real[idx].t, serial: p.serial_no };
    })
    .filter((m): m is { x: number; serial: string } => m !== null);

  // Uç etiketleri aynı değerdeyse üst üste binmesin.
  const tagOffset = last && last.s === last.d ? 12 : 0;

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 16, right: last ? 104 : 16, bottom: 4, left: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={c.border} />
          <XAxis
            dataKey="t"
            type="number"
            domain={domain}
            ticks={niceTicks(domain)}
            allowDataOverflow
            tickFormatter={(t: number) =>
              longSpan ? `${formatDate(t).slice(0, 5)} ${formatHourMinute(t)}` : formatHourMinute(t)
            }
            tick={{ fontSize: 12, fill: c.muted }}
            axisLine={{ stroke: c.border }}
            tickLine={false}
          />
          <YAxis
            domain={[yMin, yMax]}
            allowDecimals={false}
            tickFormatter={(v: number) => (v > 0 ? `+${fmtNum(v)}` : fmtNum(v))}
            tick={{ fontSize: 12, fill: c.muted }}
            axisLine={false}
            tickLine={false}
            width={48}
          />
          {markers.map((m, i) => (
            <ReferenceLine
              key={`${m.x}-${i}`}
              x={m.x}
              stroke={c.orange}
              strokeDasharray="4 3"
              label={{ value: `⟂ ${m.serial}`, position: "insideTopLeft", fontSize: 11, fill: c.orange }}
            />
          ))}
          <Tooltip
            cursor={{ stroke: c.muted, strokeDasharray: "4 3" }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as DeltaRow | undefined;
              if (!active || !row || row.isBreak) return null;
              return <RowTooltip row={row} bucketSec={bucketSec} colors={c} />;
            }}
          />
          <Area
            type="stepAfter"
            dataKey="d"
            stroke={c.devir}
            strokeWidth={2.5}
            fill={c.devir}
            fillOpacity={0.1}
            connectNulls={false}
            isAnimationActive={false}
            dot={showDots ? { r: 3.5, fill: c.devir, fillOpacity: 1, stroke: c.surface, strokeWidth: 2 } : false}
            activeDot={{ r: 6, fill: c.devir, fillOpacity: 1, stroke: c.surface, strokeWidth: 2 }}
          />
          <Area
            type="stepAfter"
            dataKey="s"
            stroke={c.bar}
            strokeWidth={2.5}
            fill={c.bar}
            fillOpacity={0.08}
            connectNulls={false}
            isAnimationActive={false}
            dot={showDots ? { r: 3.5, fill: c.bar, fillOpacity: 1, stroke: c.surface, strokeWidth: 2 } : false}
            activeDot={{ r: 6, fill: c.bar, fillOpacity: 1, stroke: c.surface, strokeWidth: 2 }}
          />
          {last && last.d != null && (
            <ReferenceDot
              x={last.t}
              y={last.d}
              r={0}
              ifOverflow="visible"
              shape={(p: { cx?: number; cy?: number }) => (
                <EndTag
                  cx={p.cx ?? 0}
                  cy={(p.cy ?? 0) - tagOffset}
                  text={`Devir Δ ${formatDelta(last.d)}${bucketed ? " (top.)" : ""}`}
                  bg={c.devir}
                  fg={c.surface}
                />
              )}
            />
          )}
          {last && last.s != null && (
            <ReferenceDot
              x={last.t}
              y={last.s}
              r={0}
              ifOverflow="visible"
              shape={(p: { cx?: number; cy?: number }) => (
                <EndTag
                  cx={p.cx ?? 0}
                  cy={(p.cy ?? 0) + tagOffset}
                  text={`Sayaç Δ ${formatDelta(last.s)}${bucketed ? " (top.)" : ""}`}
                  bg={c.bar}
                  fg={c.surface}
                />
              )}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function EndTag({ cx, cy, text, bg, fg }: { cx: number; cy: number; text: string; bg: string; fg: string }) {
  const w = text.length * 7 + 14;
  return (
    <g>
      <rect x={cx + 10} y={cy - 11} width={w} height={22} rx={6} fill={bg} />
      <text x={cx + 17} y={cy + 4.5} fontSize={12.5} fontWeight={700} fill={fg}>
        {text}
      </text>
    </g>
  );
}

function RowTooltip({
  row,
  bucketSec,
  colors,
}: {
  row: DeltaRow;
  bucketSec: number;
  colors: ReturnType<typeof useChartColors>;
}) {
  const bucketed = bucketSec > 0;
  return (
    <div className="min-w-[210px] rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-[13px] leading-relaxed text-text shadow-pop">
      <div className="text-sm font-bold">
        {formatDate(row.t)} · {formatClock(row.t)}
        {bucketed && <span className="font-normal text-muted"> (+{formatDuration(bucketSec)})</span>}
      </div>
      <TipLine color={colors.bar} label="Sayaç" value={row.sayac} delta={row.s} bucketed={bucketed} />
      <TipLine color={colors.devir} label="Devir" value={row.devir} delta={row.d} bucketed={bucketed} />
      {!bucketed && row.gap != null && (
        <div className="text-muted">Önceki okumadan {fmtNum(row.gap)} sn sonra</div>
      )}
      {bucketed && <div className="text-muted">Dilimdeki toplam artış</div>}
    </div>
  );
}

function TipLine({
  color,
  label,
  value,
  delta,
  bucketed,
}: {
  color: string;
  label: string;
  value?: number;
  delta: number | null;
  bucketed: boolean;
}) {
  const tone = delta == null || delta === 0 ? "text-muted" : delta > 0 ? "text-green" : "text-red";
  return (
    <div className="flex justify-between gap-4">
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-full" style={{ background: color }} />
        {label}
      </span>
      <strong className="tabular-nums">
        {bucketed ? (
          <span className={tone}>{formatDelta(delta)}</span>
        ) : (
          <>
            {fmtNum(value)} <span className={tone}>({formatDelta(delta)})</span>
          </>
        )}
      </strong>
    </div>
  );
}

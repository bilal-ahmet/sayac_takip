"use client";

import type { MeterReading } from "@/types";
import { fmtNum, formatClock, formatDate, formatDelta } from "@/lib/utils";
import { cx } from "../ui";

interface Props {
  latest: MeterReading | null;
  // Canlı liste (en yeni önce): saatlik hız ve okuma aralığı tahmini için.
  readings: MeterReading[];
}

function deltaTone(d: number | null | undefined): string {
  if (d == null || d === 0) return "text-muted";
  return d > 0 ? "text-green" : "text-red";
}

// Son 1 saatlik pencerede sayaç artışından saatlik hız. Pencere 5 dk'dan kısaysa
// tahmin yapılmaz (birkaç okumadan saatlik hız yanıltıcı olur).
function hourlyRate(readings: MeterReading[], latest: MeterReading): number | null {
  const start = latest.timestamp_unix - 3600;
  const win = readings.filter((r) => r.timestamp_unix > start && r.timestamp_unix <= latest.timestamp_unix);
  if (win.length < 2) return null;
  const oldest = win[win.length - 1];
  const span = latest.timestamp_unix - oldest.timestamp_unix;
  if (span < 300) return null;
  // En eski okumanın deltası pencere öncesine ait → hariç.
  const sum = win.slice(0, -1).reduce((a, r) => a + (r.sayac_delta ?? 0), 0);
  return Math.round((sum / span) * 3600);
}

function medianGap(readings: MeterReading[]): number | null {
  const gaps = readings
    .slice(0, 50)
    .map((r) => r.gap_sec)
    .filter((g): g is number => g != null && g > 0)
    .sort((a, b) => a - b);
  if (gaps.length === 0) return null;
  return gaps[Math.floor(gaps.length / 2)];
}

function Tile({
  label,
  value,
  sub,
  subClass,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
  subClass?: string;
}) {
  return (
    <div className="min-w-0 flex-[1_1_200px] rounded-[14px] border border-border bg-surface p-5">
      <div className="text-sm text-muted">{label}</div>
      <div className="mt-1 truncate text-[30px] font-bold tabular-nums">{value}</div>
      {sub && <div className={cx("mt-1.5 text-[13px] font-medium", subClass ?? "text-muted")}>{sub}</div>}
    </div>
  );
}

export default function SummaryTiles({ latest, readings }: Props) {
  const rate = latest ? hourlyRate(readings, latest) : null;
  const gap = medianGap(readings);
  const toplamFromParts =
    latest?.toplam != null && latest.toplam === latest.baslangic + latest.sayac;

  return (
    <section aria-label="Özet" className="flex flex-wrap gap-4">
      <div className="min-w-0 flex-[1.4_1_280px] rounded-[14px] bg-accent p-5 text-on-accent">
        <div className="text-sm font-medium opacity-90">Toplam sayaç değeri (endeks)</div>
        <div className="mt-1 truncate text-4xl font-bold tracking-[-0.02em] tabular-nums">
          {fmtNum(latest?.toplam)}
        </div>
        <div className="mt-1.5 text-[13px] opacity-90">
          {latest
            ? toplamFromParts
              ? `Başlangıç endeksi ${fmtNum(latest.baslangic)} + sayılan ${fmtNum(latest.sayac)}`
              : `Başlangıç endeksi ${fmtNum(latest.baslangic)}`
            : "Henüz okuma yok"}
        </div>
      </div>
      <Tile
        label="Sayaç (sayılan darbe)"
        value={fmtNum(latest?.sayac)}
        subClass={deltaTone(latest?.sayac_delta)}
        sub={
          latest &&
          `${formatDelta(latest.sayac_delta)} son okumada${rate != null ? ` · saatte ~${fmtNum(rate)}` : ""}`
        }
      />
      <Tile
        label="Devir"
        value={fmtNum(latest?.devir)}
        subClass={deltaTone(latest?.devir_delta)}
        sub={latest && `${formatDelta(latest.devir_delta)} son okumada`}
      />
      <div className="min-w-0 flex-[1_1_220px] rounded-[14px] border border-border bg-surface p-5">
        <div className="text-sm text-muted">Son okuma</div>
        <div className="mt-1 text-[30px] font-bold tabular-nums">
          {latest ? formatClock(latest.timestamp_unix) : "—"}
        </div>
        <div className="mt-1.5 text-[13px] text-muted">
          {latest ? (
            <>
              {formatDate(latest.timestamp_unix)}
              {gap != null && ` · okumalar ~${fmtNum(gap)} sn arayla geliyor`}
              {latest.time_synced === false && (
                <span className="mt-1 block font-medium text-orange">
                  ⚠ Cihaz saati senkron değil — sunucu saati kullanıldı
                </span>
              )}
            </>
          ) : (
            "—"
          )}
        </div>
      </div>
    </section>
  );
}

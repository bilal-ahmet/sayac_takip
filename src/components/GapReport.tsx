"use client";

import type { Gap, MeterReading } from "@/types";
import { formatClock, formatDate, formatDuration } from "@/lib/utils";
import { Card } from "./ui";
import { IconWarning } from "./ui/icons";

interface Props {
  gaps: Gap[];
  timeoutSec: number;
  // Listelenen okumalar (en yeni önce) — kapsanan süreyi ve sürekliliği hesaplamak için.
  readings: MeterReading[];
}

export default function GapReport({ gaps, timeoutSec, readings }: Props) {
  const total = gaps.reduce((a, g) => a + g.gapSeconds, 0);
  const newest = readings[0]?.timestamp_unix;
  const oldest = readings[readings.length - 1]?.timestamp_unix;
  const span = newest != null && oldest != null ? newest - oldest : 0;
  // Süreklilik: listelenen aralıkta verinin geldiği zamanın oranı.
  const continuity = span > 0 ? Math.max(0, Math.round((1 - total / span) * 100)) : null;

  return (
    <Card
      titleId="kopma"
      title="Kopma Raporu"
      subtitle={
        timeoutSec > 0
          ? `Listelenen okumalar${span > 0 ? ` (${formatDuration(span)})` : ""} · ${timeoutSec} sn'den uzun veri gelmeyen aralıklar`
          : "Kopma süresi kapalı"
      }
      icon={<IconWarning />}
      tone="orange"
      className="flex-[1_1_360px]"
    >
      <div className="flex flex-col gap-3.5 p-5">
        {timeoutSec <= 0 ? (
          <p className="m-0 text-sm text-muted">
            Kopmaları görmek için “Okumalar” filtresinde kopma sayılacak süreyi girin.
          </p>
        ) : (
          <>
            <div className="flex gap-2.5">
              <div className={`flex-1 rounded-[10px] p-3 ${gaps.length ? "bg-orange-soft" : "bg-green-soft"}`}>
                <div className={`text-2xl font-bold ${gaps.length ? "text-orange" : "text-green"}`}>
                  {gaps.length}
                </div>
                <div className="text-[13px]">kopma</div>
              </div>
              <div className="flex-1 rounded-[10px] bg-sunken p-3">
                <div className="text-xl font-bold">{total > 0 ? formatDuration(total) : "—"}</div>
                <div className="text-[13px] text-muted">toplam veri yok</div>
              </div>
              <div className="flex-1 rounded-[10px] bg-sunken p-3">
                <div className="text-2xl font-bold">{continuity == null ? "—" : `%${continuity}`}</div>
                <div className="text-[13px] text-muted">veri sürekliliği</div>
              </div>
            </div>
            {gaps.length > 0 ? (
              <div className="rounded-[10px] border border-border">
                <div className="grid grid-cols-3 gap-2 border-b border-border px-3 py-2 text-xs font-semibold uppercase tracking-[.04em] text-muted">
                  <span>Veri kesildi</span>
                  <span>Veri geldi</span>
                  <span className="text-right">Süre</span>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  {gaps.map((g) => (
                    <div
                      key={g.toId}
                      className="grid grid-cols-3 gap-2 border-b border-border px-3 py-2.5 text-sm tabular-nums last:border-b-0"
                    >
                      <span>
                        {formatClock(g.fromTs)}
                        <span className="block text-xs text-muted">{formatDate(g.fromTs)}</span>
                      </span>
                      <span>
                        {formatClock(g.toTs)}
                        <span className="block text-xs text-muted">{formatDate(g.toTs)}</span>
                      </span>
                      <span className="text-right font-semibold text-orange">{formatDuration(g.gapSeconds)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="m-0 rounded-[10px] bg-green-soft p-3 text-sm">
                Listelenen okumalarda kopma yok.
              </p>
            )}
            <p className="m-0 text-[13px] text-muted">
              Kopma süresini “Okumalar” penceresindeki filtreden değiştirebilirsiniz.
            </p>
          </>
        )}
      </div>
    </Card>
  );
}

"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import type { Gap, MeterReading } from "@/types";
import {
  deltaColorClass,
  fmtNum,
  formatClock,
  formatDate,
  formatDelta,
  formatDuration,
} from "@/lib/utils";
import Pagination from "./Pagination";
import { IconWarning } from "./ui/icons";

const PAGE_SIZE = 20;
const GRID = "grid grid-cols-[1.7fr_1fr_0.8fr_1fr_0.8fr_1.2fr] gap-2 px-5";

interface Props {
  readings: MeterReading[];
  // Boşluktan SONRA gelen (düzelme) okumanın id'si → boşluk bilgisi.
  gapsById?: Map<number, Gap>;
  // Sayfayı 1'e döndüren bağlam anahtarı (cihaz/sürüm/filtre). Auto-refresh'te
  // değişmediğinden, kullanıcı önceki sayfalara bakarken 5 sn'de bir 1'e dönmez.
  resetKey?: string;
  loading?: boolean;
  emptyText?: string;
}

export default function ReadingsTable({ readings, gapsById, resetKey, loading, emptyText }: Props) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(1);
  }, [resetKey]);

  const totalPages = Math.max(1, Math.ceil(readings.length / PAGE_SIZE));
  // Veri küçülürse (ör. sıfırlama) mevcut sayfa aralık dışı kalmasın.
  const safePage = Math.min(page, totalPages);
  const slice = readings.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Kopmadan ÖNCEKİ son okumalar (verinin kesildiği satır). Liste DESC sıralı,
  // yani düzelme satırının hemen altındaki satır. Yalnızca zamanı boşluğun
  // başıyla birebir tutuyorsa işaretlenir: "Sadece kopmalar" filtresinde liste
  // yalnızca düzelme satırlarından oluşur, alttaki satır gerçek öncül değildir.
  const cutIds = useMemo(() => {
    const ids = new Set<number>();
    if (!gapsById) return ids;
    readings.forEach((r, i) => {
      const gap = gapsById.get(r.id);
      const prev = readings[i + 1];
      if (gap && prev && prev.timestamp_unix === gap.fromTs) ids.add(prev.id);
    });
    return ids;
  }, [readings, gapsById]);

  return (
    <>
      <div className="mt-3 overflow-x-auto">
        <div className="min-w-[640px]" role="table" aria-label="Okumalar">
          <div
            role="row"
            className={`${GRID} border-b border-border py-2.5 text-xs font-semibold uppercase tracking-[.04em] text-muted`}
          >
            <span role="columnheader">Zaman</span>
            <span role="columnheader" className="text-right">Sayaç</span>
            <span role="columnheader" className="text-right">Δ Sayaç</span>
            <span role="columnheader" className="text-right">Devir</span>
            <span role="columnheader" className="text-right">Δ Devir</span>
            <span role="columnheader" className="text-right">Toplam endeks</span>
          </div>

          {readings.length === 0 && (
            <div className="px-5 py-8 text-center text-sm text-muted">
              {loading ? "Yükleniyor…" : (emptyText ?? "Bu cihaz için okuma yok")}
            </div>
          )}

          {slice.map((r) => {
            const gap = gapsById?.get(r.id);
            const isCut = cutIds.has(r.id);
            return (
              <Fragment key={r.id}>
                <div
                  role="row"
                  className={`${GRID} border-b border-border py-[11px] text-sm tabular-nums transition hover:bg-sunken`}
                >
                  <span role="cell" className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    <span className="text-muted">{formatDate(r.timestamp_unix)}</span>
                    <span className={gap || isCut ? "font-semibold" : undefined}>
                      {formatClock(r.timestamp_unix)}
                    </span>
                    {gap && <Badge tone="green">▲ veri geldi</Badge>}
                    {isCut && <Badge tone="orange">▼ veri kesildi</Badge>}
                    {r.time_synced === false && (
                      <span title="Cihaz saati senkron değildi; sunucu saati kullanıldı">
                        <Badge tone="orange">⚠ saat yok</Badge>
                      </span>
                    )}
                  </span>
                  <span role="cell" className="text-right font-semibold">{fmtNum(r.sayac)}</span>
                  <span role="cell" className={`text-right ${deltaColorClass(r.sayac_delta)}`}>
                    {formatDelta(r.sayac_delta)}
                  </span>
                  <span role="cell" className="text-right">{fmtNum(r.devir)}</span>
                  <span role="cell" className={`text-right ${deltaColorClass(r.devir_delta)}`}>
                    {formatDelta(r.devir_delta)}
                  </span>
                  <span role="cell" className="text-right text-muted">{fmtNum(r.toplam)}</span>
                </div>
                {gap && (
                  // Kopma satırı: liste en yeniden en eskiye (DESC) sıralı olduğu için
                  // düzelme satırının ALTINA, yani tam boşluğun olduğu yere konur.
                  <div
                    role="row"
                    className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-b border-border bg-orange-soft px-5 py-3.5 text-sm"
                  >
                    <span className="flex items-center gap-2 font-semibold text-orange">
                      <IconWarning />
                      Kopma · {formatDuration(gap.gapSeconds)}
                    </span>
                    <span>
                      Veri kesildi:{" "}
                      <strong className="tabular-nums">
                        {formatDate(gap.fromTs)} {formatClock(gap.fromTs)}
                      </strong>
                    </span>
                    <span>
                      Veri geldi:{" "}
                      <strong className="tabular-nums">
                        {formatDate(gap.toTs)} {formatClock(gap.toTs)}
                      </strong>
                    </span>
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </div>
      <Pagination
        page={safePage}
        totalPages={totalPages}
        onPrev={() => setPage(safePage - 1)}
        onNext={() => setPage(safePage + 1)}
      />
    </>
  );
}

function Badge({ tone, children }: { tone: "green" | "orange"; children: React.ReactNode }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
        tone === "green" ? "bg-green-soft text-green" : "bg-orange-soft text-orange"
      }`}
    >
      {children}
    </span>
  );
}

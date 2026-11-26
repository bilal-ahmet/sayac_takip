"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import type { Gap, MeterReading } from "@/types";
import {
  formatTimestamp,
  formatDuration,
  deltaColorClass,
  formatDelta,
} from "@/lib/utils";
import Pagination from "./Pagination";

const PAGE_SIZE = 20;

interface Props {
  readings: MeterReading[];
  // Boşluktan SONRA gelen (düzelme) okumanın id'si → boşluk bilgisi.
  gapsById?: Map<number, Gap>;
  // Sayfayı 1'e döndüren bağlam anahtarı (cihaz/sürüm/filtre). Auto-refresh'te
  // değişmediğinden, kullanıcı önceki sayfalara bakarken 5 sn'de bir 1'e dönmez.
  resetKey?: string;
}

export default function ReadingsTable({ readings, gapsById, resetKey }: Props) {
  const [page, setPage] = useState(1);

  // Yalnızca bağlam (cihaz/sürüm/filtre) değişince ilk sayfaya dön; auto-refresh'te değil.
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
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          Okumalar
        </h2>
        {readings.length > 0 && (
          <span className="text-xs text-zinc-400">
            {readings.length} kayıt
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500 dark:bg-zinc-950">
            <tr>
              <th className="px-4 py-2 font-medium">Zaman</th>
              <th className="px-4 py-2 text-right font-medium">Sayaç</th>
              <th className="px-4 py-2 text-right font-medium">Δ Sayaç</th>
              <th className="px-4 py-2 text-right font-medium">Devir</th>
              <th className="px-4 py-2 text-right font-medium">Δ Devir</th>
              <th className="px-4 py-2 text-right font-medium">Başlangıç</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {readings.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  Bu cihaz için okuma yok
                </td>
              </tr>
            )}
            {slice.map((r) => {
              const gap = gapsById?.get(r.id);
              const isGap = gap != null;
              const isCut = cutIds.has(r.id);
              return (
              <Fragment key={r.id}>
              <tr
                className="text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <td className="whitespace-nowrap px-4 py-2">
                  {isGap && (
                    <span className="mr-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      ▲ veri geldi
                    </span>
                  )}
                  {isCut && (
                    <span className="mr-1.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">
                      ▼ veri kesildi
                    </span>
                  )}
                  {r.time_synced === false && (
                    <span
                      title="Cihaz saati senkron değildi; sunucu saati kullanıldı"
                      className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                    >
                      ⚠ saat yok
                    </span>
                  )}
                  <span className={isGap || isCut ? "font-medium" : ""}>
                    {formatTimestamp(r.timestamp_unix)}
                  </span>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{r.sayac}</td>
                <td
                  className={`px-4 py-2 text-right tabular-nums font-medium ${deltaColorClass(r.sayac_delta)}`}
                >
                  {formatDelta(r.sayac_delta)}
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{r.devir}</td>
                <td
                  className={`px-4 py-2 text-right tabular-nums font-medium ${deltaColorClass(r.devir_delta)}`}
                >
                  {formatDelta(r.devir_delta)}
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-zinc-500">
                  {r.baslangic}
                </td>
              </tr>
              {gap && (
                // Kopma satırı: liste en yeniden en eskiye (DESC) sıralı olduğu için düzelme
                // satırının ALTINA, yani tam boşluğun olduğu yere konur.
                <tr className="bg-red-50 dark:bg-red-950/40">
                  <td colSpan={6} className="px-4 py-2">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span className="font-semibold text-red-700 dark:text-red-300">
                        ⚠ Kopma · {formatDuration(gap.gapSeconds)}
                      </span>
                      <span className="text-zinc-600 dark:text-zinc-400">
                        Veri kesildi:{" "}
                        <span className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                          {formatTimestamp(gap.fromTs)}
                        </span>
                      </span>
                      <span className="text-zinc-600 dark:text-zinc-400">
                        Veri geldi:{" "}
                        <span className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                          {formatTimestamp(gap.toTs)}
                        </span>
                      </span>
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination
        page={safePage}
        totalPages={totalPages}
        onPrev={() => setPage(safePage - 1)}
        onNext={() => setPage(safePage + 1)}
      />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import type { TimeRange } from "@/types";
import { istanbulInputToUnix, unixToIstanbulInput } from "@/lib/utils";

interface Props {
  value: TimeRange;
  onChange: (range: TimeRange) => void;
}

const inputCls =
  "rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:[color-scheme:dark]";

const btnCls =
  "rounded-lg border px-3 py-1.5 text-sm font-medium shadow-sm transition disabled:cursor-not-allowed disabled:opacity-40";

// İki uçlu tarih-saat aralığı girişi (gün/ay/yıl/saat/dakika). Saatler TÜRKİYE
// SAATİ olarak yorumlanır. Değişiklik "Uygula"ya basılana kadar taslakta kalır:
// her tuş vuruşunda sorgu atılmasın, yarım girilmiş bir tarih sunucuya gitmesin.
//
// Bitiş dakikası DAHİLDİR: "14:30" bitişi 14:30:59'a kadar olan okumaları kapsar.
function toInput(unix: number | null, isEnd: boolean): string {
  return unix === null ? "" : unixToIstanbulInput(isEnd ? unix - 59 : unix);
}

export default function DateRangeInput({ value, onChange }: Props) {
  const [fromDraft, setFromDraft] = useState(toInput(value.from, false));
  const [toDraft, setToDraft] = useState(toInput(value.to, true));

  // Dışarıdan değişince (ör. "Filtreleri temizle") taslağı uygulanan değere eşitle.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFromDraft(toInput(value.from, false));
    setToDraft(toInput(value.to, true));
  }, [value.from, value.to]);

  const from = istanbulInputToUnix(fromDraft);
  const toStart = istanbulInputToUnix(toDraft);
  const to = toStart === null ? null : toStart + 59;
  const invalid = from !== null && to !== null && from > to;
  const dirty = from !== value.from || to !== value.to;
  const applied = value.from !== null || value.to !== null;

  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-xs">
        <span className="font-medium text-zinc-500">Başlangıç</span>
        <input
          type="datetime-local"
          value={fromDraft}
          max={toDraft || undefined}
          onChange={(e) => setFromDraft(e.target.value)}
          className={inputCls}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs">
        <span className="font-medium text-zinc-500">Bitiş</span>
        <input
          type="datetime-local"
          value={toDraft}
          min={fromDraft || undefined}
          onChange={(e) => setToDraft(e.target.value)}
          className={inputCls}
        />
      </label>
      <button
        type="button"
        disabled={!dirty || invalid}
        onClick={() => onChange({ from, to })}
        className={`${btnCls} border-zinc-800 bg-zinc-800 text-white hover:bg-zinc-700 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-900 dark:hover:bg-zinc-300`}
      >
        Uygula
      </button>
      {(applied || fromDraft || toDraft) && (
        <button
          type="button"
          onClick={() => {
            setFromDraft("");
            setToDraft("");
            onChange({ from: null, to: null });
          }}
          className={`${btnCls} border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800`}
        >
          Temizle
        </button>
      )}
      {invalid && (
        <span className="pb-2 text-xs text-red-600 dark:text-red-400">
          Başlangıç bitişten sonra olamaz
        </span>
      )}
    </div>
  );
}

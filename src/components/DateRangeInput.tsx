"use client";

import { useEffect, useState } from "react";
import type { TimeRange } from "@/types";
import { istanbulInputToUnix, unixToIstanbulInput } from "@/lib/utils";
import { Button, MiniField, inputOnSunkenClass } from "./ui";

interface Props {
  value: TimeRange;
  onChange: (range: TimeRange) => void;
  // Temizle'ye basınca çağrılır (verilmezse onChange({null,null})).
  onClear?: () => void;
}

// İki uçlu tarih-saat aralığı girişi (gün/ay/yıl/saat/dakika). Saatler TÜRKİYE
// SAATİ olarak yorumlanır. Değişiklik "Uygula"ya basılana kadar taslakta kalır:
// her tuş vuruşunda sorgu atılmasın, yarım girilmiş bir tarih sunucuya gitmesin.
//
// Bitiş dakikası DAHİLDİR: "14:30" bitişi 14:30:59'a kadar olan okumaları kapsar.
export function rangeToInput(unix: number | null, isEnd: boolean): string {
  return unix === null ? "" : unixToIstanbulInput(isEnd ? unix - 59 : unix);
}

export function inputToRange(fromDraft: string, toDraft: string): TimeRange {
  const from = istanbulInputToUnix(fromDraft);
  const toStart = istanbulInputToUnix(toDraft);
  return { from, to: toStart === null ? null : toStart + 59 };
}

export default function DateRangeInput({ value, onChange, onClear }: Props) {
  const [fromDraft, setFromDraft] = useState(rangeToInput(value.from, false));
  const [toDraft, setToDraft] = useState(rangeToInput(value.to, true));

  // Dışarıdan değişince taslağı uygulanan değere eşitle.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFromDraft(rangeToInput(value.from, false));
    setToDraft(rangeToInput(value.to, true));
  }, [value.from, value.to]);

  const { from, to } = inputToRange(fromDraft, toDraft);
  const invalid = from !== null && to !== null && from > to;
  const dirty = from !== value.from || to !== value.to;
  const applied = value.from !== null || value.to !== null;

  return (
    <div className="flex flex-wrap items-end gap-3">
      <MiniField label="Başlangıç">
        <input
          type="datetime-local"
          value={fromDraft}
          max={toDraft || undefined}
          onChange={(e) => setFromDraft(e.target.value)}
          className={inputOnSunkenClass}
        />
      </MiniField>
      <MiniField label="Bitiş">
        <input
          type="datetime-local"
          value={toDraft}
          min={fromDraft || undefined}
          onChange={(e) => setToDraft(e.target.value)}
          className={inputOnSunkenClass}
        />
      </MiniField>
      <Button
        variant="primary"
        className="min-h-[42px]"
        disabled={!dirty || invalid || (from === null && to === null)}
        onClick={() => onChange({ from, to })}
      >
        Uygula
      </Button>
      {(applied || fromDraft || toDraft) && (
        <Button
          className="min-h-[42px]"
          onClick={() => {
            setFromDraft("");
            setToDraft("");
            if (onClear) onClear();
            else onChange({ from: null, to: null });
          }}
        >
          Temizle
        </Button>
      )}
      {invalid && (
        <span className="pb-2.5 text-sm font-medium text-red">
          Başlangıç bitişten sonra olamaz
        </span>
      )}
    </div>
  );
}

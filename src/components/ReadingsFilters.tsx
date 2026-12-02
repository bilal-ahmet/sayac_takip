"use client";

import { useEffect, useState } from "react";
import type { ReadingsFilter, DeltaCol } from "@/hooks/useReadings";
import { DEFAULT_FILTER, isFilterActive } from "@/hooks/useReadings";
import { inputToRange, rangeToInput } from "./DateRangeInput";
import { Button, MiniField, Switch, inputOnSunkenClass } from "./ui";

interface Props {
  value: ReadingsFilter; // uygulanmış filtre
  onApply: (f: ReadingsFilter) => void;
}

// Okuma listesinin filtre çubuğu. Tüm alanlar taslakta düzenlenir, "Uygula" ile
// tek seferde uygulanır (yarım girilmiş tarih ya da her tuşta sorgu olmasın).
export default function ReadingsFilters({ value, onApply }: Props) {
  const [fromDraft, setFromDraft] = useState(rangeToInput(value.range.from, false));
  const [toDraft, setToDraft] = useState(rangeToInput(value.range.to, true));
  const [timeout, setTimeoutDraft] = useState(String(value.timeoutSec || ""));
  const [onlyGaps, setOnlyGaps] = useState(value.onlyGaps);
  const [deltaCol, setDeltaCol] = useState<DeltaCol>(value.deltaCol);
  const [threshold, setThreshold] = useState(value.deltaThreshold ? String(value.deltaThreshold) : "");

  // Dışarıdan değişince (Filtreleri temizle) taslağı eşitle.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setFromDraft(rangeToInput(value.range.from, false));
    setToDraft(rangeToInput(value.range.to, true));
    setTimeoutDraft(String(value.timeoutSec || ""));
    setOnlyGaps(value.onlyGaps);
    setDeltaCol(value.deltaCol);
    setThreshold(value.deltaThreshold ? String(value.deltaThreshold) : "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [value]);

  const range = inputToRange(fromDraft, toDraft);
  const invalidRange = range.from !== null && range.to !== null && range.from > range.to;
  const timeoutSec = Math.max(0, Number(timeout) || 0);
  const deltaThreshold = Math.max(0, Number(threshold) || 0);

  const draft: ReadingsFilter = {
    range,
    timeoutSec,
    onlyGaps: onlyGaps && timeoutSec > 0,
    deltaCol,
    deltaThreshold,
  };
  const dirty =
    draft.range.from !== value.range.from ||
    draft.range.to !== value.range.to ||
    draft.timeoutSec !== value.timeoutSec ||
    draft.onlyGaps !== value.onlyGaps ||
    draft.deltaThreshold !== value.deltaThreshold ||
    (draft.deltaThreshold > 0 && draft.deltaCol !== value.deltaCol);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty && !invalidRange) onApply(draft);
      }}
      className="mx-4 mt-4 flex flex-wrap items-end gap-3 rounded-xl bg-sunken p-3.5 sm:mx-5"
    >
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
      <MiniField label="Kopma sayılacak süre (sn)">
        <input
          type="number"
          min={0}
          value={timeout}
          placeholder="0 = kapalı"
          onChange={(e) => setTimeoutDraft(e.target.value)}
          className={`${inputOnSunkenClass} w-[150px]`}
        />
      </MiniField>
      <MiniField label="Δ eşiği (|Δ| büyük olanlar)">
        <span className="flex gap-2">
          <select
            value={deltaCol}
            onChange={(e) => setDeltaCol(e.target.value as DeltaCol)}
            aria-label="Δ sütunu"
            className={inputOnSunkenClass}
          >
            <option value="sayac">Δ Sayaç</option>
            <option value="devir">Δ Devir</option>
          </select>
          <input
            type="number"
            min={0}
            value={threshold}
            placeholder="0 = kapalı"
            aria-label="Δ eşik değeri"
            onChange={(e) => setThreshold(e.target.value)}
            className={`${inputOnSunkenClass} w-[110px]`}
          />
        </span>
      </MiniField>
      <Switch
        checked={onlyGaps && timeoutSec > 0}
        disabled={timeoutSec <= 0}
        onChange={setOnlyGaps}
        label="Sadece kopmalar"
      />
      <Button type="submit" variant="primary" className="min-h-[42px] px-[18px]" disabled={!dirty || invalidRange}>
        Uygula
      </Button>
      {isFilterActive(value) && (
        <Button className="min-h-[42px]" onClick={() => onApply({ ...DEFAULT_FILTER, timeoutSec: value.timeoutSec })}>
          Filtreleri temizle
        </Button>
      )}
      <p className="m-0 basis-full text-[13px] text-muted">
        {invalidRange
          ? <span className="font-medium text-red">Başlangıç bitişten sonra olamaz.</span>
          : "Kopma süresinden uzun veri gelmezse listede turuncu bir “kopma” satırı görünür. Δ eşiği, beklenmedik sıçramaları bulmak içindir."}
      </p>
    </form>
  );
}

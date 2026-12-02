"use client";

import { MiniField } from "./ui";

interface Props {
  versions: string[]; // cihazın okumalarında geçen firmware sürümleri
  selected: string | null; // null = tümü
  onSelect: (v: string | null) => void;
}

// Firmware sürümü filtresi: seçili cihazın okumalarını sürüme göre süzer.
export default function VersionFilter({ versions, selected, onSelect }: Props) {
  return (
    <MiniField label="Firmware sürümüne göre filtrele">
      <select
        value={selected ?? ""}
        onChange={(e) => onSelect(e.target.value || null)}
        className="min-h-11 min-w-[200px] rounded-[10px] border border-border bg-surface px-3 text-[15px] text-text focus:border-accent focus:outline-none"
      >
        <option value="">Tüm sürümler</option>
        {versions.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </MiniField>
  );
}

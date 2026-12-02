"use client";

import { useEffect, useMemo, useState } from "react";
import type { CommandStatus, DeviceCommand, Gap, MeterReading } from "@/types";
import { fmtNum, formatClock, formatDate, formatDelta, formatDuration, isoToUnix } from "@/lib/utils";
import { Button, Card, cx } from "./ui";
import { IconClock } from "./ui/icons";
import { commandSummary, commandTypeLabel } from "./DeviceConfigPanel";

const PAGE_SIZE = 7;

type Kind = "okuma" | "komut" | "kopma";
type Chip = "all" | Kind;

interface Event {
  key: string;
  kind: Kind;
  t: number;
  title: string;
  detail: string;
  dot: string; // bg sınıfı
  halo: string; // ring sınıfı
}

interface Props {
  readings: MeterReading[];
  commands: DeviceCommand[];
  gaps: Gap[];
  timeoutSec: number;
  resetKey?: string;
}

const CMD_VERB: Record<CommandStatus, string> = {
  pending: "gönderilemedi, kuyrukta",
  delivered: "brokerda bekliyor",
  applied: "uygulandı",
  failed: "başarısız",
  cancelled: "iptal edildi",
};

const CHIPS: { value: Chip; label: string }[] = [
  { value: "all", label: "Tümü" },
  { value: "okuma", label: "Okumalar" },
  { value: "komut", label: "Komutlar" },
  { value: "kopma", label: "Kopmalar" },
];

// Okumalar, komutlar ve kopmalar tek akışta, en yeni üstte.
export default function TimelineView({ readings, commands, gaps, timeoutSec, resetKey }: Props) {
  const [chip, setChip] = useState<Chip>("all");
  const [shown, setShown] = useState(PAGE_SIZE);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown(PAGE_SIZE);
  }, [resetKey, chip]);

  const events = useMemo(() => {
    const out: Event[] = [];
    for (const r of readings) {
      out.push({
        key: `r${r.id}`,
        kind: "okuma",
        t: r.timestamp_unix,
        title: "Yeni okuma",
        detail: `Sayaç ${fmtNum(r.sayac)} (${formatDelta(r.sayac_delta)}) · Devir ${fmtNum(r.devir)} (${formatDelta(r.devir_delta)})`,
        dot: "bg-bar",
        halo: "ring-accent-soft",
      });
    }
    for (const c of commands) {
      const failed = c.status === "failed" || c.status === "cancelled";
      out.push({
        key: `c${c.id}`,
        kind: "komut",
        t: isoToUnix(c.applied_at ?? c.created_at),
        title: `${commandTypeLabel(c.type)} komutu ${CMD_VERB[c.status]}`,
        detail: [commandSummary(c), c.error].filter(Boolean).join(" · ") || "—",
        dot: failed ? "bg-orange" : "bg-devir",
        halo: failed ? "ring-orange-soft" : "ring-devir-soft",
      });
    }
    for (const g of gaps) {
      out.push({
        key: `g${g.toId}b`,
        kind: "kopma",
        t: g.toTs,
        title: "Veri tekrar gelmeye başladı",
        detail: `Kopma süresi ${formatDuration(g.gapSeconds)}`,
        dot: "bg-orange",
        halo: "ring-orange-soft",
      });
      out.push({
        key: `g${g.toId}a`,
        kind: "kopma",
        t: g.fromTs,
        title: "Veri kesildi (kopma)",
        detail: `${fmtNum(timeoutSec)} sn'den uzun süre okuma gelmedi`,
        dot: "bg-orange",
        halo: "ring-orange-soft",
      });
    }
    return out.sort((a, b) => b.t - a.t);
  }, [readings, commands, gaps, timeoutSec]);

  const filtered = chip === "all" ? events : events.filter((e) => e.kind === chip);
  const slice = filtered.slice(0, shown);

  return (
    <Card
      titleId="zaman"
      title="Zaman Çizelgesi"
      subtitle="Okumalar, komutlar ve kopmalar tek akışta"
      icon={<IconClock />}
      tone="devir"
      className="flex flex-[1_1_360px] flex-col"
    >
      <div role="group" aria-label="Olay türü" className="flex flex-wrap gap-2 px-5 pb-1 pt-3.5">
        {CHIPS.map((c) => {
          const on = c.value === chip;
          return (
            <button
              key={c.value}
              type="button"
              aria-pressed={on}
              onClick={() => setChip(c.value)}
              className={cx(
                "min-h-9 cursor-pointer rounded-full border px-3 text-[13px] font-semibold transition",
                on ? "border-accent bg-accent text-on-accent" : "border-border bg-surface text-text hover:bg-sunken"
              )}
            >
              {c.label}
            </button>
          );
        })}
      </div>
      <ol className="m-0 grow list-none px-5 py-3">
        {slice.length === 0 && (
          <li className="py-6 text-center text-sm text-muted">Gösterilecek olay yok</li>
        )}
        {slice.map((e, i) => (
          <li key={e.key} className="relative flex gap-3.5 pb-4">
            <span className="relative flex w-3.5 shrink-0 flex-col items-center">
              <span className={cx("mt-1 size-3 rounded-full ring-[3px]", e.dot, e.halo)} />
              {i < slice.length - 1 && <span className="-mb-4 mt-1.5 w-0.5 grow bg-border" />}
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-muted tabular-nums">
                {formatDate(e.t)} {formatClock(e.t)}
              </span>
              <span className="block text-sm font-semibold">{e.title}</span>
              <span className="block break-words text-[13px] text-muted tabular-nums">{e.detail}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm text-muted">
        <span>
          {filtered.length === 0 ? "Olay yok" : `${slice.length} / ${filtered.length} olay`}
        </span>
        {shown < filtered.length && (
          <Button onClick={() => setShown((s) => s + PAGE_SIZE * 2)}>Daha eski olaylar →</Button>
        )}
      </div>
    </Card>
  );
}

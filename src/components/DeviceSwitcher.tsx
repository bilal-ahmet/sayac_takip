"use client";

import { useEffect, useId, useRef, useState } from "react";
import { isOnline, useDevices } from "./DeviceProvider";
import { useNow } from "@/hooks/useNow";
import { IconChevronDown, IconSearch } from "./ui/icons";
import { cx } from "./ui";

// Başlıktaki aranabilir cihaz seçici (combobox). Kimlik veya isimle süzer.
export default function DeviceSwitcher() {
  const { devices, selected, selectedDevice, selectDevice, loaded } = useDevices();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const q = query.trim().toLocaleLowerCase("tr-TR");
  const filtered = q
    ? devices.filter(
        (d) =>
          d.device_id.toLocaleLowerCase("tr-TR").includes(q) ||
          (d.name ?? "").toLocaleLowerCase("tr-TR").includes(q)
      )
    : devices;

  // Dışarı tıklayınca kapan.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function openMenu() {
    setQuery("");
    setActive(Math.max(0, devices.findIndex((d) => d.device_id === selected)));
    setOpen(true);
    // Popover çizildikten sonra arama alanına odaklan.
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function pick(id: string) {
    selectDevice(id);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const d = filtered[active];
      if (d) pick(d.device_id);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openMenu())}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex min-h-11 max-w-full cursor-pointer items-center gap-2.5 rounded-[10px] border border-border bg-sunken px-3 py-1.5 text-left text-text transition hover:border-border-strong"
      >
        <IconSearch className="shrink-0" />
        <span className="min-w-0">
          <span className="block text-xs text-muted">
            Seçili cihaz — değiştirmek için arayın
          </span>
          <span className="block truncate font-semibold tabular-nums">
            {selected
              ? selectedDevice?.name
                ? `${selectedDevice.name} · ${selected}`
                : selected
              : loaded
                ? "Cihaz yok"
                : "Yükleniyor…"}
          </span>
        </span>
        <IconChevronDown size={16} className="shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-30 mt-2 w-[min(360px,calc(100vw-32px))] rounded-xl border border-border bg-surface p-2 shadow-pop">
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={filtered[active] ? `${listId}-${active}` : undefined}
            placeholder="Kimlik veya isim yazın…"
            className="mb-2 min-h-11 w-full rounded-lg border border-border-strong bg-sunken px-3 text-[15px] text-text focus:border-accent focus:outline-none"
          />
          <ul id={listId} role="listbox" className="m-0 max-h-72 list-none overflow-y-auto p-0">
            {filtered.length === 0 && (
              <li className="px-3 py-3 text-sm text-muted">Eşleşen cihaz yok</li>
            )}
            {filtered.map((d, i) => {
              const on = isOnline(d, now);
              return (
                <li
                  key={d.device_id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={d.device_id === selected}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(d.device_id)}
                  className={cx(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2",
                    i === active && "bg-sunken",
                    d.device_id === selected && "font-semibold"
                  )}
                >
                  <span
                    className={cx("size-2 shrink-0 rounded-full", on ? "bg-green" : "bg-border-strong")}
                    title={on ? "Çevrimiçi" : "Çevrimdışı"}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate tabular-nums">{d.device_id}</span>
                    {d.name && <span className="block truncate text-[13px] text-muted">{d.name}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted tabular-nums">
                    {d.reading_count.toLocaleString("tr-TR")} okuma
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

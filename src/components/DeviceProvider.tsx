"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { DeviceWithStats } from "@/types";

export const REFRESH_MS = 5_000;
// Okuma bu kadar saniyeden yeniyse cihaz "çevrimiçi" sayılır
// (api/devices/health ONLINE_WINDOW_SEC ile aynı).
export const ONLINE_WINDOW_SEC = 120;

interface DeviceContextValue {
  devices: DeviceWithStats[];
  loaded: boolean;
  selected: string | null;
  selectedDevice: DeviceWithStats | undefined;
  selectDevice: (id: string | null) => void;
  reloadDevices: () => Promise<void>;
  error: string | null;
  // URL'ye seçili cihazı ekleyerek link üretir (sekmeler arası taşınsın diye).
  hrefFor: (pathname: string) => string;
}

const DeviceContext = createContext<DeviceContextValue | null>(null);

export function useDevices(): DeviceContextValue {
  const ctx = useContext(DeviceContext);
  if (!ctx) throw new Error("useDevices DeviceProvider içinde kullanılmalı");
  return ctx;
}

// Cihazın son görülme anı (unix sn): son okuma veya MQTT presence'ından yenisi.
export function lastSeenUnix(d: DeviceWithStats | undefined): number | null {
  if (!d) return null;
  const a = d.last_timestamp_unix;
  const b = d.last_seen_at ? Math.floor(new Date(d.last_seen_at).getTime() / 1000) : null;
  if (a == null) return b;
  if (b == null) return a;
  return Math.max(a, b);
}

export function isOnline(d: DeviceWithStats | undefined, now: number): boolean {
  if (!d) return false;
  if (d.online) return true;
  const seen = lastSeenUnix(d);
  return seen != null && now > 0 && now - seen <= ONLINE_WINDOW_SEC;
}

// Seçili cihaz URL'de (?cihaz=ID) yaşar: sekmeler arası taşınır, link paylaşılabilir,
// geri tuşu önceki cihaza döner. Cihaz listesi 5 sn'de bir tazelenir (başlıktaki
// "son veri N sn önce" ve çevrimiçi durumu için).
export default function DeviceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlDevice = searchParams.get("cihaz");

  const [devices, setDevices] = useState<DeviceWithStats[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reloadDevices = useCallback(async () => {
    try {
      const res = await fetch("/api/devices");
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Cihazlar yüklenemedi");
      setDevices(json.devices);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bilinmeyen hata");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    // setState fetch await'inden SONRA çalışır (senkron değil).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reloadDevices();
    const id = setInterval(reloadDevices, REFRESH_MS);
    return () => clearInterval(id);
  }, [reloadDevices]);

  // URL'deki cihaz listede yoksa (silinmiş/yanlış) ilk cihaza düş.
  const urlValid = urlDevice != null && devices.some((d) => d.device_id === urlDevice);
  // Liste yüklenmeden URL'deki değere güven (ilk boyamada yanlış cihaz görünmesin).
  const selected = !loaded
    ? urlDevice
    : urlValid
      ? urlDevice
      : (devices[0]?.device_id ?? null);

  const buildHref = useCallback(
    (path: string, id: string | null) => {
      const qs = new URLSearchParams(searchParams.toString());
      if (id) qs.set("cihaz", id);
      else qs.delete("cihaz");
      const s = qs.toString();
      return s ? `${path}?${s}` : path;
    },
    [searchParams]
  );

  // Geçersiz/eksik ?cihaz= → URL'yi düzelt (geçmişe kayıt eklemeden).
  useEffect(() => {
    if (!loaded) return;
    if (selected !== urlDevice) {
      router.replace(buildHref(pathname, selected), { scroll: false });
    }
  }, [loaded, selected, urlDevice, pathname, router, buildHref]);

  const selectDevice = useCallback(
    (id: string | null) => {
      if (id === selected) return;
      router.push(buildHref(pathname, id), { scroll: false });
    },
    [selected, router, buildHref, pathname]
  );

  const hrefFor = useCallback((path: string) => buildHref(path, selected), [buildHref, selected]);

  const selectedDevice = devices.find((d) => d.device_id === selected);

  const value = useMemo<DeviceContextValue>(
    () => ({
      devices,
      loaded,
      selected,
      selectedDevice,
      selectDevice,
      reloadDevices,
      error,
      hrefFor,
    }),
    [devices, loaded, selected, selectedDevice, selectDevice, reloadDevices, error, hrefFor]
  );

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
}

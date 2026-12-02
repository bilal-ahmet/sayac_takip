"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  DeviceCommand,
  InstallationPeriod,
  MeterReading,
  TimeRange,
} from "@/types";
import { downloadCSV, readingsToCSV } from "@/lib/utils";
import { REFRESH_MS } from "@/components/DeviceProvider";

// Zaman aralığı/filtre seçiliyken okuma listesine çekilen en fazla satır. Sunucudaki
// FILTER_CAP ile aynı; bu sayıya ulaşılırsa aralık kesilmiş demektir.
export const RANGE_LIMIT = 10_000;
export const LIVE_LIMIT = 200;

export type DeltaCol = "sayac" | "devir";

// Okuma listesinin uygulanmış filtresi. "Uygula"ya basılınca tek seferde değişir.
export interface ReadingsFilter {
  range: TimeRange;
  // Kopma sayılacak süre (sn). Yalnızca kopma tespiti için; sunucu sorgusunu
  // tek başına değiştirmez (onlyGaps ile birlikte filtre olur).
  timeoutSec: number;
  onlyGaps: boolean;
  deltaCol: DeltaCol;
  deltaThreshold: number; // 0 = kapalı
}

// Kopma eşiği (0 = kapalı). Cihaz okumaları en fazla ~180 sn arayla gönderiyor;
// 300 sn boyunca veri gelmezse kopma sayılır. 60 sn gibi düşük bir değer her okumayı
// kopma sayar ve canlı grafikte çizgiyi her noktada keser.
export const DEFAULT_TIMEOUT_SEC = 300;
export const DEFAULT_FILTER: ReadingsFilter = {
  range: { from: null, to: null },
  timeoutSec: DEFAULT_TIMEOUT_SEC,
  onlyGaps: false,
  deltaCol: "sayac",
  deltaThreshold: 0,
};

export function isFilterActive(f: ReadingsFilter): boolean {
  return (
    f.deltaThreshold > 0 ||
    (f.onlyGaps && f.timeoutSec > 0) ||
    f.range.from !== null ||
    f.range.to !== null
  );
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : "Bilinmeyen hata";
}

// İki ayrı veri:
//  - live: son 200 okuma, HER ZAMAN 5 sn'de bir tazelenir (özet kartları, canlı
//    grafik, kalibrasyon paneli). Liste filtresi bunu durdurmaz.
//  - filtered: liste filtresi aktifken sunucu tüm geçmişi tarar, eşleşenler bir kez
//    çekilir; poll yok (kullanıcı incelerken liste değişmesin).
// `readings` = listenin gösterdiği (filtre varsa filtered, yoksa live).
export function useReadings(
  deviceId: string | null,
  versionFilter: string | null,
  filter: ReadingsFilter
) {
  const [live, setLive] = useState<MeterReading[]>([]);
  const [filtered, setFiltered] = useState<MeterReading[]>([]);
  const [lastRefresh, setLastRefresh] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const filterActive = isFilterActive(filter);
  const { range, timeoutSec, onlyGaps, deltaCol, deltaThreshold } = filter;

  const loadLive = useCallback(async () => {
    if (!deviceId) return;
    try {
      const qs = new URLSearchParams({ device_id: deviceId, limit: String(LIVE_LIMIT) });
      if (versionFilter) qs.set("fw_version", versionFilter);
      const res = await fetch(`/api/readings?${qs.toString()}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Okumalar yüklenemedi");
      setLive(json.readings);
      setError(null);
      setLastRefresh(Math.floor(Date.now() / 1000));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [deviceId, versionFilter]);

  const loadFiltered = useCallback(async () => {
    if (!deviceId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ device_id: deviceId });
      if (deltaThreshold > 0) {
        qs.set("delta_col", deltaCol);
        qs.set("delta_threshold", String(deltaThreshold));
      }
      if (onlyGaps && timeoutSec > 0) {
        qs.set("only_gaps", "1");
        qs.set("timeout_sec", String(timeoutSec));
      }
      if (versionFilter) qs.set("fw_version", versionFilter);
      if (range.from !== null) qs.set("from", String(range.from));
      if (range.to !== null) qs.set("to", String(range.to));
      // Yalnızca aralık seçiliyse sunucu canlı dala düşer; varsayılan 200 yerine
      // aralığın tamamını (sınıra kadar) iste.
      qs.set("limit", String(RANGE_LIMIT));
      const res = await fetch(`/api/readings?${qs.toString()}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Okumalar yüklenemedi");
      setFiltered(json.readings);
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [deviceId, versionFilter, deltaCol, deltaThreshold, onlyGaps, timeoutSec, range.from, range.to]);

  useEffect(() => {
    if (!deviceId) return;
    // setState'ler fetch await'inden SONRA çalışır (senkron değil).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadLive();
    const id = setInterval(loadLive, REFRESH_MS);
    return () => clearInterval(id);
  }, [deviceId, loadLive]);

  useEffect(() => {
    if (!deviceId || !filterActive) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadFiltered();
  }, [deviceId, filterActive, loadFiltered]);

  const readings = filterActive ? filtered : live;
  const latest = live[0] ?? null;

  // CSV olarak indir. Canlı modda ekrandaki liste son 200 ile sınırlı, bu yüzden
  // all=1 ile TÜM geçmiş çekilir. Filtre modunda liste zaten tüm eşleşenleri içerir.
  const exportCSV = useCallback(
    async (periods: InstallationPeriod[]) => {
      if (!deviceId) return;
      setExporting(true);
      try {
        let rows = readings;
        if (!filterActive) {
          const qs = new URLSearchParams({ device_id: deviceId, all: "1" });
          if (versionFilter) qs.set("fw_version", versionFilter);
          const res = await fetch(`/api/readings?${qs.toString()}`);
          const json = await res.json();
          if (!json.success) throw new Error(json.error ?? "Dışa aktarılamadı");
          rows = json.readings;
        }
        if (rows.length === 0) return;
        downloadCSV(`okumalar-${deviceId}.csv`, readingsToCSV(rows, periods));
        setError(null);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setExporting(false);
      }
    },
    [deviceId, filterActive, readings, versionFilter]
  );

  return {
    readings,
    live,
    latest,
    lastRefresh,
    loading,
    error,
    filterActive,
    exporting,
    exportCSV,
  };
}

// Seçili cihazın kalibrasyon/konfig komut geçmişi; 5 sn'de bir tazelenir
// (applied/failed durumu otomatik güncellensin diye).
export function useCommands(deviceId: string | null) {
  const [commands, setCommands] = useState<DeviceCommand[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!deviceId) return;
    try {
      const res = await fetch(`/api/commands?device_id=${encodeURIComponent(deviceId)}&all=1`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Komutlar yüklenemedi");
      setCommands(json.commands);
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, [deviceId]);

  useEffect(() => {
    if (!deviceId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
    const id = setInterval(reload, REFRESH_MS);
    return () => clearInterval(id);
  }, [deviceId, reload]);

  return { commands, error, reload };
}

// Cihaz başına seyrek değişen veriler: okumalarda geçen firmware sürümleri
// (filtre listesi) ve kurulum dönemleri (grafikteki sınır işaretleri + CSV seri no).
// Poll EDİLMEZ — envanter yalnızca biri form gönderince değişir.
export function useDeviceMeta(deviceId: string | null) {
  const [versions, setVersions] = useState<string[]>([]);
  const [periods, setPeriods] = useState<InstallationPeriod[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!deviceId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/readings?device_id=${encodeURIComponent(deviceId)}&versions=1`
        );
        const json = await res.json();
        if (!json.success) throw new Error(json.error ?? "Sürümler yüklenemedi");
        if (!cancelled) setVersions(json.versions);
      } catch (e) {
        if (!cancelled) setError(errMsg(e));
      }
    })();
    (async () => {
      try {
        const res = await fetch(
          `/api/registry/periods?device_id=${encodeURIComponent(deviceId)}`
        );
        const json = await res.json();
        // Envanter opsiyoneldir: kaydı olmayan cihaz için hata gösterme.
        if (json.success && !cancelled) setPeriods(json.periods);
      } catch {
        // Envanter yoksa grafik işaretsiz çalışır.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  return { versions, periods, error };
}

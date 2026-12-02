"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  DeviceWithStats,
  MeterReading,
  DeviceCommand,
  InstallationPeriod,
  ChartPoint,
  TimeRange,
} from "@/types";
import {
  formatTimestamp,
  computeGaps,
  readingsToCSV,
  downloadCSV,
} from "@/lib/utils";
import DeviceSelector from "@/components/DeviceSelector";
import VersionFilter from "@/components/VersionFilter";
import StatsCard from "@/components/StatsCard";
import DeltaChart from "@/components/DeltaChart";
import ReadingsTable from "@/components/ReadingsTable";
import TimelineView from "@/components/TimelineView";
import ReadingsFilters, { type DeltaCol } from "@/components/ReadingsFilters";
import GapReport from "@/components/GapReport";
import DeviceConfigPanel from "@/components/DeviceConfigPanel";
import DeviceHealthPanel from "@/components/DeviceHealthPanel";
import DeviceAdmin from "@/components/DeviceAdmin";
import DeviceRegistryPanel from "@/components/DeviceRegistryPanel";
import DateRangeInput from "@/components/DateRangeInput";

const REFRESH_MS = 5_000;
// Zaman aralığı seçiliyken okuma listesine çekilen en fazla satır. Sunucudaki
// FILTER_CAP ile aynı; bu sayıya ulaşılırsa aralık kesilmiş demektir.
const RANGE_LIMIT = 10_000;
const NO_RANGE: TimeRange = { from: null, to: null };

// Ana görünüm sekmeleri: okuma/analiz paneli · cihaz sağlığı · kurulum envanteri.
type View = "dashboard" | "health" | "registry";

export default function Home() {
  const [devices, setDevices] = useState<DeviceWithStats[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  // Aktif sekme (varsayılan: dashboard).
  const [view, setView] = useState<View>("dashboard");
  // Firmware versiyon filtresi (null = tümü). Seçili cihazın okumalarını versiyona
  // göre süzer (cihazı değiştirmez); grafik/tablo/kartlar o versiyonu gösterir.
  const [versionFilter, setVersionFilter] = useState<string | null>(null);
  // Seçili cihazın okumalarında geçen benzersiz firmware sürümleri (dropdown için).
  const [deviceVersions, setDeviceVersions] = useState<string[]>([]);
  // Seçili cihazın kurulum dönemleri: grafikteki sınır çizgileri ve CSV'deki sayaç
  // seri no sütunu için. Cihaz değişiminde çekilir, POLL EDİLMEZ — envanter verisi
  // yalnızca biri form gönderince değişir.
  const [periods, setPeriods] = useState<InstallationPeriod[]>([]);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  // Seçili cihazın kalibrasyon/konfig komut geçmişi (panel için).
  const [commands, setCommands] = useState<DeviceCommand[]>([]);
  // Stat kartları için gerçek son okuma. Yalnızca canlı yüklemede güncellenir;
  // filtre modunda korunur (filtrelenmiş sonuçların en yenisi değil).
  const [latest, setLatest] = useState<MeterReading | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  // "Verileri Sıfırla" onay adımı: null → onay beklenmiyor, string → onay bekleniyor
  const [confirmReset, setConfirmReset] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  // "Cihazı Sil" onay adımı
  const [confirmDeleteDevice, setConfirmDeleteDevice] = useState<string | null>(null);
  const [deletingDevice, setDeletingDevice] = useState(false);
  // CSV dışa aktarım durumu
  const [exporting, setExporting] = useState(false);
  // Okumalar filtre/analiz state'leri
  const [deltaCol, setDeltaCol] = useState<DeltaCol>("sayac");
  const [deltaThreshold, setDeltaThreshold] = useState(0);
  const [timeoutSec, setTimeoutSec] = useState(0);
  const [onlyGaps, setOnlyGaps] = useState(false);
  // Okuma listesinin zaman aralığı.
  const [readingsRange, setReadingsRange] = useState<TimeRange>(NO_RANGE);
  const rangeActive = readingsRange.from !== null || readingsRange.to !== null;
  // Değişim grafiğinin KENDİ zaman aralığı (okuma listesinden bağımsız). Boşken
  // grafik eskisi gibi listedeki okumaları gösterir.
  const [chartRange, setChartRange] = useState<TimeRange>(NO_RANGE);
  const chartRangeActive = chartRange.from !== null || chartRange.to !== null;
  const [chartPoints, setChartPoints] = useState<ChartPoint[]>([]);
  const [chartBucketSec, setChartBucketSec] = useState(0);
  const [chartLoading, setChartLoading] = useState(false);

  // Filtre aktif mi? Aktifse: sunucu tüm geçmişi tarar + otomatik yenileme durur.
  const filterActive =
    deltaThreshold > 0 || (onlyGaps && timeoutSec > 0) || rangeActive;

  // Cihaz listesini çek.
  const loadDevices = useCallback(async () => {
    try {
      const res = await fetch("/api/devices");
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Cihazlar yüklenemedi");
      const list: DeviceWithStats[] = json.devices;
      setDevices(list);
      setError(null);
      // İlk yüklemede seçili cihaz yoksa ilkini seç.
      setSelected((cur) => cur ?? list[0]?.device_id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bilinmeyen hata");
    }
  }, []);

  // Seçili cihazın komut geçmişini çek (kalibrasyon/konfig paneli için).
  const loadCommands = useCallback(async (deviceId: string) => {
    try {
      const res = await fetch(
        `/api/commands?device_id=${encodeURIComponent(deviceId)}&all=1`
      );
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Komutlar yüklenemedi");
      setCommands(json.commands);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bilinmeyen hata");
    }
  }, []);

  // Seçili cihazın okumalarında geçen firmware sürümlerini çek (dropdown için).
  const loadVersions = useCallback(async (deviceId: string) => {
    try {
      const res = await fetch(
        `/api/readings?device_id=${encodeURIComponent(deviceId)}&versions=1`
      );
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Sürümler yüklenemedi");
      setDeviceVersions(json.versions);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bilinmeyen hata");
    }
  }, []);

  // Seçili cihazın kurulum dönemlerini çek (envanter kaydı varsa).
  const loadPeriods = useCallback(async (deviceId: string) => {
    try {
      const res = await fetch(
        `/api/registry/periods?device_id=${encodeURIComponent(deviceId)}`
      );
      const json = await res.json();
      // Envanter opsiyoneldir: kaydı olmayan cihaz için hata banner'ı gösterme.
      if (!json.success) return;
      setPeriods(json.periods);
    } catch {
      // Envanter yoksa grafik işaretsiz çalışmaya devam eder.
    }
  }, []);

  // Canlı mod: son 200 okumayı çek (filtre yokken, 5 sn'de bir).
  // versionFilter set ise sunucu okumaları o firmware sürümüne göre süzer.
  const loadLive = useCallback(
    async (deviceId: string) => {
      try {
        const qs = new URLSearchParams({ device_id: deviceId, limit: "200" });
        if (versionFilter) qs.set("fw_version", versionFilter);
        const res = await fetch(`/api/readings?${qs.toString()}`);
        const json = await res.json();
        if (!json.success) throw new Error(json.error ?? "Okumalar yüklenemedi");
        setReadings(json.readings);
        setLatest(json.readings[0] ?? null);
        setError(null);
        setLastRefresh(new Date());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Bilinmeyen hata");
      }
    },
    [versionFilter]
  );

  // Filtre modu: sunucuda tüm geçmişi tara, sadece eşleşenleri çek (poll yok).
  const loadFiltered = useCallback(
    async (deviceId: string) => {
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
        if (readingsRange.from !== null) qs.set("from", String(readingsRange.from));
        if (readingsRange.to !== null) qs.set("to", String(readingsRange.to));
        // Yalnızca aralık seçiliyse sunucu canlı dala düşer; varsayılan 200 yerine
        // aralığın tamamını (sınıra kadar) iste.
        qs.set("limit", String(RANGE_LIMIT));
        const res = await fetch(`/api/readings?${qs.toString()}`);
        const json = await res.json();
        if (!json.success) throw new Error(json.error ?? "Okumalar yüklenemedi");
        setReadings(json.readings);
        setError(null);
        setLastRefresh(new Date());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Bilinmeyen hata");
      }
    },
    [deltaCol, deltaThreshold, onlyGaps, timeoutSec, versionFilter, readingsRange]
  );

  // Grafik aralığı: sunucu gerekirse zaman dilimlerine toplar (en fazla ~1000 nokta).
  const loadChart = useCallback(
    async (deviceId: string, range: TimeRange) => {
      setChartLoading(true);
      try {
        const qs = new URLSearchParams({ device_id: deviceId });
        if (range.from !== null) qs.set("from", String(range.from));
        if (range.to !== null) qs.set("to", String(range.to));
        if (versionFilter) qs.set("fw_version", versionFilter);
        const res = await fetch(`/api/readings/chart?${qs.toString()}`);
        const json = await res.json();
        if (!json.success) throw new Error(json.error ?? "Grafik yüklenemedi");
        setChartPoints(json.points);
        setChartBucketSec(json.bucket_sec);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Bilinmeyen hata");
      } finally {
        setChartLoading(false);
      }
    },
    [versionFilter]
  );

  // İlk yükleme: cihazları çek. setState'ler fetch await'inden SONRA çalışır
  // (senkron değil), bu yüzden set-state-in-effect uyarısı burada geçerli değil.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDevices();
  }, [loadDevices]);

  // Seçili cihaz/filtre değişince yükle.
  //  - Filtre aktif: bir kez filtreli sorgu, otomatik yenileme YOK.
  //  - Filtre yok: canlı yükle + her 5 sn'de bir okuma ve cihazları yenile.
  useEffect(() => {
    if (!selected) return;
    if (filterActive) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadFiltered(selected);
      return;
    }
    loadLive(selected);
    const id = setInterval(() => {
      loadLive(selected);
      loadDevices();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [selected, filterActive, loadLive, loadFiltered, loadDevices]);

  // Grafik aralığı seçiliyse grafiği ayrıca yükle. Sabit bir geçmiş aralığı
  // gösterdiği için poll edilmez; cihaz/sürüm/aralık değişince yeniden çekilir.
  useEffect(() => {
    if (!selected || !chartRangeActive) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadChart(selected, chartRange);
  }, [selected, chartRange, chartRangeActive, loadChart]);

  // Komut geçmişi: seçili cihaz değişince yükle + 5 sn'de bir tazele
  // (filtre modunda da çalışır; applied/failed durumu otomatik güncellenir).
  useEffect(() => {
    if (!selected) return;
    // setState fetch await'inden SONRA çalışır (senkron değil) — uyarı geçersiz.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCommands(selected);
    const id = setInterval(() => loadCommands(selected), REFRESH_MS);
    return () => clearInterval(id);
  }, [selected, loadCommands]);

  // Seçili cihaz değişince o cihaza ait firmware sürüm listesini tazele.
  // (setState loadVersions içinde fetch await'inden SONRA çalışır — senkron değil.)
  useEffect(() => {
    if (!selected) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadVersions(selected);
    loadPeriods(selected);
  }, [selected, loadVersions, loadPeriods]);

  // Seçili cihazın tüm okumalarını sil.
  async function handleReset() {
    if (!selected) return;
    setResetting(true);
    setConfirmReset(null);
    try {
      const res = await fetch(
        `/api/readings?device_id=${encodeURIComponent(selected)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Silinemedi");
      setReadings([]);
      setLatest(null);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bilinmeyen hata");
    } finally {
      setResetting(false);
    }
  }

  // Seçili cihazı ve tüm okumalarını sil.
  async function handleDeleteDevice() {
    if (!selected) return;
    setDeletingDevice(true);
    setConfirmDeleteDevice(null);
    try {
      const res = await fetch(
        `/api/devices?device_id=${encodeURIComponent(selected)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Cihaz silinemedi");
      setReadings([]);
      setLatest(null);
      setDeviceVersions([]);
      setVersionFilter(null);
      setSelected(null); // loadDevices ardından yeni ilk cihazı seçer
      setError(null);
      await loadDevices();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bilinmeyen hata");
    } finally {
      setDeletingDevice(false);
    }
  }

  // Kopma tespiti (sunucudan gelen gap_sec'e göre, timeout aşanlar).
  const gaps = useMemo(
    () => computeGaps(readings, timeoutSec),
    [readings, timeoutSec]
  );
  // Düzelme okumasının id'si → boşluk (tabloda kopma/düzelme saatini yazmak için).
  const gapsById = useMemo(
    () => new Map(gaps.map((g) => [g.toId, g])),
    [gaps]
  );

  // Versiyon filtresi değişince yalnızca filtreyi güncelle; cihaz seçimi sabit
  // kalır. loadLive/loadFiltered versionFilter'a bağlı olduğundan okumalar
  // sunucudan yeniden çekilip grafik/tablo o versiyona göre süzülür.
  function handleVersionChange(v: string | null) {
    setVersionFilter(v);
  }

  // Seçili cihaz (toplam okuma sayısı ve firmware sürümü için).
  const selectedDevice = devices.find((d) => d.device_id === selected);
  const totalCount = selectedDevice?.reading_count ?? readings.length;

  // Okuma listesi/zaman çizelgesi sayfalamasını 1'e döndüren bağlam anahtarı.
  // Cihaz/sürüm/filtre değişince değişir; auto-refresh'te sabit kalır (aksi halde
  // kullanıcı önceki sayfalara bakarken 5 sn'de bir 1. sayfaya dönerdi).
  const listResetKey = `${selected ?? ""}|${versionFilter ?? ""}|${deltaCol}|${deltaThreshold}|${timeoutSec}|${onlyGaps}|${readingsRange.from}|${readingsRange.to}`;

  // Filtreleri temizle → filterActive false olur → effect canlı poll'ü sürdürür.
  function clearFilters() {
    setDeltaThreshold(0);
    setTimeoutSec(0);
    setOnlyGaps(false);
    setReadingsRange(NO_RANGE);
  }

  // CSV olarak indir. Canlı modda ekrandaki `readings` son 200 ile sınırlı,
  // bu yüzden all=1 ile TÜM geçmişi çekeriz. Filtre modunda `readings` zaten
  // tüm eşleşen kayıtları içerir (200 sınırı yok), olduğu gibi kullanılır.
  async function handleExportCSV() {
    if (!selected) return;
    setExporting(true);
    try {
      let rows = readings;
      if (!filterActive) {
        const qs = new URLSearchParams({ device_id: selected, all: "1" });
        if (versionFilter) qs.set("fw_version", versionFilter);
        const res = await fetch(`/api/readings?${qs.toString()}`);
        const json = await res.json();
        if (!json.success) throw new Error(json.error ?? "Dışa aktarılamadı");
        rows = json.readings;
      }
      if (rows.length === 0) return;
      downloadCSV(`okumalar-${selected}.csv`, readingsToCSV(rows, periods));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bilinmeyen hata");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              Sayaç Takip
            </h1>
            {/* Firmware sürümü: cihaz başına tek sabit gösterim (okuma tablosunda değil). */}
            {selectedDevice?.fw_version && (
              <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-mono text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                fw {selectedDevice.fw_version}
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-500">
            {filterActive
              ? "Filtre aktif · otomatik yenileme duraklatıldı"
              : lastRefresh
              ? `Son yenileme: ${lastRefresh.toLocaleTimeString(
                  "tr-TR"
                )} · 5 sn'de bir otomatik`
              : "Yükleniyor…"}
          </p>
        </div>
        <div className="flex items-end gap-3">
          {/* Firmware seçici yalnızca okuma panelinde: en üstte "Tüm veriler", altında
              cihazın okumalarında geçen sürümler (hiç sürüm yoksa yalnız "Tüm veriler"). */}
          {view === "dashboard" && (
            <VersionFilter
              versions={deviceVersions}
              selected={versionFilter}
              onSelect={handleVersionChange}
            />
          )}
          <DeviceSelector
            devices={devices}
            selected={selected}
            onSelect={(id) => {
              setSelected(id);
              setVersionFilter(null);
              setConfirmReset(null);
              setConfirmDeleteDevice(null);
              clearFilters();
            }}
          />
          <DeviceAdmin
            selectedDevice={selectedDevice}
            onChanged={async (createdId) => {
              await loadDevices();
              if (createdId) {
                setSelected(createdId);
                setVersionFilter(null);
                setConfirmReset(null);
                setConfirmDeleteDevice(null);
                clearFilters();
              }
            }}
          />
          {/* Sıfırlama butonu — iki adımlı onay (yalnızca okuma paneli) */}
          {view === "dashboard" && selected && (
            confirmReset === selected ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-500 whitespace-nowrap">Emin misin?</span>
                <button
                  onClick={handleReset}
                  disabled={resetting}
                  className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-50"
                >
                  {resetting ? "Siliniyor…" : "Evet, sil"}
                </button>
                <button
                  onClick={() => setConfirmReset(null)}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  İptal
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmReset(selected)}
                disabled={readings.length === 0}
                className="rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-medium text-red-600 shadow-sm transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900 dark:bg-zinc-900 dark:text-red-400 dark:hover:bg-red-950"
              >
                Verileri Sıfırla
              </button>
            )
          )}
          {/* Cihazı Sil butonu — iki adımlı onay (yalnızca okuma paneli) */}
          {view === "dashboard" && selected && (
            confirmDeleteDevice === selected ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-500 whitespace-nowrap">
                  Cihaz silinsin mi?
                </span>
                <button
                  onClick={handleDeleteDevice}
                  disabled={deletingDevice}
                  className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-50"
                >
                  {deletingDevice ? "Siliniyor…" : "Evet, sil"}
                </button>
                <button
                  onClick={() => setConfirmDeleteDevice(null)}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  İptal
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmDeleteDevice(selected)}
                className="rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-medium text-red-600 shadow-sm transition hover:bg-red-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-400 dark:hover:bg-red-950"
              >
                Cihazı Sil
              </button>
            )
          )}
        </div>
      </header>

      {/* Sekme çubuğu: Okuma Paneli · Cihaz Sağlığı · Kurulum & İş Geçmişi */}
      <nav className="mb-6 flex gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {([
          { key: "dashboard", label: "Okuma Paneli" },
          { key: "health", label: "Cihaz Sağlığı" },
          { key: "registry", label: "Kurulum & İş Geçmişi" },
        ] as const).map((t) => (
          <button
            key={t.key}
            onClick={() => setView(t.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition ${
              view === t.key
                ? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                : "border-transparent text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {error && (
        <div className="mb-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Üç sekme, üç ayrı koşul. İç içe ternary okunmaz hale gelirdi. */}
      {view === "health" &&
        (selected ? (
          <DeviceHealthPanel deviceId={selected} />
        ) : (
          <p className="text-sm text-zinc-400">Cihaz seçin.</p>
        ))}

      {view === "registry" && (
        <DeviceRegistryPanel
          deviceId={selected}
          onSelectDevice={(id) => {
            setSelected(id);
            setVersionFilter(null);
            setConfirmReset(null);
            setConfirmDeleteDevice(null);
            clearFilters();
          }}
          onDevicesChanged={loadDevices}
        />
      )}

      {view === "dashboard" && (
      <>
      {/* Özet kartlar */}
      <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatsCard
          label="Son Okuma Zamanı"
          value={latest ? formatTimestamp(latest.timestamp_unix) : "—"}
          subtitle={
            latest?.time_synced === false ? "⚠ sunucu saati" : undefined
          }
        />
        <StatsCard
          label="Sayaç Değeri"
          value={latest ? String(latest.sayac) : "—"}
        />
        <StatsCard label="Devir" value={latest ? String(latest.devir) : "—"} />
        <StatsCard
          label="Toplam Sayaç Değeri"
          value={latest?.toplam != null ? String(latest.toplam) : "—"}
          subtitle={latest ? `Başlangıç: ${latest.baslangic}` : undefined}
        />
      </section>

      {/* Grafik */}
      <section className="mb-6">
        <DeltaChart
          points={chartRangeActive ? chartPoints : readings}
          bucketSec={chartRangeActive ? chartBucketSec : 0}
          periods={periods}
          loading={chartRangeActive && chartLoading}
          emptyText={
            chartRangeActive ? "Bu aralıkta okuma yok" : "Grafik için veri yok"
          }
          toolbar={<DateRangeInput value={chartRange} onChange={setChartRange} />}
        />
      </section>

      {/* Okumalar: filtreler + tablo (sol) · zaman çizelgesi + kopma raporu (sağ) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <ReadingsFilters
            deltaCol={deltaCol}
            deltaThreshold={deltaThreshold}
            timeoutSec={timeoutSec}
            onlyGaps={onlyGaps}
            shownCount={readings.length}
            totalCount={totalCount}
            filterActive={filterActive}
            range={readingsRange}
            onRangeChange={setReadingsRange}
            truncated={filterActive && readings.length >= RANGE_LIMIT}
            onDeltaColChange={setDeltaCol}
            onDeltaThresholdChange={setDeltaThreshold}
            onTimeoutChange={setTimeoutSec}
            onOnlyGapsChange={setOnlyGaps}
            onClear={clearFilters}
            onExport={handleExportCSV}
            exporting={exporting}
          />
          <ReadingsTable
            readings={readings}
            gapsById={gapsById}
            resetKey={listResetKey}
          />
        </div>
        <div className="flex flex-col gap-6 lg:col-span-1">
          {selected && (
            <DeviceConfigPanel
              deviceId={selected}
              latest={latest}
              readings={readings}
              commands={commands}
              device={selectedDevice}
              onChanged={() => loadCommands(selected)}
            />
          )}
          <TimelineView readings={readings} resetKey={listResetKey} />
          <GapReport gaps={gaps} timeoutSec={timeoutSec} />
        </div>
      </section>
      </>
      )}
    </div>
  );
}

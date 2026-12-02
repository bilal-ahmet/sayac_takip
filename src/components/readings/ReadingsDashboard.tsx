"use client";

import { useMemo, useState } from "react";
import { useDevices } from "../DeviceProvider";
import { Button, Card, ErrorBanner, PageTitle, Pill } from "../ui";
import { IconDownload, IconList } from "../ui/icons";
import VersionFilter from "../VersionFilter";
import SummaryTiles from "./SummaryTiles";
import ChartCard from "./ChartCard";
import ReadingsFilters from "../ReadingsFilters";
import ReadingsTable from "../ReadingsTable";
import TimelineView from "../TimelineView";
import DeviceConfigPanel from "../DeviceConfigPanel";
import GapReport from "../GapReport";
import {
  DEFAULT_FILTER,
  LIVE_LIMIT,
  RANGE_LIMIT,
  useCommands,
  useDeviceMeta,
  useReadings,
  type ReadingsFilter,
} from "@/hooks/useReadings";
import { computeGaps, fmtNum } from "@/lib/utils";

// Okuma paneli. Sayfa bileşeni bunu seçili cihaza göre `key`ler: cihaz değişince
// filtreler, sürüm seçimi ve grafik ayarları sıfırdan başlar.
export default function ReadingsDashboard({ deviceId }: { deviceId: string }) {
  const { selectedDevice } = useDevices();
  // Firmware sürüm filtresi (null = tümü). Okumaları sürüme göre süzer.
  const [versionFilter, setVersionFilter] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReadingsFilter>(DEFAULT_FILTER);

  const { readings, live, latest, lastRefresh, loading, error, filterActive, exporting, exportCSV } =
    useReadings(deviceId, versionFilter, filter);
  const { commands, error: cmdError, reload: reloadCommands } = useCommands(deviceId);
  const { versions, periods, error: metaError } = useDeviceMeta(deviceId);

  // Kopma tespiti (sunucudan gelen gap_sec'e göre, timeout aşanlar).
  const gaps = useMemo(() => computeGaps(readings, filter.timeoutSec), [readings, filter.timeoutSec]);
  const gapsById = useMemo(() => new Map(gaps.map((g) => [g.toId, g])), [gaps]);

  // Liste/zaman çizelgesi sayfalamasını 1'e döndüren bağlam anahtarı. Auto-refresh'te
  // sabit kalır (aksi halde kullanıcı önceki sayfalara bakarken 5 sn'de bir 1'e dönerdi).
  const listResetKey = `${versionFilter ?? ""}|${JSON.stringify(filter)}`;

  const totalCount = selectedDevice?.reading_count ?? readings.length;
  const truncated = filterActive && readings.length >= RANGE_LIMIT;

  const err = error ?? cmdError ?? metaError;

  return (
    <>
      <PageTitle
        title="Okuma Paneli"
        description="Sayaçtan gelen okumaları, toplam endeksi ve veri kesintilerini bu sayfadan izleyin."
        actions={<VersionFilter versions={versions} selected={versionFilter} onSelect={setVersionFilter} />}
      />

      {err && <ErrorBanner>{err}</ErrorBanner>}

      <SummaryTiles latest={latest} readings={live} />

      <ChartCard
        deviceId={deviceId}
        versionFilter={versionFilter}
        live={live}
        lastRefresh={lastRefresh}
        periods={periods}
        timeoutSec={filter.timeoutSec}
      />

      <div className="flex flex-wrap items-stretch gap-6">
        <Card
          titleId="okumalar"
          title="Okumalar"
          subtitle={
            filterActive
              ? `Filtreye uyan ${fmtNum(readings.length)} kayıt · toplam ${fmtNum(totalCount)}`
              : `Toplam ${fmtNum(totalCount)} kayıt · en yeni ${fmtNum(Math.min(LIVE_LIMIT, readings.length))} kayıt gösteriliyor`
          }
          icon={<IconList />}
          className="flex-[999_1_600px]"
          actions={
            <>
              {filterActive && <Pill tone="orange">Filtre aktif · liste yenilenmiyor</Pill>}
              <Button onClick={() => exportCSV(periods)} disabled={readings.length === 0 || exporting}>
                <IconDownload size={16} />
                {exporting ? "İndiriliyor…" : "CSV indir"}
              </Button>
            </>
          }
        >
          <ReadingsFilters value={filter} onApply={setFilter} />
          {truncated && (
            // Liste en yeniden eskiye sıralı geldiği için kesilen kısım aralığın ESKİ ucudur.
            <p className="mx-5 mb-0 mt-3 text-[13px] font-medium text-orange">
              Aralıkta {fmtNum(readings.length)}&apos;den fazla okuma var; en yeni {fmtNum(readings.length)} gösteriliyor.
              Aralığı daraltın.
            </p>
          )}
          <ReadingsTable
            readings={readings}
            gapsById={gapsById}
            resetKey={listResetKey}
            loading={loading}
            emptyText={filterActive ? "Filtreye uyan okuma yok" : undefined}
          />
        </Card>

        <TimelineView
          readings={readings}
          commands={commands}
          gaps={gaps}
          timeoutSec={filter.timeoutSec}
          resetKey={listResetKey}
        />
      </div>

      <div className="flex flex-wrap items-stretch gap-6">
        <DeviceConfigPanel
          deviceId={deviceId}
          latest={latest}
          readings={live}
          commands={commands}
          device={selectedDevice}
          onChanged={reloadCommands}
        />
        <GapReport gaps={gaps} timeoutSec={filter.timeoutSec} readings={readings} />
      </div>
    </>
  );
}

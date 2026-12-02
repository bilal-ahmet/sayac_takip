"use client";

import { useCallback, useEffect, useState } from "react";
import { formatTimestamp, fmtNum, isoToUnix } from "@/lib/utils";
import PersonnelAdmin from "./PersonnelAdmin";
import InstallationForm from "./InstallationForm";
import WorkOrderForm from "./WorkOrderForm";
import DeviceManagement from "./DeviceManagement";
import { useDevices } from "./DeviceProvider";
import { Button, ErrorBanner, PageTitle, Panel, Pill, cx, type Tone } from "./ui";
import { IconSearch } from "./ui/icons";
import type {
  Person,
  RegistryResponse,
  RegistrySearchResponse,
  WorkOrderType,
} from "@/types";

// Envanter verisi yalnızca bu kullanıcı form gönderince değişir; sağlık panelinin
// aksine BİLEREK setInterval YOK. 5 saniyelik bir poll hem israf olur hem açık bir
// formu yazarken yeniden render ederdi. Tazeleme onCreated/onChanged ile.

const TYPE: Record<WorkOrderType, { label: string; tone: Tone }> = {
  kurulum: { label: "Kurulum", tone: "green" },
  ariza: { label: "Arıza", tone: "red" },
  kontrol: { label: "Kontrol", tone: "accent" },
  onarim: { label: "Onarım", tone: "orange" },
  sayac_degisimi: { label: "Sayaç değişimi", tone: "devir" },
  esp32_degisimi: { label: "ESP32 değişimi", tone: "devir" },
  sokum: { label: "Söküm", tone: "muted" },
};

const TONE_DOT: Record<Tone, string> = {
  green: "bg-green ring-green-soft",
  red: "bg-red ring-red-soft",
  accent: "bg-accent ring-accent-soft",
  orange: "bg-orange ring-orange-soft",
  devir: "bg-devir ring-devir-soft",
  muted: "bg-muted ring-chip",
};

const DAY_MS = 24 * 60 * 60 * 1000;

function fmt(iso: string | null): string {
  if (!iso) return "—";
  return formatTimestamp(isoToUnix(iso));
}

export default function DeviceRegistryPanel() {
  const { selected: deviceId, selectDevice, reloadDevices } = useDevices();
  const [data, setData] = useState<RegistryResponse | null>(null);
  // Yüklenen verinin ait olduğu cihaz: cihaz değişince eski cihazın kaydı bir an
  // bile yeni cihazınmış gibi görünmesin (yeniden yüklemede formlar ise sökülmesin).
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [personnel, setPersonnel] = useState<Person[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<RegistrySearchResponse | null>(null);

  const loadPersonnel = useCallback(async () => {
    try {
      const res = await fetch("/api/registry/personnel?all=1");
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Personel yüklenemedi");
      setPersonnel(json.personnel);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    }
  }, []);

  const load = useCallback(async () => {
    if (!deviceId) {
      setData(null);
      return;
    }
    try {
      const res = await fetch(`/api/registry?device_id=${encodeURIComponent(deviceId)}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Envanter yüklenemedi");
      setData(json);
      setLoadedFor(deviceId);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    }
  }, [deviceId]);

  useEffect(() => {
    // setState fetch await'inden SONRA çalışır — set-state-in-effect uyarısı geçersiz.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPersonnel();
  }, [loadPersonnel]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setError(null);
    try {
      const res = await fetch(`/api/registry/search?q=${encodeURIComponent(query.trim())}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Arama başarısız");
      setResults(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setSearching(false);
    }
  }

  const activePersonnel = personnel.filter((p) => p.active);
  const fresh = data !== null && loadedFor === deviceId;
  const point = fresh ? data.point : null;
  const current = fresh ? data.current : null;

  return (
    <>
      <PageTitle
        title="Kurulum & İş Geçmişi"
        description="Sayacın nereye, kim tarafından ve hangi bilgilerle kurulduğunu kaydedin. Başka bir sayacı bulmak için arama yapın."
        actions={<PersonnelAdmin personnel={personnel} onChanged={loadPersonnel} />}
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Panel>
        <form role="search" onSubmit={handleSearch} className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 flex-[1_1_420px] flex-col gap-1.5 text-sm font-medium">
            Sayaç bul
            <span className="relative block">
              <IconSearch className="absolute left-3.5 top-[14px] text-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="MAC adresi veya seri numarası yazın — örn. 18:8B:0E:88:94:7C ya da SN-2024-0031"
                className="min-h-[46px] w-full rounded-[10px] border border-border-strong bg-sunken pl-[42px] pr-3.5 text-[15px] text-text focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
              />
            </span>
          </label>
          <Button type="submit" variant="primary" className="min-h-[46px] px-[22px]" disabled={searching || query.trim().length < 2}>
            {searching ? "Aranıyor…" : "Ara"}
          </Button>
        </form>

        {results && (
          <div className="mt-4 border-t border-border pt-3">
            {results.results.length === 0 && results.devices.length === 0 ? (
              <p className="m-0 text-sm text-muted">“{query}” için sonuç yok.</p>
            ) : (
              <ul className="m-0 flex max-h-72 list-none flex-col gap-1 overflow-y-auto p-0">
                {results.results.map((r) => (
                  <li key={r.installation_id}>
                    <button
                      type="button"
                      disabled={!r.device_id}
                      onClick={() => r.device_id && selectDevice(r.device_id)}
                      className={cx(
                        "flex w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition hover:bg-sunken disabled:cursor-default disabled:opacity-60",
                        r.device_id === deviceId && "bg-accent-soft"
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm">
                          <span className="font-mono font-semibold">{r.serial_no}</span>
                          <span className="text-muted"> ↔ {r.device_id ?? "cihaz yok"}</span>
                        </span>
                        <span className="block truncate text-[13px] text-muted">
                          {r.facility_code ? `${r.facility_code} · ` : ""}
                          {r.address}
                        </span>
                      </span>
                      <Pill tone={r.active ? "green" : "muted"}>{r.active ? "Aktif" : "Kapalı"}</Pill>
                    </button>
                  </li>
                ))}
                {results.devices.map((d) => (
                  <li key={d.device_id}>
                    <button
                      type="button"
                      onClick={() => selectDevice(d.device_id)}
                      className={cx(
                        "w-full cursor-pointer rounded-[10px] px-3 py-2.5 text-left transition hover:bg-sunken",
                        d.device_id === deviceId && "bg-accent-soft"
                      )}
                    >
                      <span className="block font-mono text-sm font-semibold">{d.device_id}</span>
                      <span className="block text-[13px] text-muted">Kayıtlı cihaz · henüz kurulum kaydı yok</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Panel>

      <div className="flex flex-wrap items-start gap-6">
        {!deviceId ? (
          <div className="min-w-0 flex-[999_1_600px] rounded-[14px] border border-dashed border-border bg-surface px-6 py-12 text-center text-muted">
            Cihaz seçin ya da yukarıdan MAC / seri numarası ile arayın.
          </div>
        ) : !fresh ? (
          <div className="min-w-0 flex-[999_1_600px] rounded-[14px] border border-border bg-surface px-6 py-12 text-center text-muted">
            Yükleniyor…
          </div>
        ) : !point ? (
          <InstallationForm
            key={deviceId}
            deviceId={deviceId}
            personnel={activePersonnel}
            onCreated={async (id) => {
              await reloadDevices();
              selectDevice(id);
              load();
            }}
          />
        ) : (
          <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-6">
            <Panel aria-labelledby="nokta" padded={false}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-5">
                <div className="min-w-0">
                  <h2 id="nokta" className="m-0 text-lg font-semibold">{point.address}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {point.facility_code ? `Tesisat ${point.facility_code} · ` : ""}
                    {point.meter_location ?? "Konum belirtilmemiş"}
                  </p>
                </div>
                <Pill tone={current ? "green" : "muted"} dot>
                  {current ? "Eşleşme aktif" : "Eşleşme yok"}
                </Pill>
              </div>
              <div className="grid grid-cols-1 gap-2.5 p-5 sm:grid-cols-2 lg:grid-cols-3">
                <Fact
                  label="Sayaç seri no"
                  value={current?.meter.serial_no}
                  mono
                  sub={
                    current?.meter.brand
                      ? `${current.meter.brand}${current.meter.model ? " " + current.meter.model : ""}`
                      : undefined
                  }
                />
                <Fact label="ESP32 MAC" value={current?.device_id} mono />
                <Fact
                  label="Başlangıç endeksi"
                  value={current?.initial_index != null ? fmtNum(current.initial_index) : null}
                />
                <Fact label="Mühür no" value={current?.seal_no} />
                <Fact
                  label="Darbe sabiti"
                  value={current?.meter.pulse_per_unit != null ? `${fmtNum(current.meter.pulse_per_unit)} imp/birim` : null}
                />
                <Fact
                  label="Kurulum tarihi"
                  value={current ? fmt(current.started_at) : null}
                  sub={current?.opened_by.performed_by_name}
                />
              </div>
            </Panel>

            <section aria-labelledby="yeni-is" className="min-w-0 rounded-[14px] border border-border bg-surface">
              <div className="border-b border-border px-6 py-5">
                <h2 id="yeni-is" className="m-0 text-lg font-semibold">Yeni iş kaydı</h2>
                <p className="mt-1 text-sm text-muted">
                  Arıza, kontrol, onarım ya da sayaç / ESP32 değişimi. Değişim ve söküm, eşleşmeyi değiştirir.
                </p>
              </div>
              <WorkOrderForm
                installationPointId={point.id}
                personnel={activePersonnel}
                onCreated={() => {
                  load();
                  reloadDevices();
                }}
              />
            </section>
          </div>
        )}

        <aside className="flex min-w-0 flex-[1_1_340px] flex-col gap-6">
          <Panel aria-labelledby="gecmis">
            <h2 id="gecmis" className="m-0 text-[17px] font-semibold">İş geçmişi</h2>
            <p className="mt-1 text-sm text-muted">
              Kurulum, bakım ve değişiklikler tarih sırasıyla burada listelenir.
            </p>
            {!fresh || !data || data.work_orders.length === 0 ? (
              <div className="mt-3.5 rounded-[10px] border border-dashed border-border p-[18px] text-center text-sm text-muted">
                Henüz iş kaydı yok. İlk kayıt, kurulumu kaydettiğinizde oluşur.
              </div>
            ) : (
              <ol className="m-0 mt-3.5 max-h-[560px] list-none overflow-y-auto p-0">
                {data.work_orders.map((w, i) => {
                  // performed_at kullanıcı girer, created_at sunucu saatidir.
                  // Bir günden fazla ayrışıyorlarsa geri tarihleme görünür olsun.
                  const backdated =
                    Math.abs(new Date(w.created_at).getTime() - new Date(w.performed_at).getTime()) > DAY_MS;
                  const t = TYPE[w.type];
                  return (
                    <li key={w.id} className="relative flex gap-3.5 pb-4">
                      <span className="relative flex w-3.5 shrink-0 flex-col items-center">
                        <span className={cx("mt-1.5 size-3 rounded-full ring-[3px]", TONE_DOT[t.tone])} />
                        {i < data.work_orders.length - 1 && <span className="-mb-4 mt-1.5 w-0.5 grow bg-border" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Pill tone={t.tone} className="px-2.5 py-0.5 text-xs">{t.label}</Pill>
                          <span className="text-xs text-muted tabular-nums">{fmt(w.performed_at)}</span>
                        </div>
                        <div className="mt-1 text-sm font-semibold">{w.performed_by_name}</div>
                        {(w.reason || w.work_done) && (
                          <div className="text-[13px] text-muted">
                            {[w.reason, w.work_done].filter(Boolean).join(" — ")}
                          </div>
                        )}
                        {w.new_meter_serial && (
                          <div className="font-mono text-[13px] text-muted">
                            Sayaç: {w.old_meter_serial ?? "—"} → {w.new_meter_serial}
                          </div>
                        )}
                        {w.new_mac && (
                          <div className="font-mono text-[13px] text-muted">
                            ESP32: {w.old_mac ?? "—"} → {w.new_mac}
                          </div>
                        )}
                        {backdated && (
                          <div className="text-[13px] font-medium text-orange">
                            Geriye dönük girildi ({fmt(w.created_at)})
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>

          <Panel aria-labelledby="ipucu">
            <h2 id="ipucu" className="m-0 text-[17px] font-semibold">Kurulum ipuçları</h2>
            <ol className="mb-0 mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm text-muted">
              <li>Başlangıç endeksini kurulumdan hemen önce sayacın üzerinden okuyun.</li>
              <li>Darbe sabiti yanlış girilirse toplam tüketim hatalı hesaplanır.</li>
              <li>Kayıttan sonra “Okumalar” sekmesinde ilk verinin geldiğini kontrol edin.</li>
            </ol>
          </Panel>

          <DeviceManagement />
        </aside>
      </div>
    </>
  );
}

function Fact({
  label,
  value,
  sub,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  sub?: string;
  mono?: boolean;
}) {
  return (
    <div className={cx("min-w-0 rounded-[10px] border border-border p-3", value == null && "border-dashed")}>
      <div className="text-[13px] text-muted">{label}</div>
      <div className={cx("truncate text-[17px] font-bold", mono && "font-mono", value == null && "text-muted")}>
        {value ?? "—"}
      </div>
      {sub && <div className="truncate text-xs text-muted">{sub}</div>}
    </div>
  );
}

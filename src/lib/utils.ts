import type {
  IncomingReading,
  MeterReading,
  Gap,
  InstallationPeriod,
} from "@/types";

// Unix timestamp (saniye) → Türkiye saati (Europe/Istanbul), tr-TR biçimi.
export function formatTimestamp(unix: number): string {
  return new Date(unix * 1000).toLocaleString("tr-TR", {
    timeZone: "Europe/Istanbul",
  });
}

// Yalnızca saat: "22:13:27" (Türkiye saati).
export function formatClock(unix: number): string {
  return new Date(unix * 1000).toLocaleTimeString("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// Saat:dakika: "22:13" (Türkiye saati) — eksen etiketleri için.
export function formatHourMinute(unix: number): string {
  return new Date(unix * 1000).toLocaleTimeString("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Yalnızca tarih: "01.12.2026" (Türkiye saati).
export function formatDate(unix: number): string {
  return new Date(unix * 1000).toLocaleDateString("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

// ISO zaman damgası → unix saniye.
export function isoToUnix(iso: string): number {
  return Math.floor(new Date(iso).getTime() / 1000);
}

// Sayı → tr-TR binlik ayraçlı metin ("894.473"). null/undefined → "—".
export function fmtNum(n: number | null | undefined): string {
  return n == null ? "—" : n.toLocaleString("tr-TR");
}

// Geçen süre → "6 sn önce", "3 dk önce", "2 sa önce", "4 gün önce".
export function formatAgo(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} sn önce`;
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
  return `${Math.floor(s / 86400)} gün önce`;
}

// <input type="datetime-local"> değeri ("2026-11-26T14:30") → unix saniye.
// Değer TÜRKİYE SAATİ olarak yorumlanır, tarayıcının saat dilimi olarak değil:
// ekrandaki tüm saatler Europe/Istanbul'da gösteriliyor, giriş de aynı dilimde
// olmalı. Türkiye 2016'dan beri sabit UTC+3 (yaz saati yok), ofset sabit yazılabilir.
export function istanbulInputToUnix(value: string): number | null {
  if (!value) return null;
  const withSeconds = value.length === 16 ? `${value}:00` : value;
  const ms = Date.parse(`${withSeconds}+03:00`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

// unix saniye → datetime-local değeri ("2026-11-26T14:30"), Türkiye saatiyle.
export function unixToIstanbulInput(unix: number): string {
  return new Date((unix + 3 * 3600) * 1000).toISOString().slice(0, 16);
}

// Delta değerine göre renk sınıfı (tema token'ları): pozitif yeşil, negatif kırmızı, 0/null nötr.
export function deltaColorClass(delta: number | null | undefined): string {
  if (delta == null || delta === 0) return "text-muted";
  return delta > 0 ? "text-green" : "text-red";
}

// Okunabilir delta gösterimi (+5 / -3 / —).
export function formatDelta(delta: number | null | undefined): string {
  if (delta == null) return "—";
  return delta > 0 ? `+${delta}` : `${delta}`;
}

// Gelen gövdeden device_id'yi normalize et: "Device Id" (boşluklu) veya device_id.
export function normalizeDeviceId(
  body: IncomingReading
): string | undefined {
  const raw = body["Device Id"] ?? body.device_id;
  return typeof raw === "string" ? raw.trim() : undefined;
}

// MAC adresini tek biçime indirger: ayraçsız, büyük harf.
// Telemetri "188B0E88947C" gönderir, cihazın yerel ekranı "18:8B:0E:88:94:7C"
// gösterebilir; merkez ikisini aynı kimlik saymalı.
//
// Yalnızca ÜÇ KESİN MAC biçiminden birine uyan girdiler dönüştürülür; uymayan her
// şey trim'lenmiş haliyle aynen döner. Bu bilinçli: "12 hex + isteğe bağlı ayraç"
// gibi gevşek bir kural "18:8B0E-88947C" gibi bozuk girdileri de kabul ederdi, ve
// koşulsuz büyük-harfe-çevirme SMOKE01 / TEST-01 gibi MAC olmayan cihaz id'lerini
// bozardı.
const MAC_FORMATS = [
  /^[0-9A-Fa-f]{12}$/, //                        188B0E88947C
  /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/, //  18:8B:0E:88:94:7C · 18-8B-...
  /^([0-9A-Fa-f]{4}\.){2}[0-9A-Fa-f]{4}$/, //    188b.0e88.947c
];

export function canonicalizeDeviceId(raw: string): string {
  const s = raw.trim();
  if (!MAC_FORMATS.some((re) => re.test(s))) return s;
  return s.replace(/[:.-]/g, "").toUpperCase();
}

// Sayaç seri numarasını tek biçime indirger. serial_no UNIQUE olduğu için yazarken
// de ararken de aynı dönüşümden geçmeli, aksi halde "abc123" ile "ABC123" iki ayrı
// sayaç olur.
export function canonicalizeSerial(raw: string): string {
  return raw.trim().toUpperCase();
}

// RSSI (dBm) → insan-okunur sinyal kalitesi etiketi ve renk sınıfı.
// Cihaz signal_quality (0-100) göndermezse RSSI'dan kaba bir etiket türetmek için.
export function rssiQuality(rssi: number | null | undefined): {
  label: string;
  colorClass: string;
} {
  if (rssi == null) return { label: "—", colorClass: "text-muted" };
  if (rssi >= -60) return { label: "Mükemmel", colorClass: "text-green" };
  if (rssi >= -70) return { label: "İyi", colorClass: "text-green" };
  if (rssi >= -80) return { label: "Orta", colorClass: "text-text" };
  if (rssi >= -90) return { label: "Zayıf", colorClass: "text-orange" };
  return { label: "Çok zayıf", colorClass: "text-red" };
}

// Saniyeyi okunabilir süreye çevir: "2 sa 5 dk", "3 dk 20 sn", "45 sn".
export function formatDuration(seconds: number): string {
  const s = Math.abs(Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h} sa`);
  if (m > 0) parts.push(`${m} dk`);
  if (sec > 0 && h === 0) parts.push(`${sec} sn`);
  return parts.length > 0 ? parts.join(" ") : "0 sn";
}

// timeoutSec'i aşan boşlukları bul. Boşluk bilgisi sunucudan gelen gap_sec
// alanından okunur (LAG ile hesaplanır): gap_sec = bu okumanın bir önceki
// kronolojik okumaya saniye uzaklığı. En eski satırda gap_sec null'dur.
export function computeGaps(
  readings: MeterReading[],
  timeoutSec: number
): Gap[] {
  if (!timeoutSec || timeoutSec <= 0) return [];
  const gaps: Gap[] = [];
  for (const r of readings) {
    const gapSeconds = r.gap_sec;
    if (gapSeconds != null && gapSeconds > timeoutSec) {
      gaps.push({
        toId: r.id,
        fromTs: r.timestamp_unix - gapSeconds,
        toTs: r.timestamp_unix,
        gapSeconds,
      });
    }
  }
  return gaps;
}

// Okumaları CSV string'e çevir (başlık + satırlar).
export function readingsToCSV(
  readings: MeterReading[],
  periods: InstallationPeriod[] = []
): string {
  const headers = [
    "Zaman",
    "timestamp_unix",
    "sayac",
    "devir",
    "baslangic",
    "toplam",
    "period",
    "threshold_y",
    "mid_y",
    "sayac_delta",
    "devir_delta",
    "time_synced",
    // Okumanin hangi fiziksel sayaca ait oldugu. Kurulum kaydi yoksa bos kalir.
    // Sayac degisiminden sonraki okumalar oncekilerle karsilastirilamayacagi icin
    // disa aktarimda bu sutun olmadan veri yaniltici olur.
    "sayac_seri_no",
  ];
  // Türkçe yerel ayarlı Excel sütun ayırıcı olarak noktalı virgül bekler.
  const SEP = ";";
  const escape = (v: string | number | null): string => {
    const s = v == null ? "" : String(v);
    // Ayırıcı, çift tırnak veya yeni satır içeriyorsa tırnakla.
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = readings.map((r) =>
    [
      formatTimestamp(r.timestamp_unix),
      r.timestamp_unix,
      r.sayac,
      r.devir,
      r.baslangic,
      r.toplam,
      r.period,
      r.threshold_y,
      r.mid_y,
      r.sayac_delta,
      r.devir_delta,
      r.time_synced === false ? 0 : 1,
      meterSerialAt(periods, r.recorded_at),
    ]
      .map(escape)
      .join(SEP)
  );
  // "sep=;" satırı, Excel'in ayırıcıyı otomatik tanımasını sağlar.
  return [`sep=${SEP}`, headers.join(SEP), ...lines].join("\n");
}

// CSV string'i tarayıcıda indir. Excel'de Türkçe için UTF-8 BOM eklenir.
export function downloadCSV(filename: string, csv: string): void {
  const blob = new Blob(["﻿" + csv], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Bir okumanın hangi sayaca ait olduğunu kurulum dönemlerinden bul.
//
// recorded_at (SUNUCU saati) kullanılır, timestamp_unix DEĞİL: ikincisi cihazdan
// gelir ve time_synced false iken sunucu saatiyle ikame edilir, yani 1970'e düşüp
// her aralığın dışında kalabilir.
//
// Dönem yoksa (envanter kaydı girilmemiş cihaz) null döner — bu beklenen durum.
export function meterSerialAt(
  periods: InstallationPeriod[],
  recordedAt: string
): string | null {
  const t = new Date(recordedAt).getTime();
  for (const p of periods) {
    const from = new Date(p.started_at).getTime();
    const to = p.ended_at ? new Date(p.ended_at).getTime() : Infinity;
    // Üst sınır dışlayıcı: kapanan dönemin ended_at'i ile açılan dönemin
    // started_at'i AYNI değer, yani sınır anındaki okuma YENİ döneme ait olmalı.
    if (t >= from && t < to) return p.serial_no;
  }
  return null;
}

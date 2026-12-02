import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import type { ChartPoint } from "@/types";

// Grafikte gösterilecek en fazla nokta. Aralıktaki okuma sayısı bunu aşarsa
// okumalar eşit genişlikte zaman dilimlerine toplanır.
//
// Neden sunucuda: 5 sn'lik okuma aralığında bir ay ~500 bin, bir yıl ~6 milyon
// satır demek. Ham satırları göndermek hem egress'i patlatır hem de Recharts'ı
// kilitler; LIMIT ile kesmek ise aralığın yalnızca bir ucunu gösterip geri
// kalanını SESSİZCE yok sayardı.
const MAX_POINTS = 1000;

// Sabit dilim (?bucket_sec=) için izin verilen aralık: 1 dk … 1 gün.
const MIN_FIXED_BUCKET = 60;
const MAX_FIXED_BUCKET = 86_400;

// GET /api/readings/chart?device_id=...&from=...&to=...&fw_version=...
//   → { success, points: ChartPoint[], bucket_sec, total }
// bucket_sec = 0 → her nokta tek bir okuma (ham delta).
// bucket_sec > 0 → her nokta o dilimdeki deltaların TOPLAMI; timestamp_unix dilim başı.
//
// Opsiyonel sabit dilim (tüketim çubuk grafiği için):
//   &bucket_sec=3600 → nokta sayısından bağımsız olarak bu genişlikte, EPOCH'a
//     hizalı dilimler (3600 → tam saat başları; Türkiye sabit UTC+3 olduğu için
//     yerel saat başına da denk gelir). Boş dilimler dönmez.
//   &gap_sec=60 → her dilim için gap_total_sec: dilimdeki okumaların bir önceki
//     okumaya uzaklığı bu eşiği aşanlarının toplamı (kopma süresi). Boşluk, verinin
//     tekrar geldiği okumanın dilimine yazılır. LAG yalnızca seçilen aralık içinde
//     hesaplanır (GET /api/readings ile aynı yöntem): aralığın ilk okumasının
//     öncesi bilinmez.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const deviceId = params.get("device_id");
  if (!deviceId) {
    return NextResponse.json(
      { success: false, error: "device_id zorunlu" },
      { status: 400 }
    );
  }

  const fromRaw = params.get("from");
  const toRaw = params.get("to");
  const from = fromRaw ? Number(fromRaw) : null;
  const to = toRaw ? Number(toRaw) : null;
  if (
    (from !== null && !Number.isFinite(from)) ||
    (to !== null && !Number.isFinite(to))
  ) {
    return NextResponse.json(
      { success: false, error: "from/to unix saniye olmalı" },
      { status: 400 }
    );
  }
  if (from !== null && to !== null && from > to) {
    return NextResponse.json(
      { success: false, error: "Başlangıç bitişten sonra olamaz" },
      { status: 400 }
    );
  }

  const values: (string | number)[] = [deviceId];
  let where = "device_id = $1";
  if (from !== null) {
    values.push(from);
    where += ` AND timestamp_unix >= $${values.length}`;
  }
  if (to !== null) {
    values.push(to);
    where += ` AND timestamp_unix <= $${values.length}`;
  }
  const fwVersion = params.get("fw_version");
  if (fwVersion) {
    values.push(fwVersion);
    where += ` AND fw_version = $${values.length}`;
  }

  const fixedRaw = params.get("bucket_sec");
  if (fixedRaw !== null) {
    const fixed = Number(fixedRaw);
    const gapRaw = params.get("gap_sec");
    const gapThreshold = gapRaw === null ? 0 : Number(gapRaw);
    if (
      !Number.isInteger(fixed) ||
      fixed < MIN_FIXED_BUCKET ||
      fixed > MAX_FIXED_BUCKET ||
      !Number.isFinite(gapThreshold) ||
      gapThreshold < 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "bucket_sec 60–86400 arası tamsayı, gap_sec sıfır veya pozitif olmalı",
        },
        { status: 400 }
      );
    }
    try {
      const wIdx = values.push(fixed);
      const gIdx = values.push(gapThreshold);
      const result = await pool.query<ChartPoint & { n: number }>(
        `WITH r AS (
           SELECT id, timestamp_unix, recorded_at, sayac_delta, devir_delta,
                  timestamp_unix - LAG(timestamp_unix)
                    OVER (ORDER BY timestamp_unix ASC, id ASC) AS gap_sec
           FROM meter_readings WHERE ${where}
         )
         SELECT timestamp_unix / $${wIdx}::bigint * $${wIdx}::bigint AS timestamp_unix,
                MIN(recorded_at) AS recorded_at,
                SUM(sayac_delta) AS sayac_delta,
                SUM(devir_delta) AS devir_delta,
                COALESCE(SUM(gap_sec) FILTER (
                  WHERE $${gIdx}::numeric > 0 AND gap_sec > $${gIdx}::numeric
                ), 0) AS gap_total_sec,
                COUNT(*) AS n
         FROM r
         GROUP BY 1
         ORDER BY 1`,
        values
      );
      const total = result.rows.reduce((a, p) => a + Number(p.n), 0);
      return NextResponse.json({
        success: true,
        points: result.rows.map((p) => ({
          timestamp_unix: Number(p.timestamp_unix),
          recorded_at: p.recorded_at,
          sayac_delta: p.sayac_delta === null ? null : Number(p.sayac_delta),
          devir_delta: p.devir_delta === null ? null : Number(p.devir_delta),
          gap_total_sec: Number(p.gap_total_sec ?? 0),
        })),
        bucket_sec: fixed,
        total,
      });
    } catch (err) {
      console.error("GET /api/readings/chart (sabit dilim) hata:", err);
      return NextResponse.json(
        { success: false, error: "Sunucu hatası" },
        { status: 500 }
      );
    }
  }

  try {
    // Önce aralığın boyutu: dilimleme gerekip gerekmediğine ve dilim genişliğine
    // bu karar verir. (device_id, timestamp_unix) indeksinden karşılanır.
    const stats = await pool.query<{
      n: number;
      min_ts: number | null;
      max_ts: number | null;
    }>(
      `SELECT COUNT(*) AS n, MIN(timestamp_unix) AS min_ts, MAX(timestamp_unix) AS max_ts
       FROM meter_readings WHERE ${where}`,
      values
    );
    const { n, min_ts, max_ts } = stats.rows[0];

    if (n === 0 || min_ts === null || max_ts === null) {
      return NextResponse.json({ success: true, points: [], bucket_sec: 0, total: 0 });
    }

    if (n <= MAX_POINTS) {
      const raw = await pool.query<ChartPoint>(
        `SELECT timestamp_unix, recorded_at, sayac_delta, devir_delta
         FROM meter_readings WHERE ${where}
         ORDER BY timestamp_unix ASC, id ASC`,
        values
      );
      return NextResponse.json({
        success: true,
        points: raw.rows,
        bucket_sec: 0,
        total: n,
      });
    }

    // Dilim genişliği: aralığı en fazla MAX_POINTS parçaya böl. Dilimler aralıktaki
    // İLK okumadan hizalanır. bigint / bigint tamsayı bölmesidir; fark hep >= 0
    // olduğu için FLOOR ile aynı sonucu verir.
    const bucketSec = Math.max(1, Math.ceil((max_ts - min_ts + 1) / MAX_POINTS));
    const minIdx = values.push(min_ts);
    const wIdx = values.push(bucketSec);
    // recorded_at = dilimdeki en erken sunucu kaydı; grafikteki kurulum
    // işaretlerini dilime oturtmak için (DeltaChart recorded_at ile eşleştirir).
    const bucketed = await pool.query<ChartPoint>(
      `SELECT (timestamp_unix - $${minIdx}::bigint) / $${wIdx}::bigint * $${wIdx}::bigint
                + $${minIdx}::bigint AS timestamp_unix,
              MIN(recorded_at)  AS recorded_at,
              SUM(sayac_delta)  AS sayac_delta,
              SUM(devir_delta)  AS devir_delta
       FROM meter_readings WHERE ${where}
       GROUP BY 1
       ORDER BY 1`,
      values
    );
    return NextResponse.json({
      success: true,
      points: bucketed.rows,
      bucket_sec: bucketSec,
      total: n,
    });
  } catch (err) {
    console.error("GET /api/readings/chart hata:", err);
    return NextResponse.json(
      { success: false, error: "Sunucu hatası" },
      { status: 500 }
    );
  }
}

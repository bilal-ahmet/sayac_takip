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

// GET /api/readings/chart?device_id=...&from=...&to=...&fw_version=...
//   → { success, points: ChartPoint[], bucket_sec, total }
// bucket_sec = 0 → her nokta tek bir okuma (ham delta).
// bucket_sec > 0 → her nokta o dilimdeki deltaların TOPLAMI; timestamp_unix dilim başı.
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

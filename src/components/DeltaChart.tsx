"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";
import type { ReactNode } from "react";
import type { ChartPoint, InstallationPeriod } from "@/types";
import { formatTimestamp, formatDuration } from "@/lib/utils";

interface Props {
  // Canlı okumalar (MeterReading yapısal olarak uyar) ya da aralık uç noktasından
  // gelen, gerekirse dilimlenmiş noktalar.
  points: ChartPoint[];
  // > 0 ise her nokta bu kadar saniyelik dilimdeki deltaların TOPLAMIDIR.
  bucketSec?: number;
  // Kurulum dönemleri (varsa). Her dönem başlangıcına dikey işaret çizilir.
  periods?: InstallationPeriod[];
  // Başlığın yanında gösterilecek kontroller (zaman aralığı seçici).
  toolbar?: ReactNode;
  // Veri yokken gösterilecek metin (aralık seçiliyken farklı bir mesaj gerekir).
  emptyText?: string;
  loading?: boolean;
}

// Bu sayının üstünde nokta işaretleri çizilmez; yüzlerce daire hem okunmaz hem yavaştır.
const DOT_LIMIT = 300;

export default function DeltaChart({
  points,
  bucketSec = 0,
  periods = [],
  toolbar,
  emptyText = "Grafik için veri yok",
  loading = false,
}: Props) {
  // Canlı okumalar timestamp DESC geliyor; grafik için kronolojik (ASC) sıraya çevir.
  const sorted = [...points].sort((a, b) => a.timestamp_unix - b.timestamp_unix);

  const data = sorted.map((r) => ({
    zaman: formatTimestamp(r.timestamp_unix),
    sayac_delta: r.sayac_delta,
    devir_delta: r.devir_delta,
  }));

  // X ekseni KATEGORİ ekseni (biçimlenmiş zaman metni), sürekli bir zaman ekseni
  // değil. Bu yüzden ReferenceLine'a ham tarih verilemez; sınırı, o andan sonraki
  // İLK OKUMANIN kategori değerine oturtuyoruz.
  //
  // Eşleştirme recorded_at (sunucu saati) üzerinden yapılır, timestamp_unix
  // üzerinden değil: ikincisi cihazdan gelir ve time_synced false iken ikame edilir,
  // yani 1970'e düşüp her aralığın dışında kalabilir.
  const markers = periods
    .map((p) => {
      const from = new Date(p.started_at).getTime();
      const idx = sorted.findIndex(
        (r) => new Date(r.recorded_at).getTime() >= from
      );
      // Dönem tüm veriden önce başlamışsa işaret gerekmez (grafiğin tamamı o döneme ait).
      if (idx <= 0) return null;
      return { x: data[idx].zaman, serial: p.serial_no };
    })
    .filter((m): m is { x: string; serial: string } => m !== null);

  const bucketed = bucketSec > 0;
  const dot = data.length > DOT_LIMIT ? false : { r: 2 };
  const seriesName = (key: unknown) =>
    `${key === "sayac_delta" ? "Sayaç Δ" : "Devir Δ"}${bucketed ? " (toplam)" : ""}`;

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            Değişim Grafiği (delta)
          </h2>
          {bucketed && (
            // Dilimlenmiş grafikte tek bir sıçrama, dilimdeki çok sayıda okumanın
            // toplamıdır; tek okumanın değeri sanılmasın diye açıkça yazılıyor.
            <span className="text-xs text-zinc-500">
              Her nokta {formatDuration(bucketSec)} içindeki toplam değişim
            </span>
          )}
          {markers.length > 0 && (
            // Sayaç değişiminden sonra delta SÜREKLİ görünür ama fiziksel anlamı
            // değişmiştir (yeni sayacın darbe sabiti farklı olabilir). İşaretler
            // bu süreksizliği görünür kılıyor.
            <span className="text-xs text-amber-600 dark:text-amber-400">
              ⟂ kurulum değişimi · öncesi ve sonrası fiziksel olarak karşılaştırılamaz
            </span>
          )}
        </div>
        {toolbar}
      </div>
      {data.length === 0 ? (
        <div className="flex h-72 items-center justify-center text-sm text-zinc-400">
          {loading ? "Yükleniyor…" : emptyText}
        </div>
      ) : (
      <ResponsiveContainer width="100%" height={288}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
          <XAxis
            dataKey="zaman"
            tick={{ fontSize: 11 }}
            minTickGap={24}
            stroke="#a1a1aa"
          />
          <YAxis tick={{ fontSize: 11 }} stroke="#a1a1aa" allowDecimals={false} />
          <Tooltip
            contentStyle={{ fontSize: 12, borderRadius: 8 }}
            formatter={(value, name) => [value, seriesName(name)]}
          />
          <Legend
            formatter={(value) => seriesName(value)}
            wrapperStyle={{ fontSize: 12 }}
          />
          {markers.map((m, i) => (
            <ReferenceLine
              key={`${m.x}-${i}`}
              x={m.x}
              stroke="#f59e0b"
              strokeDasharray="4 3"
              label={{
                value: m.serial,
                position: "top",
                fontSize: 10,
                fill: "#f59e0b",
              }}
            />
          ))}
          <Line
            type="monotone"
            dataKey="sayac_delta"
            stroke="#10b981"
            strokeWidth={2}
            dot={dot}
            connectNulls
          />
          <Line
            type="monotone"
            dataKey="devir_delta"
            stroke="#6366f1"
            strokeWidth={2}
            dot={dot}
            connectNulls
          />
        </LineChart>
      </ResponsiveContainer>
      )}
    </div>
  );
}

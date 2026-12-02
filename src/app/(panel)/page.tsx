"use client";

import { useDevices } from "@/components/DeviceProvider";
import ReadingsDashboard from "@/components/readings/ReadingsDashboard";
import NoDevice from "@/components/NoDevice";

export default function OkumalarPage() {
  const { selected, loaded } = useDevices();
  if (!selected) return <NoDevice loaded={loaded} title="Okuma Paneli" />;
  // key: cihaz değişince tüm sayfa durumu (filtreler, grafik ayarları) sıfırlanır.
  return <ReadingsDashboard key={selected} deviceId={selected} />;
}

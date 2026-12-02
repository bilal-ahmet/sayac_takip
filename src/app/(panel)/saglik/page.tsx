"use client";

import { useDevices } from "@/components/DeviceProvider";
import DeviceHealthPanel from "@/components/DeviceHealthPanel";
import NoDevice from "@/components/NoDevice";

export default function SaglikPage() {
  const { selected, loaded } = useDevices();
  if (!selected) return <NoDevice loaded={loaded} title="Cihaz Sağlığı" />;
  return <DeviceHealthPanel key={selected} deviceId={selected} />;
}

"use client";

import { useSyncExternalStore } from "react";

// Saniyede bir ilerleyen "şimdi" (unix saniye). "son veri 6 sn önce" gibi göreli
// metinler için. Sunucuda 0 döner → çağıran taraf "—" göstermeli (hidrasyon
// uyuşmazlığı olmasın diye sunucu saati kullanılmaz).
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (!timer) {
    timer = setInterval(() => listeners.forEach((l) => l()), 1000);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const getSnapshot = () => Math.floor(Date.now() / 1000);
const getServerSnapshot = () => 0;

export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

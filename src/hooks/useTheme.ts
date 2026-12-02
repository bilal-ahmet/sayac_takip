"use client";

import { useMemo, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

// Tema <html data-theme> özniteliğinde yaşar (layout.tsx'teki inline script ilk
// boyamadan önce yazar). React state'i ayrıca tutulmaz; öznitelik tek doğruluk kaynağı.
function subscribe(onChange: () => void): () => void {
  const obs = new MutationObserver(onChange);
  obs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => obs.disconnect();
}

function getSnapshot(): Theme {
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, getSnapshot, () => "light" as Theme);
  const set = (t: Theme) => {
    document.documentElement.setAttribute("data-theme", t);
    try {
      localStorage.setItem("theme", t);
    } catch {
      // Gizli pencere vb.: tercih saklanamaz, tema yine de değişir.
    }
  };
  return [theme, set];
}

// Recharts SVG özniteliklerine verilecek renkler. CSS değişkenleri öznitelikte
// her tarayıcıda çözülmediği için hesaplanmış değer okunur; tema değişince yeniden.
const TOKENS = [
  "bar",
  "bar-active",
  "devir",
  "orange",
  "orange-soft",
  "green",
  "green-soft",
  "border",
  "muted",
  "text",
  "surface",
  "accent",
] as const;

type TokenName = (typeof TOKENS)[number];
export type ChartColors = Record<TokenName, string>;

const LIGHT_FALLBACK: ChartColors = {
  bar: "#2f6bdb",
  "bar-active": "#163f8c",
  devir: "#14a08c",
  orange: "#b4500a",
  "orange-soft": "#fdf0e6",
  green: "#157f3c",
  "green-soft": "#e6f5ec",
  border: "#e3e7ec",
  muted: "#556070",
  text: "#101828",
  surface: "#ffffff",
  accent: "#1d5fd1",
};

export function useChartColors(): ChartColors {
  const [theme] = useTheme();
  return useMemo(() => {
    if (typeof window === "undefined") return LIGHT_FALLBACK;
    const cs = getComputedStyle(document.documentElement);
    const out = { ...LIGHT_FALLBACK };
    for (const t of TOKENS) {
      const v = cs.getPropertyValue(`--${t}`).trim();
      if (v) out[t] = v;
    }
    return out;
    // theme bağımlılığı bilinçli: değişince hesaplanmış stiller yeniden okunur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
}

"use client";

import { useTheme } from "@/hooks/useTheme";
import { IconMoon, IconSun } from "./ui/icons";

// Aydınlık ⇄ karanlık. İkon seçimi CSS'te (globals.css): sunucu kayıtlı temayı
// bilmediğinden JS ile seçmek hidrasyonda yanlış ikonu gösterirdi.
export default function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const label = theme === "dark" ? "Aydınlık temaya geç" : "Karanlık temaya geç";
  return (
    <button
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label={label}
      title={label}
      suppressHydrationWarning
      className="flex size-11 cursor-pointer items-center justify-center rounded-[10px] border border-border bg-surface text-text transition hover:bg-sunken"
    >
      <IconSun size={20} className="theme-icon-sun" />
      <IconMoon size={20} className="theme-icon-moon" />
    </button>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isOnline, lastSeenUnix, useDevices } from "./DeviceProvider";
import DeviceSwitcher from "./DeviceSwitcher";
import ThemeToggle from "./ThemeToggle";
import { AddDeviceButton } from "./DeviceAdmin";
import { Pill, cx } from "./ui";
import { IconChart, IconGauge, IconPulse, IconWrench } from "./ui/icons";
import { useNow } from "@/hooks/useNow";
import { formatAgo } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Okumalar", Icon: IconChart },
  { href: "/saglik", label: "Cihaz Sağlığı", Icon: IconPulse },
  { href: "/kurulum", label: "Kurulum & İş Geçmişi", Icon: IconWrench },
] as const;

export default function AppHeader() {
  const pathname = usePathname();
  const { selectedDevice, hrefFor } = useDevices();
  const now = useNow();
  const online = isOnline(selectedDevice, now);
  const seen = lastSeenUnix(selectedDevice);

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto box-border max-w-[1320px] px-4 pt-3.5 sm:px-8">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-[10px] bg-accent text-on-accent">
              <IconGauge size={20} />
            </span>
            <div>
              <div className="text-[17px] font-bold tracking-[-0.01em]">Sayaç Takip</div>
              <div className="text-xs text-muted">
                {selectedDevice?.fw_version ? `Firmware ${selectedDevice.fw_version}` : "Firmware —"}
              </div>
            </div>
          </div>
          <div className="min-w-0 sm:ml-3">
            <DeviceSwitcher />
          </div>
          <div className="hidden grow lg:block" />
          {selectedDevice && (
            <Pill tone={online ? "green" : "orange"} dot className="text-sm">
              {online ? "Çevrimiçi" : "Çevrimdışı"}
              {seen != null && now > 0 && ` · son veri ${formatAgo(now - seen)}`}
            </Pill>
          )}
          <span className="text-[13px] text-muted">
            Her 5 sn&apos;de otomatik yenilenir
          </span>
          <div className="ml-auto flex items-center gap-3 lg:ml-0">
            <ThemeToggle />
            <AddDeviceButton />
          </div>
        </div>
        <nav aria-label="Bölümler" className="mt-3.5 flex gap-1 overflow-x-auto">
          {NAV.map(({ href, label, Icon }) => {
            const current = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={hrefFor(href)}
                aria-current={current ? "page" : undefined}
                className={cx(
                  "flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 no-underline transition",
                  current
                    ? "border-accent font-semibold text-accent-text"
                    : "border-transparent font-medium text-muted hover:text-text"
                )}
              >
                <Icon />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

// Tasarımdaki inline SVG ikonları (24×24, stroke). Hepsi currentColor kullanır.
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function make(paths: React.ReactNode, strokeWidth = 2) {
  return function Icon({ size = 18, ...rest }: IconProps) {
    return (
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...rest}
      >
        {paths}
      </svg>
    );
  };
}

export const IconGauge = make(
  <>
    <path d="M12 14l4-4" />
    <path d="M3.3 19a10 10 0 1 1 17.4 0" />
  </>
);
export const IconSearch = make(
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </>
);
export const IconChevronDown = make(<path d="M6 9l6 6 6-6" />);
export const IconSun = make(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </>
);
export const IconMoon = make(<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />);
export const IconPlus = make(<path d="M12 5v14M5 12h14" />, 2.2);
export const IconChart = make(
  <>
    <path d="M3 3v18h18" />
    <path d="M7 15l4-4 3 3 5-6" />
  </>
);
export const IconPulse = make(<path d="M3 12h4l3-8 4 16 3-8h4" />);
export const IconWrench = make(
  <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />
);
export const IconBars = make(<path d="M5 20V10M10 20V4M15 20v-8M20 20v-5" />, 2.2);
export const IconList = make(<path d="M3 5h18M3 12h18M3 19h18" />);
export const IconClock = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </>
);
export const IconSliders = make(
  <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
);
export const IconWarning = make(
  <>
    <path d="M12 9v4M12 17h.01" />
    <path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
  </>
);
export const IconDownload = make(<path d="M12 3v12M7 10l5 5 5-5M5 21h14" />);
export const IconUsers = make(
  <>
    <circle cx="9" cy="8" r="4" />
    <path d="M2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.7" />
  </>
);
export const IconWifi = make(<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01" />);
export const IconCheck = make(<path d="M20 6L9 17l-5-5" />, 2.4);
export const IconInfo = make(
  <>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4M12 8h.01" />
  </>
);
export const IconPause = make(<path d="M8 5v14M16 5v14" />, 2.2);
export const IconPlay = make(<path d="M7 4l12 8-12 8z" />, 2.2);
export const IconX = make(<path d="M18 6L6 18M6 6l12 12" />);
export const IconPencil = make(<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4z" />);

"use client";

// Tasarımdaki tekrar eden yapı taşları. Renkler yalnızca tema token'larından
// (globals.css) gelir; burada sabit hex yok.

import { useEffect, useRef, type ReactNode } from "react";
import { IconX } from "./icons";

function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// Düğme
// ---------------------------------------------------------------------------

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dangerOutline";
type ButtonSize = "md" | "sm" | "lg";

const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: "border-0 bg-accent text-on-accent font-semibold hover:opacity-90",
  secondary:
    "border border-border bg-surface text-text font-medium hover:bg-sunken",
  ghost: "border-0 bg-transparent text-muted font-medium hover:text-text",
  danger: "border-0 bg-red text-surface font-semibold hover:opacity-90",
  dangerOutline:
    "border border-border bg-surface text-red font-semibold hover:bg-red-soft",
};

const BTN_SIZE: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 text-sm rounded-lg",
  md: "min-h-10 px-3.5 text-sm rounded-[10px]",
  lg: "min-h-11 px-4 rounded-[10px]",
};

export function buttonClass(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  extra?: string
): string {
  return cx(
    "inline-flex cursor-pointer items-center justify-center gap-2 transition disabled:cursor-not-allowed disabled:opacity-50",
    BTN_VARIANT[variant],
    BTN_SIZE[size],
    extra
  );
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} {...rest} />
  );
}

// ---------------------------------------------------------------------------
// Kart: gömük başlık şeridi (ikon karosu + başlık + alt satır + eylemler)
// ---------------------------------------------------------------------------

export type Tone = "accent" | "devir" | "orange" | "green" | "red" | "muted";

const TONE_TILE: Record<Tone, string> = {
  accent: "bg-accent-soft text-accent-text",
  devir: "bg-devir-soft text-devir-text",
  orange: "bg-orange-soft text-orange",
  green: "bg-green-soft text-green",
  red: "bg-red-soft text-red",
  muted: "bg-chip text-muted",
};

export function Card({
  title,
  titleId,
  subtitle,
  icon,
  tone = "accent",
  actions,
  children,
  className,
  headerClassName,
  "aria-label": ariaLabel,
}: {
  title?: ReactNode;
  titleId?: string;
  subtitle?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  headerClassName?: string;
  "aria-label"?: string;
}) {
  return (
    <section
      aria-labelledby={title && titleId ? titleId : undefined}
      aria-label={ariaLabel}
      className={cx(
        "min-w-0 rounded-[14px] border border-border bg-surface",
        className
      )}
    >
      {title && (
        <div
          className={cx(
            "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-t-[14px] border-b border-border bg-sunken px-5 py-3.5",
            headerClassName
          )}
        >
          {icon && (
            <span
              className={cx(
                "flex size-[34px] shrink-0 items-center justify-center rounded-lg",
                TONE_TILE[tone]
              )}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-[1_1_240px]">
            <h2 id={titleId} className="m-0 text-[17px] font-semibold">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

// Başlık şeridi olmayan düz kart (sağlık/kurulum sayfalarındaki gibi).
export function Panel({
  children,
  className,
  padded = true,
  ...rest
}: React.HTMLAttributes<HTMLElement> & { padded?: boolean }) {
  return (
    <section
      className={cx("min-w-0 rounded-[14px] border border-border bg-surface", padded && "p-5", className)}
      {...rest}
    >
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Segment kontrol (chip zeminli düğme grubu)
// ---------------------------------------------------------------------------

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  role = "group",
  size = "sm",
}: {
  options: { value: T; label: ReactNode; disabled?: boolean }[];
  value: T | null;
  onChange: (v: T) => void;
  label: string;
  role?: "group" | "tablist";
  size?: "sm" | "md";
}) {
  return (
    <div
      role={role}
      aria-label={label}
      className="flex flex-wrap rounded-[10px] bg-chip p-1 text-sm"
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role={role === "tablist" ? "tab" : undefined}
            aria-selected={role === "tablist" ? on : undefined}
            aria-pressed={role === "group" ? on : undefined}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              "flex cursor-pointer items-center gap-2 rounded-lg border-0 px-3 transition disabled:cursor-not-allowed disabled:opacity-50",
              size === "md" ? "min-h-10 px-3.5 font-semibold" : "min-h-9",
              on
                ? "bg-surface font-semibold text-text shadow-[0_1px_3px_rgba(0,0,0,.12)]"
                : "bg-transparent text-muted hover:text-text"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Anahtar (switch) düğmesi
// ---------------------------------------------------------------------------

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border border-border-strong bg-surface px-3 text-sm text-text disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        className={cx(
          "relative h-5 w-9 shrink-0 rounded-full transition",
          checked ? "bg-accent" : "bg-border-strong"
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 size-4 rounded-full bg-white transition-all",
            checked ? "left-[18px]" : "left-0.5"
          )}
        />
      </span>
      {label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Hap (durum rozeti)
// ---------------------------------------------------------------------------

const PILL_TONE: Record<Tone, string> = {
  accent: "bg-accent-soft text-accent-text",
  devir: "bg-devir-soft text-devir-text",
  orange: "bg-orange-soft text-orange",
  green: "bg-green-soft text-green",
  red: "bg-red-soft text-red",
  muted: "bg-chip text-muted",
};

export function Pill({
  tone = "muted",
  dot = false,
  children,
  className,
  title,
}: {
  tone?: Tone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cx(
        "inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold",
        PILL_TONE[tone],
        className
      )}
    >
      {dot && <span className="size-2 rounded-full bg-current" />}
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Form alanları
// ---------------------------------------------------------------------------

export const inputClass =
  "min-h-11 w-full rounded-lg border border-border-strong bg-sunken px-3 text-[15px] text-text placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:opacity-60";

export const textareaClass =
  "w-full resize-y rounded-lg border border-border-strong bg-sunken px-3 py-2.5 text-[15px] text-text placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";

// Gömük filtre çubuklarındaki (zemin sunken olduğu için) yüzey renkli girişler.
export const inputOnSunkenClass =
  "min-h-[42px] rounded-lg border border-border-strong bg-surface px-2.5 text-sm text-text focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";

export function Field({
  label,
  hint,
  required,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("flex min-w-0 flex-col gap-1.5 text-sm font-medium", className)}>
      <span>
        {label}
        {required && " *"}
        {hint && (
          <span className="ml-1.5 text-[13px] font-normal text-muted">{hint}</span>
        )}
      </span>
      {children}
    </label>
  );
}

// Gömük filtre çubuğu alanı: küçük muted etiket.
export function MiniField({
  label,
  children,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("flex flex-col gap-1 text-[13px] text-muted", className)}>
      {label}
      {children}
    </label>
  );
}

// Numaralı form bölümü (Kurulum formundaki 1-2-3).
export function Fieldset({
  step,
  title,
  note,
  children,
}: {
  step: number;
  title: ReactNode;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3.5 border-0 p-0">
      <legend className="mb-3.5 flex items-center gap-2.5 p-0 text-base font-semibold">
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-accent-soft text-sm text-accent-text">
          {step}
        </span>
        {title}
        {note && <span className="text-sm font-normal text-muted">— {note}</span>}
      </legend>
      {children}
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// Uyarı / hata şeridi
// ---------------------------------------------------------------------------

export function ErrorBanner({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-line bg-red-soft px-4 py-3 text-sm text-red"
    >
      {children}
    </div>
  );
}

export function InlineError({ children }: { children: ReactNode }) {
  return <p className="m-0 text-sm font-medium text-red">{children}</p>;
}

// ---------------------------------------------------------------------------
// Diyalog (yerel <dialog>): modal formlar ve onaylar
// ---------------------------------------------------------------------------

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = "max-w-md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Zemine tıklayınca kapan (dialog kendisi hedefse tıklama zemindedir).
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={cx(
        "m-auto w-[calc(100%-32px)] rounded-[14px] border border-border bg-surface p-0 text-text shadow-pop",
        width
      )}
    >
      {open && (
        <div className="flex flex-col">
          <div className="flex items-start gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0 flex-1">
              <h2 className="m-0 text-[17px] font-semibold">{title}</h2>
              {description && (
                <p className="mt-1 text-sm text-muted">{description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="-mr-1 flex size-10 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-sunken hover:text-text"
            >
              <IconX />
            </button>
          </div>
          {children && <div className="px-5 py-4">{children}</div>}
          {footer && (
            <div className="flex flex-wrap justify-end gap-3 rounded-b-[14px] border-t border-border bg-sunken px-5 py-3.5">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

// İki adımlı onay penceresi: geri alınamaz / fiziksel etkili işlemler için.
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  busyLabel = "İşleniyor…",
  busy = false,
  danger = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={() => !busy && onCancel()}
      title={title}
      description={message}
      footer={
        <>
          <Button size="lg" onClick={onCancel} disabled={busy}>
            Vazgeç
          </Button>
          <Button
            size="lg"
            variant={danger ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={busy}
            autoFocus
          >
            {busy ? busyLabel : confirmLabel}
          </Button>
        </>
      }
    />
  );
}

// ---------------------------------------------------------------------------
// Sayfa başlığı
// ---------------------------------------------------------------------------

export function PageTitle({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="m-0 text-[26px] font-bold tracking-[-0.02em]">{title}</h1>
        {description && <p className="mt-1 max-w-[680px] text-muted">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export { cx };

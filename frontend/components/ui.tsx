import { useEffect, useId, useRef, useState } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  LockKeyhole,
  X,
} from "lucide-react";
import { money } from "@/lib/domain";
import type { Transaction } from "@/lib/domain";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={"brand " + (compact ? "brand-compact" : "")}>
      <svg aria-hidden="true" viewBox="0 0 64 64">
        <path fill="currentColor" d="M12 9h43v11L30 42h25v14H10V43l26-21H12z" />
        <path fill="#a49bff" d="m36 9 19-6v6z" />
      </svg>
      <span>Zagpay</span>
    </div>
  );
}
export function Field({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={hint || error ? id + "-hint" : undefined}
        {...props}
      />
      {(hint || error) && (
        <small className={error ? "field-error" : ""} id={id + "-hint"}>
          {error || hint}
        </small>
      )}
    </div>
  );
}
export function SelectField({
  label,
  children,
  value,
  onChange,
}: {
  label: string;
  children: ReactNode;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="select-wrap">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {children}
        </select>
      </div>
    </div>
  );
}
export function FormError({ message }: { message: string }) {
  return message ? (
    <p className="form-error" role="alert">
      {message}
    </p>
  ) : null;
}
export function CodeInput({
  value,
  onChange,
  length = 6,
  label = "Verification code",
  secret = false,
}: {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  label?: string;
  secret?: boolean;
}) {
  const id = useId();
  return (
    <div className="code-field">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <div
        className="code-boxes"
        style={{ gridTemplateColumns: `repeat(${length}, 1fr)` }}
      >
        {Array.from({ length }, (_, i) => (
          <span
            className={value.length === i ? "code-active" : ""}
            key={i}
            aria-hidden="true"
          >
            {value[i] ? (secret ? "●" : value[i]) : ""}
          </span>
        ))}
        <input
          id={id}
          aria-label={label}
          type={secret ? "password" : "text"}
          inputMode="numeric"
          autoComplete={secret ? "off" : "one-time-code"}
          maxLength={length}
          value={value}
          onChange={(e) =>
            onChange(e.target.value.replace(/\D/g, "").slice(0, length))
          }
        />
      </div>
    </div>
  );
}
export function PageHeading({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  right?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div className="page-heading-top">
        <button className="icon-button" aria-label="Go back" onClick={onBack}>
          <ChevronLeft size={23} />
        </button>
        {right}
      </div>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </header>
  );
}
export function Dialog({
  children,
  title,
  onClose,
  full = false,
}: {
  children: ReactNode;
  title: string;
  onClose: () => void;
  full?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => ref.current?.focus());
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
      }
      if (event.key === "Tab") {
        const elements = Array.from(
          ref.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea,[tabindex="0"]',
          ) || [],
        );
        if (!elements.length) {
          event.preventDefault();
          return;
        }
        const first = elements[0],
          last = elements[elements.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === ref.current)
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className={"modal-backdrop " + (full ? "full-backdrop" : "")}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={"dialog " + (full ? "dialog-full" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
      >
        {!full && (
          <div className="dialog-heading">
            <h2>{title}</h2>
            <button
              className="icon-button"
              aria-label="Close"
              onClick={onClose}
            >
              <X size={21} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
export function TransactionRow({
  transaction: t,
  onClick,
}: {
  transaction: Transaction;
  onClick: () => void;
}) {
  const incoming = t.direction === "in";
  const date = new Date(t.date);
  const today = new Date();
  const days = Math.round(
    (new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    ).getTime() -
      new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) /
      86400000,
  );
  const day =
    days === 0
      ? "Today"
      : days === 1
        ? "Yesterday"
        : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return (
    <button className="transaction-row" onClick={onClick}>
      <span className={"transaction-icon " + (incoming ? "incoming" : "")}>
        {incoming ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
      </span>
      <span className="transaction-copy">
        <strong>{t.recipient}</strong>
        <small>
          {day} ·{" "}
          {date.toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </small>
      </span>
      <span className={"transaction-amount " + (incoming ? "text-green" : "")}>
        {incoming ? "+" : "−"}
        {money(t.amount)}
      </span>
    </button>
  );
}
export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      className="toggle-row"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
    >
      <span>
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <span className={"toggle " + (checked ? "toggle-on" : "")}>
        <span />
      </span>
    </button>
  );
}
export function DemoPill() {
  return (
    <span className="sandbox-label">
      <LockKeyhole size={12} /> Sandbox account
    </span>
  );
}
export function OfflineIndicator() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return offline ? (
    <div className="offline-banner" role="status">
      You’re offline. Reconnect to access your account.
    </div>
  ) : null;
}
export function downloadFile(
  name: string,
  content: string,
  type = "text/plain",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

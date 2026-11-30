import { useEffect, useId, useRef } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, X } from "lucide-react";
import { money } from "@/lib/domain";
import type { Transaction } from "@/lib/domain";

export function Logo() {
  return (
    <span className="brand">
      <svg aria-hidden="true" viewBox="0 0 64 64">
        <path fill="currentColor" d="M12 9h43v11L30 42h25v14H10V43l26-21H12z" />
        <path fill="#a49bff" d="m36 9 19-6v6z" />
      </svg>
      <span>Zagpay</span>
    </span>
  );
}
export function Field({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        aria-describedby={hint ? id + "-hint" : undefined}
        {...props}
      />
      {hint && <small id={id + "-hint"}>{hint}</small>}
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
  label = "Payment PIN",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]{4}"
        maxLength={4}
        placeholder="4 digits"
        required
        value={value}
        onChange={(e) =>
          onChange(e.target.value.replace(/\D/g, "").slice(0, 4))
        }
      />
    </div>
  );
}
export function Dialog({
  children,
  title,
  onClose,
  busy = false,
}: {
  children: ReactNode;
  title: string;
  onClose: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      }
      if (e.key === "Tab") {
        const items = Array.from(
          ref.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled),input:not(:disabled),a[href]",
          ) || [],
        );
        if (!items.length) {
          e.preventDefault();
          return;
        }
        const first = items[0],
          last = items[items.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
      >
        <header className="dialog-heading">
          <h2>{title}</h2>
          <button
            className="icon-button"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
export function TransactionRow({
  transaction,
  onClick,
  owner,
}: {
  transaction: Transaction;
  onClick?: () => void;
  owner?: string;
}) {
  const t = transaction,
    incoming = t.direction === "in";
  const content = (
    <>
      <span
        className={"transaction-icon " + (incoming ? "incoming" : "")}
        aria-hidden="true"
      >
        {incoming ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
      </span>
      <span className="transaction-copy">
        <strong>{t.recipient}</strong>
        <small>
          {owner ? owner + " · " : ""}
          {new Date(t.date).toLocaleString("en-GB", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </small>
      </span>
      <strong
        className={"transaction-amount " + (incoming ? "text-green" : "")}
      >
        {incoming ? "+" : "−"}
        {money(t.amount)}
      </strong>
    </>
  );
  return onClick ? (
    <button className="transaction-row" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="transaction-row">{content}</div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}
export function Loading({
  text = "Getting your account ready…",
}: {
  text?: string;
}) {
  return (
    <div className="service-state">
      <Logo />
      <span className="spinner" />
      <p>{text}</p>
    </div>
  );
}

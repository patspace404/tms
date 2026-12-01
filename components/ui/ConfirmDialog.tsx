"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";

interface ConfirmDialogProps {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning";
  /** When set, the user must type this exact string before confirm is enabled. */
  confirmationText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title = "Are you sure?",
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  variant = "danger",
  confirmationText,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");

  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const messageId = useId();
  const inputId = useId();
  const matched = !confirmationText || typed === confirmationText;

  useEffect(() => {
    const previousFocus = document.activeElement;
    const control = confirmationText ? inputRef.current : confirmRef.current;
    control?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [confirmationText]);

  const colors =
    variant === "danger"
      ? {
          bg: "bg-danger-soft",
          icon: "text-danger",
          btn: "bg-danger-action hover:bg-danger-action/90",
        }
      : {
          bg: "bg-warning-soft",
          icon: "text-warning",
          btn: "bg-warning-action hover:bg-warning-action/90",
        };

  return (
    <div
      className="fixed inset-0 bg-[var(--bg-overlay)] z-[200] flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className="qm-panel w-full max-w-sm p-5 sm:p-6"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onCancel();
          } else if (event.key === "Enter" && event.target === inputRef.current && matched) {
            event.preventDefault();
            onConfirm();
          } else if (event.key === "Tab") {
            const focusable = dialogRef.current?.querySelectorAll<HTMLElement>("input, button:not([disabled])");
            const first = focusable?.[0];
            const last = focusable?.[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first && last) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last && first) {
              event.preventDefault();
              first.focus();
            }
          }
        }}
      >
        <div className="flex items-start gap-3 mb-5">
          <div
            className={`w-9 h-9 rounded-full ${colors.bg} flex items-center justify-center shrink-0`}
          >
            <AlertTriangle size={18} className={colors.icon} />
          </div>
          <div className="min-w-0">
            <h3 id={titleId} className="mb-1 text-[16px] font-semibold text-text-main">
              {title}
            </h3>
            <p id={messageId} className="text-sm text-text-muted">{message}</p>
          </div>
        </div>
        {confirmationText && (
          <div className="mb-5">
            <label htmlFor={inputId} className="mb-1.5 block text-xs text-text-muted">
              Type <span className="font-semibold text-text-main">{confirmationText}</span> to confirm
            </label>
            <input
              ref={inputRef}
              id={inputId}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="w-full h-[38px] px-3 rounded-lg bg-surface shadow-[inset_0_0_0_1px_var(--border-color)] text-sm text-text-main focus:outline-none focus:shadow-[inset_0_0_0_2px_var(--primary-color)] transition-shadow"
            />
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-semibold text-text-muted bg-surface-hover hover:bg-skip-soft rounded-lg transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            ref={confirmRef}
            onClick={onConfirm}
            disabled={!matched}
            className={`px-4 py-2 text-sm font-semibold text-white rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-primary/30 disabled:opacity-50 disabled:cursor-not-allowed ${colors.btn}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";

type ConfirmIntent = "delete" | "revoke" | "primary";

type ConfirmRequest = {
  intent?: ConfirmIntent;
  title?: string;
  confirmLabel?: string;
  icon?: string;
  /** Extra guard for destructive actions: the user must type this
   * exact text (e.g. the project name) before confirm enables. */
  typedConfirmation?: string;
};

type ConfirmFn = (message: string, options?: ConfirmRequest) => Promise<boolean>;

type PendingConfirm = {
  message: string;
  intent: ConfirmIntent;
  title?: string;
  confirmLabel?: string;
  icon?: string;
  typedConfirmation?: string;
};

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("Common");
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [typed, setTyped] = useState("");
  const resolveRef = useRef<((value: boolean) => void) | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const confirmAction = useCallback<ConfirmFn>((message, options = {}) => {
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
      setTyped("");
      setPending({
        message,
        intent: options.intent ?? "delete",
        title: options.title,
        confirmLabel: options.confirmLabel,
        icon: options.icon,
        typedConfirmation: options.typedConfirmation,
      });
    });
  }, []);

  const settle = useCallback((value: boolean) => {
    resolveRef.current?.(value);
    resolveRef.current = null;
    setPending(null);
  }, []);

  useEffect(() => {
    if (!pending) return;
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        settle(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [pending, settle]);

  const confirmLabel =
    pending?.confirmLabel ??
    (pending?.intent === "revoke" ? t("actions.revoke") : t("actions.delete"));

  const title =
    pending?.title ??
    pending?.confirmLabel ??
    (pending?.intent === "revoke" ? t("actions.revoke") : t("actions.delete"));

  return (
    <ConfirmContext.Provider value={confirmAction}>
      {children}
      {pending && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-black/50"
                onClick={() => settle(false)}
              />
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="confirm-dialog-title"
                aria-describedby="confirm-dialog-message"
                className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-card bg-card p-6 text-card-foreground shadow-soft-lg"
              >
                <div
                  aria-hidden="true"
                  className={`mb-4 flex h-12 w-12 items-center justify-center rounded-full ${
                    pending.intent === "delete"
                      ? "bg-red-100 text-red-600"
                      : "bg-primary/10 text-primary"
                  }`}
                >
                  <Icon
                    name={
                      pending.icon ??
                      (pending.intent === "delete" ? "alert-triangle" : "shield-alert")
                    }
                    className="h-6 w-6"
                  />
                </div>
                <h2 id="confirm-dialog-title" className="text-lg font-semibold">
                  {title}
                </h2>
                <p
                  id="confirm-dialog-message"
                  className="mt-2 text-sm text-muted-foreground"
                >
                  {pending.message}
                </p>
                {pending.typedConfirmation && (
                  <div className="mt-4 space-y-2">
                    <label
                      htmlFor="confirm-dialog-typed"
                      className="block text-sm font-medium"
                    >
                      {t("confirm.typeToConfirm", {
                        text: pending.typedConfirmation,
                      })}
                    </label>
                    <input
                      id="confirm-dialog-typed"
                      type="text"
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      autoComplete="off"
                      className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                    />
                  </div>
                )}
                <div className="mt-6 flex justify-end gap-2">
                  <button
                    ref={cancelRef}
                    type="button"
                    onClick={() => settle(false)}
                    className="cursor-pointer rounded-lg bg-secondary px-4 py-2 text-sm font-medium transition-colors hover:bg-slate-200/70 motion-reduce:transition-none"
                  >
                    {t("actions.cancel")}
                  </button>
                  <button
                    type="button"
                    disabled={
                      !!pending.typedConfirmation &&
                      typed.trim() !== pending.typedConfirmation.trim()
                    }
                    onClick={() => settle(true)}
                    className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 ${
                      pending.intent === "primary"
                        ? "bg-primary hover:bg-primary/90"
                        : "bg-red-600 hover:bg-red-700"
                    }`}
                  >
                    {confirmLabel}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const confirmAction = useContext(ConfirmContext);
  if (!confirmAction) {
    throw new Error("useConfirm must be used within ConfirmDialogProvider");
  }
  return confirmAction;
}

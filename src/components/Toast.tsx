import { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { copyText } from '../utils/clipboard';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastOptions {
  tone?: ToastTone;
  action?: { label: string; onClick: () => void };
  /** When set, the toast shows a read-only text box for manual copying and stays until dismissed. */
  copyFallback?: string;
  duration?: number;
}

export type ToastFn = (message: string, opts?: ToastOptions) => void;

export interface ToastState extends ToastOptions {
  id: number;
  message: string;
}

const TONE_STYLE: Record<ToastTone, { box: string; icon: typeof Info }> = {
  success: { box: 'bg-hd-yellow text-hd-bg border-hd-yellow', icon: CheckCircle2 },
  error: { box: 'bg-hd-surface text-gray-100 border-hd-danger', icon: AlertTriangle },
  info: { box: 'bg-hd-surface text-gray-100 border-hd-blue', icon: Info },
};

export function ToastView({
  toast,
  onDismiss,
  dismissLabel,
}: {
  toast: ToastState | null;
  onDismiss: () => void;
  dismissLabel: string;
}) {
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!toast || toast.copyFallback) return;
    const ms = toast.duration ?? (toast.action ? 5500 : 2600);
    const timer = setTimeout(onDismiss, ms);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  useEffect(() => {
    if (toast?.copyFallback) areaRef.current?.select();
  }, [toast]);

  if (!toast) return null;
  const tone = TONE_STYLE[toast.tone ?? 'success'];
  const Icon = tone.icon;
  const dark = (toast.tone ?? 'success') === 'success';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed z-[60] left-1/2 -translate-x-1/2 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] md:bottom-6 w-[min(92vw,30rem)]"
    >
      <div
        key={toast.id}
        className={`rounded-lg border shadow-2xl px-3.5 py-2.5 text-sm animate-reveal ${tone.box}`}
      >
        <div className="flex items-start gap-2.5">
          <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${dark ? '' : toast.tone === 'error' ? 'text-hd-danger' : 'text-hd-blue'}`} />
          <span className="flex-1 font-medium leading-snug">{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick();
                onDismiss();
              }}
              className={`shrink-0 px-2 py-0.5 rounded text-xs font-bold underline-offset-2 hover:underline cursor-pointer ${
                dark ? 'bg-hd-bg text-hd-yellow' : 'bg-hd-yellow text-hd-bg'
              }`}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label={dismissLabel}
            className={`shrink-0 -mr-1 p-0.5 rounded cursor-pointer ${dark ? 'text-hd-bg/70 hover:text-hd-bg' : 'text-gray-400 hover:text-white'}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {toast.copyFallback && (
          <textarea
            ref={areaRef}
            readOnly
            rows={3}
            value={toast.copyFallback}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-2 w-full rounded bg-hd-bg border border-hd-border p-2 text-xs font-mono-tech text-gray-200"
          />
        )}
      </div>
    </div>
  );
}

/** Copy text and report the result through the toast system (with manual-copy fallback). */
export async function copyAndToast(
  text: string,
  okMessage: string,
  failMessage: string,
  toast: ToastFn
): Promise<void> {
  const ok = await copyText(text);
  if (ok) toast(okMessage);
  else toast(failMessage, { tone: 'error', copyFallback: text });
}

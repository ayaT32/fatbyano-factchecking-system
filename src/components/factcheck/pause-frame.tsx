import type { ReactNode, Ref } from "react";
import { useI18n } from "@/lib/i18n";
import { PAUSE_TITLES, modeName } from "@/lib/factcheck/names";
import type { Mode, PausePoint } from "@/lib/factcheck/types";

/** The card every pause shares: its title, an error, the mode and "finish without pauses". */
export function PauseFrame({
  point,
  title = PAUSE_TITLES[point],
  mode,
  busy,
  error,
  onFinish,
  ref,
  children,
}: {
  point: PausePoint;
  title?: { ar: string; en: string } | undefined;
  mode: Mode;
  busy: boolean;
  error: string;
  /** Continues and switches the remaining pauses off; undefined where that isn't possible */
  onFinish?: (() => void) | undefined;
  ref?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  return (
    <section
      ref={ref}
      aria-live="polite"
      className="scroll-mt-4 rounded-2xl border-2 border-primary/40 bg-card p-4 shadow-lg shadow-primary/10 md:p-5"
    >
      <header className="mb-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
          {c("نحتاج إلى قرارك", "Need your input")}
        </p>
        <h3 className="text-base font-semibold">{c(title.ar, title.en)}</h3>
      </header>
      {children}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <footer className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
        <span>
          {c("الوضع:", "Mode:")}{" "}
          <strong className="text-foreground">{modeName(mode, lang === "ar" ? "ar" : "en")}</strong>
        </span>
        {mode !== "auto" && onFinish && (
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            disabled={busy}
            onClick={onFinish}
          >
            {c(
              "تابع، وأكمل هذا الادعاء دون توقف",
              "Continue, and finish this claim without pauses",
            )}
          </button>
        )}
      </footer>
    </section>
  );
}

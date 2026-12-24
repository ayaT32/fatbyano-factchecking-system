import { Link } from "@tanstack/react-router";
import { HeartPulse, Newspaper } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { CLAIM_TYPE_NAMES } from "@/lib/factcheck/names";
import { CLAIM_TYPES } from "@/lib/factcheck/types";

/** The AI fact-check's first page: general or health claim, each with its own workspace and
 * history (DECISIONS.md #48). A claim passed in the URL is carried on to the chosen page. */
export function ClaimTypeChoice() {
  const { lang } = useI18n();
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-4xl flex-col items-center justify-center">
      <h1 className="text-center text-3xl font-bold tracking-tight">
        {lang === "ar" ? "ما نوع الادعاء؟" : "What kind of claim is it?"}
      </h1>
      <div className="mt-8 grid w-full gap-4 sm:grid-cols-2">
        {CLAIM_TYPES.map((type) => {
          const name = CLAIM_TYPE_NAMES[type];
          const Icon = type === "health" ? HeartPulse : Newspaper;
          return (
            <Link
              key={type}
              to="/check"
              search={(prev) => ({ ...prev, type })}
              className="group flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-6 py-10 text-center shadow-sheet transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
                <Icon className="size-7" />
              </span>
              <span className="text-xl font-bold">{name[lang]}</span>
              <span className="text-sm leading-6 text-muted-foreground">
                {lang === "ar" ? name.hintAr : name.hintEn}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

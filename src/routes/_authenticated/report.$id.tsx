import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FactCheckReport } from "@/components/factcheck/fact-check-report";
import { useI18n } from "@/lib/i18n";
import { pageMeta } from "@/lib/desk";
import { useRun } from "@/lib/factcheck/source";

export const Route = createFileRoute("/_authenticated/report/$id")({
  head: () =>
    pageMeta(
      "Fact-check report",
      "The fact-check laid out as a report: the claim, verdict, investigation, sources and conclusion.",
    ),
  component: ReportPage,
});

/** One fact-check as a report (DECISIONS.md #35); "Download PDF" prints this page. */
function ReportPage() {
  const { id } = Route.useParams();
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const run = useRun(id);
  return (
    <div className="min-h-full bg-background">
      <div className="no-print mx-auto max-w-3xl px-4 pt-4 sm:px-6">
        <Button asChild variant="ghost" size="sm">
          <Link to="/check/$id" params={{ id }}>
            <ArrowLeft className="rtl:rotate-180" />
            {c("العودة إلى الفحص", "Back to the check")}
          </Link>
        </Button>
      </div>
      {run === undefined ? (
        <p
          className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground"
          role="status"
        >
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
          {c("جارٍ تحميل التقرير…", "Loading the report…")}
        </p>
      ) : run === null ? (
        <p className="py-20 text-center text-sm text-muted-foreground">
          {c(
            "الفحص غير موجود أو ليس لديك إذن بعرضه.",
            "This check wasn't found or isn't available to you.",
          )}
        </p>
      ) : (
        <FactCheckReport run={run} />
      )}
    </div>
  );
}

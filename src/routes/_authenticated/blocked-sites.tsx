import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Ban, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { pageMeta } from "@/lib/desk";
import { useI18n } from "@/lib/i18n";
import { listBlockedSites, unblockSite } from "@/lib/factcheck/server.functions";
import { requireAdmin } from "@/lib/route-auth";

export const Route = createFileRoute("/_authenticated/blocked-sites")({
  head: () => pageMeta("Blocked sites", "Sites the team blocked for every fact-check, and why."),
  // Managers only (#56); fact-checkers can still block a site at the pause after the search
  beforeLoad: requireAdmin,
  component: BlockedSitesPage,
});

/** The sites blocked for every claim (DECISIONS.md #53): blocked at the pause after the search,
 * never shown to the AI again. Only managers see this page and unblock (#56). */
function BlockedSitesPage() {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const {
    data: sites,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["blocked-sites"],
    queryFn: () => listBlockedSites(),
  });
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === "ar" ? "ar" : "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  async function unblock(site: string) {
    setBusy(site);
    try {
      await unblockSite({ data: { site } });
      toast.success(c(`أُلغي حظر ${site}`, `${site} is unblocked`));
      await qc.invalidateQueries({ queryKey: ["blocked-sites"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow={c("البحث", "Search")} title={c("المواقع المحظورة", "Blocked sites")} />
      <p className="mb-6 text-sm leading-6 text-muted-foreground">
        {c(
          "مواقع حظرها الفريق في كل الادعاءات من التوقف بعد البحث. لا يراها الذكاء الاصطناعي ولا يستخدمها في أي فحص جديد: لا في البحث النصي، ولا في المواقع الصحية الموثوقة، ولا في البحث العكسي عن الصور. يستطيع من حظر الموقع، أو المدير، إلغاء حظره.",
          "Sites the team blocked for every claim at the pause after the search. The AI never sees or uses them in a new fact-check: not in text searches, trusted health sites or reverse image searches. The person who blocked a site, or a manager, can unblock it.",
        )}
      </p>
      {isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {c("جارٍ التحميل…", "Loading…")}
        </p>
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error instanceof Error ? error.message : String(error)}
        </p>
      ) : !sites?.length ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {c("لا توجد مواقع محظورة.", "No sites are blocked.")}
        </p>
      ) : (
        <ul className="space-y-3">
          {sites.map((s) => (
            <li
              key={s.site}
              className="flex flex-wrap items-start gap-3 rounded-xl border bg-card p-4"
            >
              <Ban className="mt-1 size-4 shrink-0 text-destructive" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold" dir="ltr">
                  {s.site}
                </p>
                <p className="mt-1 text-sm leading-6" dir="auto">
                  {s.reason}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {c("حظره", "Blocked by")}{" "}
                  <bdi>{s.blockedBy || c("عضو في الفريق", "a team member")}</bdi> ·{" "}
                  {date(s.createdAt)}
                  {s.claimId && (
                    <>
                      {" · "}
                      <Link
                        to="/check/$id"
                        params={{ id: s.claimId }}
                        className="text-primary hover:underline"
                      >
                        {c("الادعاء", "The claim")}
                      </Link>
                    </>
                  )}
                </p>
              </div>
              {s.canUnblock && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => void unblock(s.site)}
                >
                  {busy === s.site && <Loader2 className="size-4 animate-spin" />}
                  {c("ألغِ الحظر", "Unblock")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

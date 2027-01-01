/**
 * "Image checks": the text in a claim's image, two AI-image checks and edited areas
 * (DECISIONS.md #33). The cards use plain names, not the tools' own, and one language (#59). Every result is labelled as supporting evidence for review: the tools
 * never decide whether the claim is true, false or misleading; the fact-checker does, from
 * reliable sources.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Loader2, RefreshCw, ScanSearch, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  saveOcrText,
  useImageChecks,
  type CheckStatus,
  type CheckType,
  type ImageCheck,
} from "@/lib/factcheck/image-checks";
import { refreshImageChecks, runImageChecks } from "@/lib/factcheck/server.functions";

type C = (ar: string, en: string) => string;

const CHECK_NAMES: Record<CheckType, [string, string]> = {
  ocr: ["النص في الصورة", "Text in the image"],
  // Reality Defender
  ai_detection: ["كشف الذكاء الاصطناعي – الفحص الأول", "AI check 1"],
  // Community Forensics
  community_forensics: ["كشف الذكاء الاصطناعي – الفحص الثاني", "AI check 2"],
  // TruFor
  trufor: ["أماكن التعديل في الصورة", "Edited areas in the photo"],
};

const STATUS_NAMES: Record<CheckStatus, [string, string]> = {
  running: ["قيد التشغيل…", "Running…"],
  completed: ["للمراجعة", "For review"],
  no_result: ["لا نتيجة", "Nothing found"],
  pending: ["قيد التحليل", "Still analysing"],
  inconclusive: ["غير حاسم", "Inconclusive"],
  unsupported: ["غير متاح لهذه الصورة", "Unavailable for this image"],
  not_configured: ["غير مفعّل", "Not configured"],
  failed: ["فشل", "Failed"],
};

/** Why a check has no result. The server's own message is English and names the tool, so it is only
 * kept in the database (`image_checks.error`). */
const STATUS_REASONS: Partial<Record<CheckStatus, [string, string]>> = {
  unsupported: [
    "لا يمكن إجراء هذا الفحص على هذه الصورة، بسبب نوعها أو حجمها أو محتواها.",
    "This check can't be done on this image, because of its type, size or content.",
  ],
  not_configured: [
    "هذا الفحص غير مفعّل على الخادم. تواصل مع المسؤول التقني.",
    "This check is not set up on the server. Contact the technical team.",
  ],
  failed: [
    "تعذّر إكمال هذا الفحص. حاول تشغيله مرة أخرى.",
    "This check could not be completed. Try running it again.",
  ],
};

const STATUS_STYLES: Partial<Record<CheckStatus, string>> = {
  completed: "bg-primary/10 text-primary",
  failed: "bg-destructive/10 text-destructive",
  inconclusive: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
};

export function StatusBadge({ status, c }: { status: CheckStatus; c: C }) {
  const [ar, en] = STATUS_NAMES[status] ?? [status, status];
  return (
    <Badge
      variant="outline"
      className={cn("gap-1 border-transparent font-medium", STATUS_STYLES[status])}
    >
      {status === "running" && (
        <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
      )}
      {c(ar, en)}
    </Badge>
  );
}

const percent = (score: number) => `${Math.round(score * 100)}%`;

function OcrBody({ check, c }: { check: ImageCheck; c: C }) {
  const original =
    typeof check.details["text"] === "string" ? (check.details["text"] as string) : "";
  const [text, setText] = useState(check.editedText ?? original);
  const [saving, setSaving] = useState(false);
  useEffect(() => setText(check.editedText ?? original), [check.editedText, original]);
  if (check.status === "no_result")
    return (
      <p className="text-sm text-muted-foreground">
        {c("لم يُعثر على نص في الصورة.", "No text was detected in the image.")}
      </p>
    );
  if (check.status !== "completed") return null;
  const changed = text !== (check.editedText ?? original);
  return (
    <div className="space-y-2">
      <Textarea
        dir="auto"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="min-h-32 font-mono text-sm leading-7"
        aria-label={c("النص المستخرج", "Extracted text")}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void navigator.clipboard
              .writeText(text)
              .then(() => toast.success(c("نُسخ النص", "Text copied")))
          }
        >
          <Copy /> {c("نسخ", "Copy")}
        </Button>
        <Button
          size="sm"
          disabled={!changed || saving}
          onClick={async () => {
            setSaving(true);
            try {
              await saveOcrText(check.id, text);
              toast.success(c("حُفظ التصحيح", "Correction saved"));
            } catch (e) {
              toast.error(e instanceof Error ? e.message : String(e));
            } finally {
              setSaving(false);
            }
          }}
        >
          <Save /> {c("حفظ التصحيح", "Save correction")}
        </Button>
        {check.editedAt && (
          <span className="text-xs text-muted-foreground">
            {c(
              "عدّله مدقق؛ النص الأصلي محفوظ.",
              "Corrected by a fact-checker; the original text is kept.",
            )}
          </span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {c(
          "نص مستخرج آلياً قد يحتوي أخطاء — ليس حقيقة متحققاً منها.",
          "Machine-read text that may contain errors — not a verified fact.",
        )}
      </p>
    </div>
  );
}

/** What the score says in words. The limits (30% and 70%) are ours, not the tools' (DECISIONS.md #59). */
function scoreText(score: number, signs: "ai" | "editing", c: C) {
  const value = Math.round(score * 100);
  const level = value < 30 ? 0 : value <= 70 ? 1 : 2;
  const texts: [string, string][] =
    signs === "ai"
      ? [
          ["علامات قليلة على الذكاء الاصطناعي", "Few signs of AI"],
          ["النتيجة غير واضحة", "Unclear result"],
          ["علامات قوية على الذكاء الاصطناعي", "Strong signs of AI"],
        ]
      : [
          ["علامات قليلة على التعديل", "Few signs of editing"],
          ["النتيجة غير واضحة", "Unclear result"],
          ["علامات قوية على التعديل", "Strong signs of editing"],
        ];
  return `${c(...texts[level]!)} (${percent(score)})`;
}

/** The first check's own label; anything else it may send is not shown. */
const LABELS: Record<string, [string, string]> = {
  FAKE: ["يُرجَّح أنها من صنع الذكاء الاصطناعي أو معدّلة به", "Likely made or changed by AI"],
  SUSPICIOUS: ["مشتبه بها", "Suspicious"],
  AUTHENTIC: ["لم تجد الأداة علامات واضحة", "The tool found no clear signs"],
};

function AiBody({ check, c }: { check: ImageCheck; c: C }) {
  const label = check.label ? LABELS[check.label.toUpperCase()] : undefined;
  if (check.score === null && !label) return null;
  return (
    <div className="space-y-2 text-sm">
      {check.score !== null && <p className="font-medium">{scoreText(check.score, "ai", c)}</p>}
      {label && (
        <p>
          <span className="text-muted-foreground">{c("تصنيف الأداة: ", "The tool's label: ")}</span>
          {c(...label)}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {check.score !== null &&
          c(
            "النسبة تقدير للصورة كلها، وليست مقدار الجزء المصنوع بالذكاء الاصطناعي. ",
            "The percentage is an estimate for the whole photo, not the share of it made by AI. ",
          )}
        {c(
          "قد تخطئ الأداة، خاصة مع الصور المضغوطة ولقطات الشاشة. النسبة المنخفضة لا تثبت أن الصورة حقيقية، والمرتفعة لا تثبت أنها مصنوعة.",
          "The tool can be wrong, especially with compressed images and screenshots. A low score does not prove the photo is real, and a high one does not prove it is AI-made.",
        )}
      </p>
    </div>
  );
}

/** The map of suspected areas beside the original, and the score in words (DEFAME DECISIONS.md #60). */
function EditedAreasBody({
  check,
  originalUrl,
  c,
}: {
  check: ImageCheck;
  originalUrl?: string;
  c: C;
}) {
  if (check.status !== "completed") return null;
  return (
    <div className="space-y-2 text-sm">
      {check.score !== null && (
        <p className="font-medium">{scoreText(check.score, "editing", c)}</p>
      )}
      {check.imageUrl && (
        <div className="grid gap-3 sm:grid-cols-2">
          {originalUrl && (
            <figure>
              <img
                src={originalUrl}
                alt={c("الصورة الأصلية", "Original image")}
                className="max-h-72 w-full rounded-lg object-contain ring-1 ring-border"
              />
              <figcaption className="mt-1 text-xs text-muted-foreground">
                {c("الأصلية", "Original")}
              </figcaption>
            </figure>
          )}
          <figure>
            <img
              src={check.imageUrl}
              alt={c("خريطة المواضع المشتبه بتعديلها", "Map of areas suspected of editing")}
              className="max-h-72 w-full rounded-lg bg-black object-contain ring-1 ring-border"
            />
            <figcaption className="mt-1 text-xs text-muted-foreground">
              {c("الأحمر: مواضع يُشتبه بتعديلها", "Red: areas suspected of editing")}
            </figcaption>
          </figure>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {c(
          "النسبة تقدير للصورة كلها، وليست مقدار الجزء المعدّل. قد تخطئ الأداة، خاصة مع الصور المضغوطة ولقطات الشاشة والتصاميم المركّبة. النسبة المنخفضة لا تثبت أن الصورة غير معدّلة، والمرتفعة لا تثبت أنها معدّلة.",
          "The percentage is an estimate for the whole photo, not the share of it that was edited. The tool can be wrong, especially with compressed images, screenshots and designed graphics. A low score does not prove the photo is unedited, and a high one does not prove it was edited.",
        )}
      </p>
    </div>
  );
}

function CheckCard({ check, originalUrl, c }: { check: ImageCheck; originalUrl?: string; c: C }) {
  const [ar, en] = CHECK_NAMES[check.check];
  const reason = STATUS_REASONS[check.status];
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-sm font-semibold">{c(ar, en)}</h3>
        <StatusBadge status={check.status} c={c} />
      </header>
      {check.check === "ocr" && <OcrBody check={check} c={c} />}
      {(check.check === "ai_detection" || check.check === "community_forensics") && (
        <AiBody check={check} c={c} />
      )}
      {check.check === "trufor" && (
        <EditedAreasBody check={check} c={c} {...(originalUrl ? { originalUrl } : {})} />
      )}
      {check.status === "pending" && (
        <p className="text-sm text-muted-foreground">
          {c(
            "ما زالت الأداة تحلل الصورة؛ حدّث بعد قليل.",
            "The tool is still analysing the image; refresh in a moment.",
          )}
        </p>
      )}
      {reason && <p className="mt-2 text-xs text-muted-foreground">{c(...reason)}</p>}
    </section>
  );
}

/** The "Image checks" section of a claim with an image. */
export function ImageChecks({ claimId, originalUrl }: { claimId: string; originalUrl?: string }) {
  const { lang } = useI18n();
  const c: C = (ar, en) => (lang === "ar" ? ar : en);
  const query = useImageChecks(claimId);
  const [busy, setBusy] = useState(false);
  const checks = query.data ?? [];
  const pending = checks.some((x) => x.check === "ai_detection" && x.status === "pending");
  const running = checks.some((x) => x.status === "running");

  async function act(kind: "run" | "refresh") {
    setBusy(true);
    try {
      await (kind === "run" ? runImageChecks : refreshImageChecks)({ data: { claimId } });
      void query.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`image-checks-${claimId}`} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ScanSearch className="size-4 text-primary" />
        <h2 id={`image-checks-${claimId}`} className="flex-1 text-base font-semibold">
          {c("فحوص الصورة", "Image checks")}
        </h2>
        {pending && (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void act("refresh")}>
            <RefreshCw /> {c("تحديث النتيجة", "Refresh result")}
          </Button>
        )}
        {!running && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void act("run")}>
            <RefreshCw />{" "}
            {checks.length
              ? c("إعادة الفحص", "Run again")
              : c("تشغيل فحوص الصورة", "Run image checks")}
          </Button>
        )}
      </div>
      <p className="border-s-2 border-primary bg-primary-soft/40 p-3 text-xs leading-6 text-accent-foreground">
        {c(
          "أدلة داعمة للمراجعة فقط. لا تحدد هذه الأدوات إن كان الادعاء صحيحاً أو زائفاً أو مضللاً؛ الحكم النهائي يضعه المدقق بناءً على مصادر موثوقة يمكن التحقق منها.",
          "Supporting evidence for review only. These tools do not decide whether the claim is true, false or misleading; the fact-checker sets the final verdict from reliable, verifiable sources.",
        )}
      </p>
      {query.isLoading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />{" "}
          {c("جارٍ التحميل…", "Loading…")}
        </p>
      )}
      {query.error && (
        <p role="alert" className="text-sm text-destructive">
          {c("تعذر تحميل فحوص الصورة.", "The image checks could not be loaded.")}
        </p>
      )}
      {!query.isLoading && !query.error && checks.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {c("لم تُشغَّل فحوص لهذه الصورة بعد.", "No checks have run on this image yet.")}
        </p>
      )}
      {checks.map((check) => (
        <CheckCard key={check.id} check={check} c={c} {...(originalUrl ? { originalUrl } : {})} />
      ))}
    </section>
  );
}

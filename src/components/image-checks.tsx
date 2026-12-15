/**
 * "Image checks": OCR, AI-image detection, provenance and ELA for a claim's image
 * (DECISIONS.md #33). Every result is labelled as supporting evidence for review: the tools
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
  ocr: ["النص في الصورة (OCR)", "Text in the image (OCR)"],
  ai_detection: [
    "كشف الصور المولّدة أو المعدّلة بالذكاء الاصطناعي",
    "AI-generated or AI-manipulated image detection",
  ],
  provenance: ["مصدر الصورة وبيانات الاعتماد (C2PA)", "Provenance and Content Credentials (C2PA)"],
  ela: ["تحليل مستوى الخطأ (ELA)", "Error Level Analysis (ELA)"],
  trufor: [
    "كشف التلاعب وتحديد مواضعه (TruFor)",
    "Manipulation detection and localisation (TruFor)",
  ],
};

const STATUS_NAMES: Record<CheckStatus, [string, string]> = {
  running: ["قيد التشغيل…", "Running…"],
  completed: ["للمراجعة", "For review"],
  no_result: ["لا نتيجة", "Nothing found"],
  pending: ["قيد التحليل لدى المزوّد", "Pending at the provider"],
  inconclusive: ["غير حاسم", "Inconclusive"],
  unsupported: ["غير متاح لهذه الصورة", "Unavailable for this image"],
  not_configured: ["غير مفعّل", "Not configured"],
  failed: ["فشل", "Failed"],
};

const PROVIDER_NAMES: Record<string, string> = {
  google_vision: "Google Cloud Vision",
  reality_defender: "Reality Defender",
  c2pa: "C2PA + metadata",
  local: "DEFAME (local)",
  trufor: "TruFor (GRIP-UNINA)",
};

const STATUS_STYLES: Partial<Record<CheckStatus, string>> = {
  completed: "bg-primary/10 text-primary",
  failed: "bg-destructive/10 text-destructive",
  inconclusive: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
};

function StatusBadge({ status, c }: { status: CheckStatus; c: C }) {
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

function DetectionBody({ check, c }: { check: ImageCheck; c: C }) {
  if (check.score === null && !check.label) return null;
  const source = check.details["likely_source"];
  return (
    <div className="space-y-2 text-sm">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {check.label && (
          <>
            <dt className="text-muted-foreground">{c("تصنيف المزوّد", "Provider's label")}</dt>
            <dd className="font-medium" dir="ltr">
              {check.label}
            </dd>
          </>
        )}
        {check.score !== null && (
          <>
            <dt className="text-muted-foreground">{c("الدرجة", "Score")}</dt>
            <dd className="font-medium tabular-nums">{percent(check.score)}</dd>
          </>
        )}
        {typeof source === "string" && source && (
          <>
            <dt className="text-muted-foreground">{c("المولّد المحتمل", "Likely generator")}</dt>
            <dd dir="ltr">{source}</dd>
          </>
        )}
      </dl>
      <p className="text-xs text-muted-foreground">
        {c(
          "درجات الكشف تقديرات وقد تكون خاطئة، خاصة مع الصور المضغوطة ولقطات الشاشة. لا تحدد صحة الادعاء.",
          "Detector scores are estimates and may be wrong, especially for compressed images and screenshots. They do not decide whether the claim is true.",
        )}
      </p>
    </div>
  );
}

type Credentials = {
  claim_generator?: string;
  signed_by?: string;
  signed_at?: string;
  generative_ai?: boolean;
  edited?: boolean;
  actions?: { action?: string; software?: string; digital_source_type?: string }[];
  validation_issues?: string[];
};

function ProvenanceBody({ check, c }: { check: ImageCheck; c: C }) {
  const credentials = check.details["credentials"] as Credentials | null | undefined;
  const metadata =
    (check.details["metadata"] as { tags?: Record<string, string> } | undefined)?.tags ?? {};
  return (
    <div className="space-y-3 text-sm">
      {credentials ? (
        <div className="space-y-2">
          {(credentials.generative_ai || credentials.edited) && (
            <p className="rounded-lg bg-amber-500/10 p-2 text-amber-800 dark:text-amber-200">
              {credentials.generative_ai
                ? c(
                    "تسجّل بيانات الاعتماد استخدام الذكاء الاصطناعي التوليدي.",
                    "The credentials record generative AI use.",
                  )
                : c(
                    "تسجّل بيانات الاعتماد عمليات تعديل.",
                    "The credentials record editing actions.",
                  )}
            </p>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {credentials.claim_generator && (
              <>
                <dt className="text-muted-foreground">{c("الأداة", "Tool")}</dt>
                <dd dir="ltr">{credentials.claim_generator}</dd>
              </>
            )}
            {credentials.signed_by && (
              <>
                <dt className="text-muted-foreground">{c("الموقّع", "Signed by")}</dt>
                <dd dir="ltr">{credentials.signed_by}</dd>
              </>
            )}
            {credentials.signed_at && (
              <>
                <dt className="text-muted-foreground">{c("تاريخ التوقيع", "Signed at")}</dt>
                <dd dir="ltr">{credentials.signed_at}</dd>
              </>
            )}
          </dl>
          {!!credentials.actions?.length && (
            <ul className="list-disc space-y-1 ps-5" dir="ltr">
              {credentials.actions.map((a, i) => (
                <li key={i}>
                  {a.action}
                  {a.software ? ` — ${a.software}` : ""}
                  {a.digital_source_type ? ` (${a.digital_source_type})` : ""}
                </li>
              ))}
            </ul>
          )}
          {!!credentials.validation_issues?.length && (
            <p className="text-xs text-destructive" dir="ltr">
              {c("مشكلات التحقق من التوقيع: ", "Signature validation issues: ")}
              {credentials.validation_issues.join(", ")}
            </p>
          )}
        </div>
      ) : (
        <p className="font-medium">{c("لم يُعثر على بيانات اعتماد.", "No credentials found.")}</p>
      )}
      {Object.keys(metadata).length > 0 && (
        <details>
          <summary className="cursor-pointer text-muted-foreground">
            {c("بيانات الصورة الوصفية", "Image metadata")}
          </summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs" dir="ltr">
            {Object.entries(metadata).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="break-all">{v}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <p className="text-xs text-muted-foreground">
        {c(
          "هذه بيانات مصدر مسجّلة في الملف، وليست حكماً. غيابها شائع (تحذفها مواقع التواصل) ولا يعني أن الصورة أصلية أو معدّلة.",
          "This is provenance metadata recorded in the file, not a judgement. Its absence is common (social media strips it) and does not mean the image is authentic or edited.",
        )}
      </p>
    </div>
  );
}

function ElaBody({ check, originalUrl, c }: { check: ImageCheck; originalUrl?: string; c: C }) {
  if (check.status !== "completed" || !check.imageUrl) return null;
  // ELA is made for JPEG; other formats run too but read differently (DEFAME DECISIONS.md #59)
  const limited = check.details["reliability"] === "limited";
  const format =
    typeof check.details["format"] === "string" ? (check.details["format"] as string) : "";
  return (
    <div className="space-y-2">
      {limited && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          {c(
            `هذه الصورة بصيغة ${format}، لا JPEG، فقراءة ELA هنا محدودة: صورة لم تُحفظ JPEG من قبل (مثل لقطة شاشة) تظهر فيها الحواف والنصوص فاتحة في كل مكان. اعتمد على هذا العرض أقل من المعتاد.`,
            `This image is ${format}, not JPEG, so ELA is limited here: an image never saved as JPEG (such as a screenshot) shows edges and text bright everywhere. Rely on this view less than usual.`,
          )}
        </p>
      )}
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
            alt={c("عرض تحليل مستوى الخطأ", "Error Level Analysis view")}
            className="max-h-72 w-full rounded-lg bg-black object-contain ring-1 ring-border"
          />
          <figcaption className="mt-1 text-xs text-muted-foreground">ELA</figcaption>
        </figure>
      </div>
      <p className="text-xs text-muted-foreground">
        {c(
          "مؤشر بصري يحتاج تفسيراً بشرياً: المناطق الأفتح أعيد ضغطها بشكل مختلف، لكن الحواف والنصوص تظهر فاتحة أيضاً. لا يثبت التعديل ولا الأصالة.",
          "A visual clue that needs human interpretation: brighter areas were compressed differently, but edges and text also look bright. It proves neither editing nor authenticity.",
        )}
      </p>
    </div>
  );
}

/** TruFor's map beside the original, its score as an estimate, and how to read it (DEFAME DECISIONS.md #60). */
function TruForBody({ check, originalUrl, c }: { check: ImageCheck; originalUrl?: string; c: C }) {
  if (check.status !== "completed") return null;
  return (
    <div className="space-y-2 text-sm">
      {check.score !== null && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">
            {c("درجة السلامة (تقدير)", "Integrity score (estimate)")}
          </dt>
          <dd className="font-medium tabular-nums">{percent(check.score)}</dd>
        </dl>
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
              alt={c("خريطة المواضع المشتبه بها من TruFor", "TruFor map of suspected areas")}
              className="max-h-72 w-full rounded-lg bg-black object-contain ring-1 ring-border"
            />
            <figcaption className="mt-1 text-xs text-muted-foreground">
              {c("الأحمر: مواضع يشتبه بها النموذج", "Red: areas the model suspects")}
            </figcaption>
          </figure>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {c(
          "تقدير من نموذج مدرَّب وقد يخطئ: كلما ارتفعت الدرجة زادت علامات التلاعب التي يراها، والمناطق الحمراء هي حيث يراها. الضغط الشديد ولقطات الشاشة والصور المركّبة عمداً قد تعطي نتائج خاطئة. لا يثبت التعديل ولا الأصالة.",
          "An estimate from a trained model, and it can be wrong: a higher score means more signs of manipulation, and red areas are where it sees them. Heavy compression, screenshots and openly composited images can mislead it. It proves neither editing nor authenticity.",
        )}
      </p>
    </div>
  );
}

function CheckCard({ check, originalUrl, c }: { check: ImageCheck; originalUrl?: string; c: C }) {
  const [ar, en] = CHECK_NAMES[check.check];
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-sm font-semibold">{c(ar, en)}</h3>
        {check.provider && check.provider !== "none" && (
          <span className="text-xs text-muted-foreground" dir="ltr">
            {PROVIDER_NAMES[check.provider] ?? check.provider}
          </span>
        )}
        <StatusBadge status={check.status} c={c} />
      </header>
      {check.check === "ocr" && <OcrBody check={check} c={c} />}
      {check.check === "ai_detection" && <DetectionBody check={check} c={c} />}
      {check.check === "provenance" && check.status !== "running" && (
        <ProvenanceBody check={check} c={c} />
      )}
      {check.check === "ela" && (
        <ElaBody check={check} c={c} {...(originalUrl ? { originalUrl } : {})} />
      )}
      {check.check === "trufor" && (
        <TruForBody check={check} c={c} {...(originalUrl ? { originalUrl } : {})} />
      )}
      {check.status === "pending" && (
        <p className="text-sm text-muted-foreground">
          {c(
            "ما زال المزوّد يحلل الصورة؛ حدّث بعد قليل.",
            "The provider is still analysing the image; refresh in a moment.",
          )}
        </p>
      )}
      {check.error && (
        <p className="mt-2 text-xs text-muted-foreground" dir="auto">
          {check.error}
        </p>
      )}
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

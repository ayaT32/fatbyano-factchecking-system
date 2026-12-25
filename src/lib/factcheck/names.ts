import { choicesOf } from "./types";
import type { ClaimType, Choice, Mode, Phase, PausePoint, ReviewStatus, ToolId } from "./types";

type Pair = { ar: string; en: string };

/** What DEFAME is doing right now, for the live "thinking" line (DECISIONS.md #35). The detail
 * (a search query) is added after a colon. Keys follow DEFAME's defame/claim_steps.py. */
export const LIVE_STEP_NAMES: Record<string, Pair> = {
  planning: { ar: "يخطط لخطوات التحقق", en: "Planning the checks" },
  searching: { ar: "يبحث", en: "Searching" },
  image_search: { ar: "يبحث عن الصورة في الويب", en: "Searching the web for the image" },
  geolocating: { ar: "يحاول تحديد موقع الصورة", en: "Trying to place the image" },
  detecting_manipulation: { ar: "يفحص الصورة بحثًا عن تلاعب", en: "Checking the image for edits" },
  reading_metadata: { ar: "يقرأ البيانات الوصفية للصورة", en: "Reading the image metadata" },
  extracting_text: { ar: "يستخرج النص من الصورة", en: "Reading the text in the image" },
  acting: { ar: "يشغّل أداة", en: "Running a tool" },
  analysing: { ar: "يحلل الأدلة", en: "Analysing the evidence" },
  judging: { ar: "يزن الأدلة لكل جزء من الادعاء", en: "Weighing the evidence for each part" },
  reviewing_plan: { ar: "المراجع يراجع الخطة", en: "The Reviewer is checking the plan" },
  reviewer_actions: {
    ar: "المراجع يجمع أدلة ناقصة",
    en: "The Reviewer is gathering missing evidence",
  },
  reviewing_evidence: { ar: "المراجع يراجع الأدلة", en: "The Reviewer is checking the evidence" },
  reviewing_analysis: { ar: "المراجع يراجع التحليل", en: "The Reviewer is checking the analysis" },
  reviewing_verdict: { ar: "المراجع يراجع الحكم", en: "The Reviewer is checking the verdict" },
  summarizing: { ar: "يكتب التبرير", en: "Writing the justification" },
  summarizing_research: { ar: "يلخّص ما تقوله المصادر", en: "Summarising what the sources say" },
  writing_report: { ar: "يكتب التقرير", en: "Writing the report" },
};

/** "Searching: turmeric diabetes" or "Analysing the evidence"; unknown kinds read as working. */
export function liveStepText(step: { kind: string; detail?: string }, lang: "ar" | "en"): string {
  const name = LIVE_STEP_NAMES[step.kind] ?? { ar: "يعمل", en: "Working" };
  return step.detail ? `${name[lang]}: ${step.detail}` : name[lang];
}

/** Health Claim / General Claim (DECISIONS.md #34). */
export const CLAIM_TYPE_NAMES: Record<ClaimType, Pair & { hintAr: string; hintEn: string }> = {
  general: {
    ar: "ادعاء عام",
    en: "General claim",
    hintAr: "السياق الأصلي ومصادر مستقلة، مع أدوات الصور عند الحاجة",
    hintEn: "Original context and independent sources, with image tools when useful",
  },
  health: {
    ar: "ادعاء صحي",
    en: "Health claim",
    hintAr: "الإرشادات السريرية والمراجعات المنهجية والدراسات على البشر أولاً",
    hintEn: "Clinical guidelines, systematic reviews and human studies first",
  },
};

/** The search pause of a research-only health claim (#51): trusted health sites, no image step. */
export const HEALTH_SEARCH_HINT: Pair = {
  ar: "يتوقف بعد البحث في المواقع الصحية الموثوقة لتراجع المصادر أو تغيّر كلمات البحث",
  en: "Pauses after the search of trusted health sites: check the sources or change the search",
};

/** The review choices (tick any; none is "auto"). DECISIONS.md #32, #46. */
export const CHOICE_NAMES: Record<Choice, Pair & { hintAr: string; hintEn: string }> = {
  plan: {
    ar: "بعد الخطة",
    en: "After the plan",
    hintAr: "يتوقف بعد الخطة الأولى لتعتمدها أو تعدّلها بملاحظاتك",
    hintEn: "Pauses after the first plan: approve it or give feedback",
  },
  search: {
    ar: "بعد البحث",
    en: "After the search",
    hintAr:
      "يتوقف بعد البحث لتراجع المصادر أو تغيّر كلمات البحث، ثم بعد البحث العكسي عن الصورة إن وُجدت",
    hintEn:
      "Pauses after the search: check the sources or change the search; then after the reverse image search, if there is an image",
  },
  verdict: {
    ar: "بعد الحكم",
    en: "After the verdict",
    hintAr: "يتوقف بعد الحكم، سواء كان «معلومات غير كافية» أم لا",
    hintEn: "Pauses after the verdict, whether it is NEI or not",
  },
  disagreement: {
    ar: "عند الخلاف",
    en: "At a disagreement",
    hintAr: "يتوقف إذا اختلف حكم الوكيل وحكم المراجع، وتقرر أنت التصنيف",
    hintEn: "Pauses when the agent and the Reviewer disagree: you decide the label",
  },
};

/** What the AI gives at the end (DECISIONS.md #49). */
export const OUTPUT_NAMES: Record<
  "verdict" | "research",
  Pair & { hintAr: string; hintEn: string }
> = {
  verdict: {
    ar: "فحص كامل",
    en: "Full fact-check",
    hintAr: "يبحث ويحلل ويقترح حكماً",
    hintEn: "Searches, analyses and suggests a verdict",
  },
  research: {
    ar: "بحث فقط",
    en: "Research only",
    hintAr: "يبحث ويلخّص المصادر بلا حكم؛ الحكم لك",
    hintEn: "Searches and summarises the sources without a verdict; you decide",
  },
};

export const AUTO_NAME: Pair & { hintAr: string; hintEn: string } = {
  ar: "تلقائي",
  en: "Auto",
  hintAr: "بلا توقف؛ أي خلاف يصبح «معلومات غير كافية»",
  hintEn: "No pauses; any disagreement becomes NEI",
};

/** A mode's name for the pill and the history, e.g. "بعد الخطة + عند الخلاف" or "تلقائي". */
export function modeName(mode: Mode | null | undefined, lang: "ar" | "en"): string {
  const choices = choicesOf(mode);
  if (!choices.length) return lang === "ar" ? AUTO_NAME.ar : AUTO_NAME.en;
  return choices.map((c) => (lang === "ar" ? CHOICE_NAMES[c].ar : CHOICE_NAMES[c].en)).join(" + ");
}

export const PHASE_NAMES: Record<Phase, Pair> = {
  planning: { ar: "يخطط الوكيل…", en: "Planning…" },
  gathering_evidence: { ar: "يجمع الأدلة…", en: "Gathering evidence…" },
  analysing: { ar: "يحلل الأدلة…", en: "Analysing…" },
  reviewing: { ar: "يراجع المراجع…", en: "The Reviewer is checking…" },
  finalizing: { ar: "يكتب التقرير…", en: "Writing the report…" },
};

/** The phases as checklist items (the status line's list). */
export const PHASE_STEP_NAMES: Record<Phase, Pair> = {
  planning: { ar: "التخطيط", en: "Plan the checks" },
  gathering_evidence: { ar: "جمع الأدلة", en: "Gather evidence" },
  analysing: { ar: "تحليل الأدلة والحكم", en: "Analyse and judge" },
  reviewing: { ar: "مراجعة المراجع", en: "Reviewer's double check" },
  finalizing: { ar: "كتابة التقرير", en: "Write the report" },
};

export const PAUSE_TITLES: Record<PausePoint, Pair> = {
  plan: { ar: "راجع الخطة قبل التنفيذ", en: "Check the plan before it runs" },
  search: {
    ar: "راجع نتائج البحث قبل تحليلها",
    en: "Check the search results before the analysis",
  },
  image: {
    ar: "راجع نتائج البحث العكسي عن الصورة",
    en: "Check the reverse image search results",
  },
  disagree: { ar: "الوكيل والمراجع مختلفان", en: "The agent and the Reviewer disagree" },
  nei: { ar: "لا توجد نتيجة تلقائية", en: "No automatic conclusion" },
  verdict: { ar: "راجع الحكم المتفق عليه", en: "Check the agreed verdict" },
};

export const TOOL_NAMES: Record<ToolId, Pair & { hintAr: string; hintEn: string }> = {
  web_search: {
    ar: "بحث الويب",
    en: "Web search",
    hintAr: "Google عبر SerpApi",
    hintEn: "Google via SerpApi",
  },
  reverse_image: {
    ar: "البحث العكسي عن الصور",
    en: "Reverse image search",
    hintAr: "Google Vision",
    hintEn: "Google Vision",
  },
  geolocation: {
    ar: "تحديد الموقع",
    en: "Geolocation",
    hintAr: "مواقع محتملة، لا إحداثيات مؤكدة",
    hintEn: "Likely places, not confirmed coordinates",
  },
  manipulation: {
    ar: "كشف التلاعب",
    en: "Manipulation detector",
    hintAr: "TruFor: تعديل رقمي أو توليد بالذكاء الاصطناعي",
    hintEn: "TruFor: digital edits or AI generation",
  },
  metadata: {
    ar: "بيانات الصورة الوصفية",
    en: "Image metadata",
    hintAr: "ExifTool: التاريخ والجهاز والموقع",
    hintEn: "ExifTool: date, device, location",
  },
  ocr: {
    ar: "استخراج النص (OCR)",
    en: "Text extraction (OCR)",
    hintAr: "للمدقق فقط: قارنه بالصورة الأصلية",
    hintEn: "For you only: check it against the original image",
  },
  image_checks: {
    ar: "فحوص الصورة",
    en: "Image checks",
    hintAr: "كشف الصور المولّدة، بيانات الاعتماد، ELA (للمدقق فقط)",
    hintEn: "AI detection, credentials, ELA (for you only)",
  },
};

/** How the final verdict was reached (claims.settled_by). */
export const SETTLED_NAMES: Record<"agreement" | "agent" | "human" | "unresolved", Pair> = {
  agreement: { ar: "اتفق الوكيل والمراجع", en: "The agent and the Reviewer agreed" },
  agent: { ar: "قرره الوكيل (المراجع متوقف)", en: "Decided by the agent (Reviewer off)" },
  human: { ar: "قرره المدقق", en: "Decided by the fact-checker" },
  unresolved: { ar: "لم يُحسم: يحتاج إلى مدقق", en: "Unresolved: needs a fact-checker" },
};

export const STEP_NAMES: Record<"plan" | "evidence" | "analysis" | "verdict", Pair> = {
  plan: { ar: "الخطة", en: "Plan" },
  evidence: { ar: "الأدلة", en: "Evidence" },
  analysis: { ar: "التحليل", en: "Analysis" },
  verdict: { ar: "الحكم", en: "Verdict" },
};

export const REVIEW_NAMES: Record<ReviewStatus, Pair & { tone: string }> = {
  approved: {
    ar: "معتمد",
    en: "Approved",
    tone: "bg-verdict-true/10 text-verdict-true ring-verdict-true/30",
  },
  incomplete: {
    ar: "ناقص",
    en: "Incomplete",
    tone: "bg-verdict-missing-context/10 text-verdict-missing-context ring-verdict-missing-context/30",
  },
  misleading: {
    ar: "مضلل",
    en: "Misleading",
    tone: "bg-verdict-misleading/10 text-verdict-misleading ring-verdict-misleading/30",
  },
  flagged: {
    ar: "ملاحظة",
    en: "Flagged",
    tone: "bg-verdict-false/10 text-verdict-false ring-verdict-false/30",
  },
  not_reviewed: {
    ar: "لم يُراجع",
    en: "Not reviewed",
    tone: "bg-muted text-muted-foreground ring-border",
  },
};

/** A link that opens the page at the quote and highlights it (a text fragment, `#:~:text=`; Chrome,
 * Edge and Safari). Same rule as DEFAME's `quote_link` (DEFAME DECISIONS.md #68). */
export function quoteLink(url: string, quote: string) {
  const words = quote.split(/\s+/).filter(Boolean);
  const part = (ws: string[]) => encodeURIComponent(ws.join(" ")).replace(/-/g, "%2D");
  const fragment =
    words.length <= 10 ? part(words) : `${part(words.slice(0, 5))},${part(words.slice(-4))}`;
  return `${url.split("#")[0]}#:~:text=${fragment}`;
}

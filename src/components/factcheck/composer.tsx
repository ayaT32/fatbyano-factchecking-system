import { useRef, useState } from "react";
import {
  ArrowUp,
  CalendarDays,
  Check,
  ChevronDown,
  HeartPulse,
  ImagePlus,
  Newspaper,
  Loader2,
  Plus,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import {
  AUTO_NAME,
  CHOICE_NAMES,
  CLAIM_TYPE_NAMES,
  HEALTH_SEARCH_HINT,
  OUTPUT_NAMES,
  TOOL_NAMES,
  modeName,
} from "@/lib/factcheck/names";
import {
  CHOICES,
  CLAIM_TYPES,
  MODELS,
  TOOLS,
  DEFAULT_TOOLS,
  healthDefaultTools,
  SWITCHABLE_TOOLS,
  modeOf,
  offersChoice,
  type Choice,
  type ClaimType,
  type StartInput,
  type ToolId,
} from "@/lib/factcheck/types";

const MAX_IMAGE_MB = 5;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

export function Composer({
  onSubmit,
  initialText = "",
}: {
  onSubmit: (input: StartInput) => Promise<void>;
  initialText?: string;
}) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [text, setText] = useState(initialText);
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  // On by default, except geolocation, which loads a large model (DEFAME DECISIONS.md #46)
  const [tools, setTools] = useState<ToolId[]>([...DEFAULT_TOOLS]);
  // Health Claim or General Claim (DECISIONS.md #34); both offer the same tools, with different
  // defaults (#45)
  const [claimType, setClaimType] = useState<ClaimType>("general");
  // Where to pause for the human: any of the choices; none = "auto", the default (#32)
  const [choices, setChoices] = useState<Choice[]>([]);
  // Only search and summarise, without an AI verdict (#49)
  const [researchChosen, setResearchOnly] = useState(false);
  const researchOnly = researchChosen; // general and health claims (#49, #51)
  // A pause that isn't offered is hidden but keeps its tick, which counts again once it is
  const offered = (choice: Choice) => offersChoice(choice, claimType, researchOnly);
  const mode = modeOf(choices.filter(offered));
  const [model, setModel] = useState(MODELS[0]?.id ?? "");
  const [claimDate, setClaimDate] = useState(""); // YYYY-MM-DD, optional
  // The AI Reviewer: on by default; off = the agent's verdict is final (DECISIONS.md #30)
  const [reviewer, setReviewer] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const today = new Date().toLocaleDateString("en-CA"); // local date as YYYY-MM-DD

  function choose(file: File | undefined) {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_MB * 1024 * 1024) {
      setError(
        c(
          `اختر صورة PNG أو JPG أو WebP لا تتجاوز ${MAX_IMAGE_MB} ميغابايت.`,
          `Choose a PNG, JPG or WebP image under ${MAX_IMAGE_MB} MB.`,
        ),
      );
      return;
    }
    setError("");
    setImage(file);
    setPreview(URL.createObjectURL(file));
    // Health claims: OCR comes on with an image (DECISIONS.md #45)
    if (claimType === "health")
      setTools((prev) => (prev.includes("ocr") ? prev : [...prev, "ocr"]));
  }

  function removeImage() {
    if (preview) URL.revokeObjectURL(preview);
    setImage(null);
    setPreview(null);
    if (claimType === "health") setTools((prev) => prev.filter((t) => t !== "ocr"));
  }

  // Switching the claim type resets the tools to that type's defaults (DECISIONS.md #45)
  function chooseClaimType(type: ClaimType) {
    if (type === claimType) return;
    setClaimType(type);
    setTools(type === "health" ? healthDefaultTools(image !== null) : [...DEFAULT_TOOLS]);
  }

  async function submit() {
    if (busy || (!text.trim() && !image)) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit({
        text: text.trim(),
        mode,
        tools,
        model,
        reviewer: reviewer && !researchOnly, // nothing to review without a verdict
        claimType,
        researchOnly,
        ...(image ? { image } : {}),
        ...(claimDate ? { claimDate } : {}),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : c("تعذر بدء الفحص.", "Could not start the check."));
      setBusy(false);
    }
  }

  const pauses = modeName(mode, lang === "ar" ? "ar" : "en");
  const research = c(OUTPUT_NAMES.research.ar, OUTPUT_NAMES.research.en);
  const modeLabel = !researchOnly ? pauses : mode === "auto" ? research : `${research} + ${pauses}`;
  const toggleChoice = (choice: Choice) =>
    setChoices((prev) =>
      prev.includes(choice) ? prev.filter((x) => x !== choice) : [...prev, choice],
    );
  const modelName = MODELS.find((m) => m.id === model)?.name;
  const toggleTool = (tool: ToolId, on: boolean) =>
    setTools((prev) =>
      on ? [...prev.filter((t) => t !== tool), tool] : prev.filter((t) => t !== tool),
    );

  return (
    <div className="w-full">
      <div className="rounded-3xl border bg-card shadow-sm transition focus-within:border-primary/50 focus-within:shadow-md">
        {preview && (
          <div className="flex items-center gap-3 px-4 pt-3">
            <div className="relative">
              <img
                src={preview}
                alt={image?.name ?? ""}
                className="size-16 rounded-xl object-cover ring-1 ring-border"
              />
              <button
                type="button"
                onClick={removeImage}
                aria-label={c("إزالة الصورة", "Remove image")}
                className="absolute -end-2 -top-2 grid size-5 place-items-center rounded-full bg-ink text-ink-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
            <span className="truncate text-xs text-muted-foreground">{image?.name}</span>
          </div>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          onPaste={(e) => {
            const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
            if (file) choose(file);
          }}
          disabled={busy}
          rows={3}
          maxLength={10000}
          dir="auto"
          aria-label={c("الادعاء", "Claim")}
          placeholder={c(
            "الصق الادعاء كما ورد، أو أرفق صورة…",
            "Paste the claim as it appeared, or attach an image…",
          )}
          className="block max-h-60 min-h-24 w-full resize-none bg-transparent px-5 pt-4 text-base leading-7 outline-none placeholder:text-muted-foreground"
        />
        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-3">
          <input
            ref={fileInput}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            className="hidden"
            onChange={(e) => {
              choose(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-9 rounded-full"
                disabled={busy}
                aria-label={c("إضافة", "Add")}
              >
                <Plus className="size-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuCheckboxItem
                checked={reviewer && !researchOnly}
                disabled={researchOnly}
                onCheckedChange={(on) => setReviewer(on === true)}
                onSelect={(e) => e.preventDefault()}
              >
                <span className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 size-4 text-ink" />
                  <span className="flex flex-col">
                    <span>{c("المراجع الذكي", "AI Reviewer")}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {researchOnly
                        ? c("لا يعمل في «بحث فقط»", "Not used in Research only")
                        : c(
                            "يراجع كل خطوة ويصدر حكمًا ثانيًا",
                            "Checks each step and gives a second verdict",
                          )}
                    </span>
                  </span>
                </span>
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => fileInput.current?.click()}>
                <ImagePlus />
                {c("إرفاق صورة", "Attach image")}
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Wrench />
                  {c("الأدوات", "Tools")}
                  <span className="ms-auto text-xs text-muted-foreground">
                    {tools.length}/{TOOLS.length}
                  </span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-72">
                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    {c(
                      "المخطط يختار منها ما يناسب الادعاء",
                      "The planner picks what fits the claim",
                    )}
                  </DropdownMenuLabel>
                  {TOOLS.map((tool) => (
                    <DropdownMenuCheckboxItem
                      key={tool}
                      checked={tools.includes(tool)}
                      onCheckedChange={(on) => toggleTool(tool, on === true)}
                      onSelect={(e) => e.preventDefault()}
                      disabled={!SWITCHABLE_TOOLS.includes(tool)} // web search (with reverse image search) is always on
                    >
                      <span className="flex flex-col">
                        <span>{lang === "ar" ? TOOL_NAMES[tool].ar : TOOL_NAMES[tool].en}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {lang === "ar" ? TOOL_NAMES[tool].hintAr : TOOL_NAMES[tool].hintEn}
                        </span>
                      </span>
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuContent>
          </DropdownMenu>
          {/* Health or General: chosen before the check starts, beside the AI and tools controls */}
          <div
            role="radiogroup"
            aria-label={c("نوع الادعاء", "Claim type")}
            className="inline-flex h-9 items-center rounded-full border bg-muted/60 p-0.5"
          >
            {CLAIM_TYPES.map((type) => {
              const Icon = type === "health" ? HeartPulse : Newspaper;
              const name = CLAIM_TYPE_NAMES[type];
              const selected = claimType === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={busy}
                  onClick={() => chooseClaimType(type)}
                  title={lang === "ar" ? name.hintAr : name.hintEn}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm transition-colors disabled:opacity-50",
                    selected
                      ? "bg-card font-medium text-ink shadow-sm ring-1 ring-border"
                      : "text-muted-foreground hover:text-ink",
                  )}
                >
                  <Icon
                    className={cn("size-4", selected && type === "health" && "text-destructive")}
                  />
                  <span className="hidden sm:inline">{lang === "ar" ? name.ar : name.en}</span>
                  <span className="sm:hidden">
                    {type === "health" ? c("صحي", "Health") : c("عام", "General")}
                  </span>
                </button>
              );
            })}
          </div>
          {/* The claim's date (optional): DEFAME checks it as of that day */}
          <div className="relative inline-flex items-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const input = dateInput.current;
                if (!input) return;
                try {
                  input.showPicker();
                } catch {
                  input.focus();
                }
              }}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors disabled:opacity-50",
                claimDate
                  ? "border-ink/25 bg-muted pe-8 text-ink"
                  : "border-transparent text-muted-foreground hover:bg-muted hover:text-ink",
              )}
            >
              <CalendarDays className="size-4 text-ink" />
              {claimDate
                ? new Date(`${claimDate}T00:00:00`).toLocaleDateString(
                    lang === "ar" ? "ar" : "en-GB",
                    { day: "numeric", month: "short", year: "numeric" },
                  )
                : c("تاريخ الادعاء", "Claim date")}
            </button>
            {claimDate && (
              <button
                type="button"
                onClick={() => setClaimDate("")}
                disabled={busy}
                aria-label={c("إزالة التاريخ", "Clear the date")}
                className="absolute end-2 grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-ink/10 hover:text-ink"
              >
                <X className="size-3" />
              </button>
            )}
            <input
              ref={dateInput}
              type="date"
              value={claimDate}
              max={today}
              onChange={(e) => setClaimDate(e.target.value > today ? today : e.target.value)}
              tabIndex={-1}
              aria-label={c("تاريخ الادعاء", "Claim date")}
              className="pointer-events-none absolute bottom-0 start-0 h-px w-px opacity-0"
            />
          </div>
          {!reviewer && !researchOnly && (
            <button
              type="button"
              onClick={() => setReviewer(true)}
              disabled={busy}
              title={c("إعادة تشغيل المراجع", "Turn the Reviewer back on")}
              className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-ink ring-1 ring-primary/30"
            >
              {c("المراجع متوقف", "Reviewer off")}
            </button>
          )}
          {tools.length < TOOLS.length && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
              {c(
                `${TOOLS.length - tools.length} أداة متوقفة`,
                `${TOOLS.length - tools.length} tool(s) off`,
              )}
            </span>
          )}

          <div className="ms-auto flex items-center gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 rounded-full px-3 text-sm"
                  disabled={busy}
                >
                  {modeLabel}
                  {MODELS.length > 1 && modelName && (
                    <span className="text-muted-foreground">· {modelName}</span>
                  )}
                  <ChevronDown className="size-4 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <>
                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    {c("ماذا تريد من الذكاء الاصطناعي؟", "What should the AI do?")}
                  </DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={researchOnly ? "research" : "verdict"}
                    onValueChange={(v) => setResearchOnly(v === "research")}
                  >
                    {(["verdict", "research"] as const).map((output) => (
                      <DropdownMenuRadioItem
                        key={output}
                        value={output}
                        onSelect={(e) => e.preventDefault()} // keep the menu open
                        className="items-start"
                      >
                        <span className="flex flex-col">
                          <span className="font-medium">
                            {c(OUTPUT_NAMES[output].ar, OUTPUT_NAMES[output].en)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {c(OUTPUT_NAMES[output].hintAr, OUTPUT_NAMES[output].hintEn)}
                          </span>
                        </span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                </>
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  {c(
                    "متى يتوقف للمراجعة البشرية؟ (اختر ما تريد)",
                    "When to pause for you (tick any)",
                  )}
                </DropdownMenuLabel>
                {CHOICES.filter(offered).map((m) => (
                  <DropdownMenuItem
                    key={m}
                    // keep the menu open, so several choices can be ticked
                    onSelect={(e) => {
                      e.preventDefault();
                      toggleChoice(m);
                    }}
                    className="items-start"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border",
                        choices.includes(m)
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-ink/30",
                      )}
                    >
                      {choices.includes(m) && <Check className="size-3" />}
                    </span>
                    <span className="flex flex-col">
                      <span className="font-medium">
                        {lang === "ar" ? CHOICE_NAMES[m].ar : CHOICE_NAMES[m].en}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {m === "search" && claimType === "health"
                          ? c(HEALTH_SEARCH_HINT.ar, HEALTH_SEARCH_HINT.en)
                          : lang === "ar"
                            ? CHOICE_NAMES[m].hintAr
                            : CHOICE_NAMES[m].hintEn}
                      </span>
                      {!reviewer && !researchOnly && m === "disagreement" && (
                        <span className="text-xs text-gold-ink">
                          {c(
                            "المراجع متوقف: لا يوجد خلاف، فلن يتوقف هنا",
                            "Reviewer off: there is no disagreement, so it never pauses here",
                          )}
                        </span>
                      )}
                    </span>
                  </DropdownMenuItem>
                ))}
                {mode === "auto" && !researchOnly && (
                  <p className="px-2 pb-1 text-xs text-muted-foreground">
                    {c(
                      `لا شيء محدد: ${AUTO_NAME.ar} (${AUTO_NAME.hintAr})`,
                      `Nothing ticked: ${AUTO_NAME.en} (${AUTO_NAME.hintEn})`,
                    )}
                  </p>
                )}
                {MODELS.length > 1 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                      {c("النموذج", "Model")}
                    </DropdownMenuLabel>
                    {MODELS.map((m) => (
                      <DropdownMenuItem key={m.id} onSelect={() => setModel(m.id)}>
                        <Check className={cn(m.id !== model && "invisible")} />
                        {m.name}
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              size="icon"
              className="size-9 rounded-full"
              disabled={busy || (!text.trim() && !image)}
              onClick={() => void submit()}
              aria-label={c("ابدأ الفحص", "Start fact-check")}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <ArrowUp className="size-4" />
              )}
            </Button>
          </div>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

import { useRef, useState, type PointerEvent } from "react";
import { Crop, ImageOff, Loader2, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { boxBetween, type FoundImage, type ImageDraft } from "@/lib/factcheck/search-pause";
import { findImageText } from "@/lib/factcheck/server.functions";
import type { Box } from "@/lib/factcheck/types";

const MIN_CROP = 0.05; // a drawn box smaller than this (of each side) is taken as a click

interface TextBox {
  text: string;
  box: Box;
}

const boxStyle = (box: Box) => ({
  left: `${box[0] * 100}%`,
  top: `${box[1] * 100}%`,
  width: `${box[2] * 100}%`,
  height: `${box[3] * 100}%`,
});
const sameBox = (a: Box, b: Box) => a.every((v, i) => v === b[i]);

/**
 * The image pause's editor (DECISIONS.md #50): pick the image to search with (the claim's own or
 * one the search found), crop it by drawing a box, and choose text to paint over. The browser only
 * collects boxes; DEFAME downloads and edits the image, so websites that block showing their
 * images here can still be searched with.
 */
export function ImageEditor({
  claimId,
  claimImageUrl,
  images,
  value,
  busy,
  onChange,
}: {
  claimId: string;
  claimImageUrl?: string | undefined;
  images: FoundImage[];
  value: ImageDraft;
  busy: boolean;
  onChange: (image: ImageDraft) => void;
}) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [tool, setTool] = useState<"crop" | "text">("crop");
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [texts, setTexts] = useState<Record<string, TextBox[]>>({});
  const [finding, setFinding] = useState(false);
  const [textError, setTextError] = useState("");
  const [drawing, setDrawing] = useState<{ from: [number, number]; to: [number, number] } | null>(
    null,
  );
  const frame = useRef<HTMLDivElement>(null);

  const choices = [
    ...(claimImageUrl ? [{ base: "original", url: claimImageUrl }] : []),
    ...images.map((i) => ({ base: i.url, url: i.url })),
  ];
  const shown = choices.find((ch) => ch.base === value.base);
  const found = texts[value.base];
  const cantShow = !shown || failed[value.base];

  const at = (e: PointerEvent): [number, number] => {
    const r = frame.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  function finishDrawing() {
    if (!drawing) return;
    const box = boxBetween(drawing.from, drawing.to);
    setDrawing(null);
    if (box[2] >= MIN_CROP && box[3] >= MIN_CROP) onChange({ ...value, crop: box });
  }

  async function findText() {
    setFinding(true);
    setTextError("");
    try {
      const boxes = await findImageText({ data: { claimId, base: value.base } });
      setTexts((t) => ({ ...t, [value.base]: boxes }));
    } catch (e) {
      setTextError(e instanceof Error ? e.message : String(e));
    } finally {
      setFinding(false);
    }
  }
  const erased = (box: Box) => value.erase.some((b) => sameBox(b, box));
  const toggle = (box: Box) =>
    onChange({
      ...value,
      erase: erased(box) ? value.erase.filter((b) => !sameBox(b, box)) : [...value.erase, box],
    });

  return (
    <div className="mt-3 space-y-3">
      <div>
        <p className="text-xs font-semibold">{c("١. اختر الصورة", "1. Choose the image")}</p>
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {choices.map((ch) => (
            <li key={ch.base} className="shrink-0">
              <button
                type="button"
                disabled={busy}
                aria-pressed={value.base === ch.base}
                aria-label={
                  ch.base === "original"
                    ? c("صورة الادعاء", "The claim's image")
                    : c("صورة وجدها البحث", "An image the search found")
                }
                onClick={() => onChange({ base: ch.base, erase: [] })}
                className={cn(
                  "flex size-20 items-center justify-center overflow-hidden rounded-lg border-2 bg-muted",
                  value.base === ch.base
                    ? "border-primary"
                    : "border-transparent hover:border-primary/40",
                )}
              >
                {failed[ch.base] ? (
                  <ImageOff className="size-5 text-muted-foreground" />
                ) : (
                  <img
                    src={ch.url}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailed((f) => ({ ...f, [ch.base]: true }))}
                    className="size-full object-cover"
                  />
                )}
              </button>
              {ch.base === "original" && (
                <span className="mt-0.5 block text-center text-[11px] text-muted-foreground">
                  {c("صورة الادعاء", "Claim's image")}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className="text-xs font-semibold">
          {c(
            "٢. عدّلها (اختياري للصور التي وجدها البحث)",
            "2. Edit it (optional for found images)",
          )}
        </p>
        <div role="radiogroup" className="mt-2 inline-flex rounded-lg border bg-background p-0.5">
          {(
            [
              ["crop", Crop, c("قصّ", "Crop")],
              ["text", Type, c("إزالة النص", "Remove text")],
            ] as const
          ).map(([name, Icon, label]) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={tool === name}
              disabled={busy}
              onClick={() => setTool(name)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm",
                tool === name
                  ? "bg-ink font-medium text-ink-foreground"
                  : "text-muted-foreground hover:text-ink",
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>

        {cantShow ? (
          <p className="mt-2 rounded-lg bg-muted p-3 text-sm leading-6">
            {c(
              "لا يسمح موقع هذه الصورة بعرضها هنا، فلا يمكن تعديلها. يمكنك البحث بها كما هي، أو اختيار صورة أخرى.",
              "This image's website doesn't let it be shown here, so it can't be edited. You can search with it as it is, or choose another image.",
            )}
          </p>
        ) : (
          <>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {tool === "crop"
                ? c(
                    "اسحب على الصورة لتحديد الجزء الذي يُبحث به.",
                    "Drag on the image to mark the part to search with.",
                  )
                : c(
                    "اضغط على مربع نص ليُمسح (يصبح أحمر)، واضغط مرة أخرى لإبقائه.",
                    "Click a text box to paint it over (it turns red); click again to keep it.",
                  )}
            </p>
            <div
              ref={frame}
              dir="ltr"
              className={cn(
                "relative mt-2 inline-block max-w-full select-none overflow-hidden rounded-lg border",
                tool === "crop" && "cursor-crosshair touch-none",
              )}
              onPointerDown={(e) => {
                if (tool !== "crop" || busy) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrawing({ from: at(e), to: at(e) });
              }}
              onPointerMove={(e) => drawing && setDrawing({ ...drawing, to: at(e) })}
              onPointerUp={finishDrawing}
              onPointerCancel={() => setDrawing(null)}
            >
              <img
                src={shown.url}
                alt={c("الصورة المختارة", "The chosen image")}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => setFailed((f) => ({ ...f, [value.base]: true }))}
                className="block max-h-[28rem] max-w-full"
              />
              {value.erase.map((box, i) => (
                <span
                  key={`e${i}`}
                  aria-hidden
                  className="pointer-events-none absolute bg-verdict-false/50"
                  style={boxStyle(box)}
                />
              ))}
              {tool === "text" &&
                found?.map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={busy}
                    title={t.text}
                    aria-label={c(`النص: ${t.text}`, `Text: ${t.text}`)}
                    aria-pressed={erased(t.box)}
                    onClick={() => toggle(t.box)}
                    className={cn(
                      "absolute border-2",
                      erased(t.box)
                        ? "border-verdict-false"
                        : "border-primary bg-primary/10 hover:bg-primary/25",
                    )}
                    style={boxStyle(t.box)}
                  />
                ))}
              {(drawing || value.crop) && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute border-2 border-dashed border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                  style={boxStyle(drawing ? boxBetween(drawing.from, drawing.to) : value.crop!)}
                />
              )}
            </div>
          </>
        )}

        {tool === "crop" && value.crop && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-1"
            disabled={busy}
            onClick={() => onChange({ base: value.base, erase: value.erase })}
          >
            {c("ألغِ القص", "Undo the crop")}
          </Button>
        )}
        {tool === "text" && (
          <div className="mt-2 space-y-2">
            {!found ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busy || finding}
                onClick={() => void findText()}
              >
                {finding ? <Loader2 className="animate-spin" /> : <Type />}
                {c("ابحث عن النص في الصورة", "Find the text in the image")}
              </Button>
            ) : found.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {c("لم يُعثر على نص في هذه الصورة.", "No text was found in this image.")}
              </p>
            ) : (
              <ul className="space-y-1 text-sm">
                {found.map((t, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Checkbox
                      id={`erase-${i}`}
                      className="mt-1"
                      checked={erased(t.box)}
                      disabled={busy}
                      onCheckedChange={() => toggle(t.box)}
                    />
                    <label htmlFor={`erase-${i}`} className="cursor-pointer leading-6" dir="auto">
                      {c("امسح: ", "Paint over: ")}
                      <bdi>{t.text}</bdi>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {textError && (
              <p role="alert" className="text-sm text-destructive">
                {textError}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

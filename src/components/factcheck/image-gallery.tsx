import { useState } from "react";
import { ChevronDown, ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { siteOf, type FoundImage } from "@/lib/factcheck/search-pause";

// Where big platforms keep their pictures: their own name says more to the fact-checker
const PLATFORMS: [RegExp, string][] = [
  [/(^|\.)(fbsbx\.com|fbcdn\.net)$/, "Facebook"],
  [/(^|\.)(lookaside\.instagram\.com|cdninstagram\.com)$/, "Instagram"],
  [/(^|\.)tiktokcdn(-\w+)?\.com$/, "TikTok"],
  [/(^|\.)twimg\.com$/, "X"],
  [/(^|\.)ytimg\.com$/, "YouTube"],
  [/(^|\.)licdn\.com$/, "LinkedIn"],
  [/(^|\.)vkuserphoto\.ru$/, "VK"],
];
const siteName = (site: string) => PLATFORMS.find(([host]) => host.test(site))?.[1] ?? site;

/** One picture, loaded from its own website; some sites block that, so it can fail. */
function Picture({ image, fresh }: { image: FoundImage; fresh: boolean }) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [failed, setFailed] = useState(false);
  const site = siteName(siteOf(image.page ?? image.url));
  const name = image.title ?? site;
  return (
    <li className="min-w-0">
      <a
        href={image.page ?? image.url}
        target="_blank"
        rel="noreferrer"
        title={name}
        className="group block"
        aria-label={
          image.page
            ? c(`افتح الصفحة: ${name}`, `Open the page: ${name}`)
            : c(`افتح الصورة: ${name}`, `Open the image: ${name}`)
        }
      >
        <span className="relative flex aspect-square items-center justify-center overflow-hidden rounded-xl border bg-muted">
          {fresh && (
            <span className="absolute start-1.5 top-1.5 z-10 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
              {c("جديد", "New")}
            </span>
          )}
          {failed ? (
            <span className="flex flex-col items-center gap-1 p-2 text-center text-[11px] text-muted-foreground">
              <ImageOff className="size-5" />
              {c("تعذّر عرضها هنا", "Can't be shown here")}
            </span>
          ) : (
            <img
              // It may have failed before React was listening
              ref={(img) => {
                if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(true);
              }}
              src={image.url}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="size-full object-contain transition group-hover:scale-[1.02]"
            />
          )}
        </span>
        <span className="mt-1 line-clamp-2 text-xs leading-5 group-hover:underline">
          <bdi>{name}</bdi>
        </span>
        {image.title && (
          <span className="block truncate text-[11px] text-muted-foreground">
            <bdi>{site}</bdi>
          </span>
        )}
      </a>
    </li>
  );
}

function Pictures({ images, fresh }: { images: FoundImage[]; fresh?: Set<string> | undefined }) {
  return (
    <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {images.map((image) => (
        <Picture key={image.url} image={image} fresh={fresh?.has(image.url) ?? false} />
      ))}
    </ul>
  );
}

/** What the reverse image search found: matches first, then similar images, which may show
 * something else and so stay closed until asked for (DECISIONS.md #47). */
export function ImageGallery({ images, fresh }: { images: FoundImage[]; fresh?: Set<string> }) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [open, setOpen] = useState(false);
  const of = (match: FoundImage["match"]) => images.filter((i) => i.match === match);
  const [exact, partial, similar] = [of("exact"), of("partial"), of("similar")];
  const heading = "mt-3 text-xs font-semibold";
  return (
    <div>
      {exact.length + partial.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          {c("لم تُعثر على الصورة نفسها في الويب.", "The same image wasn't found on the web.")}
        </p>
      )}
      {exact.length > 0 && (
        <>
          <h5 className={heading}>
            {c(`الصورة نفسها (${exact.length})`, `Same image (${exact.length})`)}
          </h5>
          <Pictures images={exact} fresh={fresh} />
        </>
      )}
      {partial.length > 0 && (
        <>
          <h5 className={heading}>
            {c(
              `الصورة مقصوصة أو معدّلة (${partial.length})`,
              `Cropped or edited versions (${partial.length})`,
            )}
          </h5>
          <Pictures images={partial} fresh={fresh} />
        </>
      )}
      {similar.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className={cn(heading, "inline-flex items-center gap-1 text-start hover:text-primary")}
          >
            <ChevronDown
              className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")}
            />
            {c(
              `صور مشابهة، قد تكون لحدث آخر (${similar.length})`,
              `Similar images, maybe of something else (${similar.length})`,
            )}
          </button>
          {open && <Pictures images={similar} fresh={fresh} />}
        </>
      )}
    </div>
  );
}

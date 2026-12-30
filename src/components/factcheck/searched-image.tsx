import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * An image a reverse image search was run with: a photo cut out of a collage, the fact-checker's
 * crop, or the image with text painted over (DEFAME DECISIONS.md #94). DEFAME saves it in the claim
 * owner's folder in `claim-images`; it is shown through a short-lived signed link.
 */
export function SearchedImage({
  path,
  alt,
  className,
}: {
  path: string;
  alt: string;
  className?: string;
}) {
  const { lang } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setUrl(null);
    setFailed(false);
    supabase.storage
      .from("claim-images")
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (!live) return;
        if (data?.signedUrl) setUrl(data.signedUrl);
        else setFailed(true);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [path]);
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted",
        className,
      )}
    >
      {failed ? (
        <span className="flex flex-col items-center gap-1 p-2 text-center text-xs text-muted-foreground">
          <ImageOff className="size-4" />
          {lang === "ar" ? "تعذر عرض الصورة" : "The image could not be shown"}
        </span>
      ) : url ? (
        <img
          src={url}
          alt={alt}
          className="max-h-full max-w-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : null}
    </span>
  );
}

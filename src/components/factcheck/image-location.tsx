import { StatusBadge } from "@/components/image-checks";
import { useI18n } from "@/lib/i18n";
import { mapLinks } from "@/lib/factcheck/map-links";
import type { GeolocationResult } from "@/lib/factcheck/types";
import { AddressSearch } from "./address-search";

const TOOLS: Record<string, [ar: string, en: string]> = {
  landmark: ["معلم معروف", "known landmark"],
  clues: ["تفاصيل في الصورة", "clues in the photo"],
  geoclip: ["GeoCLIP", "GeoCLIP"],
  streetclip: ["الدولة حسب StreetCLIP", "StreetCLIP's country"],
};

/** The geolocation's result, also when it is inconclusive or failed (#51): the likeliest countries
 * and places to check on a map (#53, #55, #57). An estimate for the fact-checker, never proof. */
export function ImageLocation({ result }: { result: GeolocationResult }) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const top = result.places[0];
  const place = top ? c(top.nameAr, top.name) : result.mostLikelyLocation;
  return (
    <div className="text-sm leading-6">
      <p className="font-medium">
        {(result.precision === "approximate" || result.precision === "exact") && place
          ? c(`الدولة الأرجح: ${place}`, `Most likely country: ${place}`)
          : result.precision === "inconclusive"
            ? c(
                "غير حاسم: لا توجد دولة أرجح بوضوح من غيرها",
                "Inconclusive: no country is clearly more likely",
              )
            : c("تعذر تقدير موقع الصورة", "The image's location could not be estimated")}
      </p>
      {result.places.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {result.places.map((p) => (
            <li key={p.name} className="rounded-full bg-muted px-2 py-0.5 text-xs">
              {c(p.nameAr, p.name)} <bdi dir="ltr">{Math.round(p.share * 100)}%</bdi>
            </li>
          ))}
        </ul>
      )}
      {result.areas.length > 0 && (
        <div className="mt-2">
          <p className="text-xs font-medium">
            {c("أماكن محتملة للتحقق منها على الخريطة", "Possible places to check on the map")}
          </p>
          <ol className="mt-1 space-y-1.5">
            {result.areas.map((a) => (
              <li key={`${a.lat},${a.lon}`} className="flex flex-wrap items-center gap-1.5 text-xs">
                {a.name && !a.tools.length && <span>{c("معلم محتمل:", "Possible landmark:")}</span>}
                <bdi dir="ltr" className="font-medium">
                  {a.name ?? `${a.lat}, ${a.lon}`}
                </bdi>
                {mapLinks(a).map(([ar, en, href]) => (
                  <a
                    key={en}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border px-2 py-0.5 text-primary underline-offset-2 hover:underline"
                  >
                    {c(ar, en)}
                  </a>
                ))}
                {a.gps && (
                  <p className="basis-full text-muted-foreground">
                    {c(
                      "من بيانات GPS المحفوظة في الصورة. قد تكون دقيقة، لكن يمكن لأي شخص تعديلها.",
                      "From the GPS data saved in the photo. It can be exact, but anyone can edit it.",
                    )}
                  </p>
                )}
                {a.tools.length > 0 && (
                  <p className="basis-full text-muted-foreground">
                    {c(
                      `اقترحته ${a.tools.length} من 4 أدوات: `,
                      `Suggested by ${a.tools.length} of 4 tools: `,
                    )}
                    {a.tools.map((t) => (TOOLS[t] ? c(...TOOLS[t]) : t)).join(c("، ", ", "))}
                    {a.placeId && c("، موجود على خرائط Google", ", found on Google Maps")}
                    {c(a.clueAr ?? "", a.clue ?? "") && `. ${c(a.clueAr ?? "", a.clue ?? "")}`}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="mt-1 text-xs text-muted-foreground">
        {c(
          "تقدير آلي من شكل الصورة، وكثيرًا ما يخطئ. ليس دليلًا على مكان التقاطها.",
          "An automatic guess from the look of the image. It is often wrong and is no proof of the place.",
        )}
        {result.areas.length > 0 &&
          " " +
            c(
              "تتحسن النتيجة إذا رفعت الصورة وحدها دون نص لقطة الشاشة. إذا ظهر عرض الشارع أسود فلا توجد صور له في ذلك المكان.",
              "It works better if you upload the photo alone, without the screenshot's text. A black Street View page means Google has no street photos there.",
            )}
      </p>
    </div>
  );
}

/** The location in a box like the image checks' cards, with the address search (DECISIONS.md #60). */
export function ImageLocationCard({ result }: { result: GeolocationResult }) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const status =
    result.precision === "inconclusive"
      ? "inconclusive"
      : result.precision === "unavailable"
        ? "failed"
        : "completed";
  return (
    <section className="mt-4 rounded-xl border border-border bg-card p-4">
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <h4 className="flex-1 text-sm font-semibold">
          {c("موقع الصورة (تقدير)", "Where the image was taken (estimate)")}
        </h4>
        <StatusBadge status={status} c={c} />
      </header>
      <ImageLocation result={result} />
      <details className="mt-3 border-t border-border pt-3">
        <summary className="cursor-pointer text-sm hover:text-primary">
          {c("البحث عن عنوان على الخريطة", "Search for an address on the map")}
        </summary>
        <AddressSearch className="mt-2" />
      </details>
    </section>
  );
}

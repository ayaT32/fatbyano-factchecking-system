import { useI18n } from "@/lib/i18n";
import type { GeolocationResult } from "@/lib/factcheck/types";

/** The geolocation's result, also when it is inconclusive or failed (#51): a country-level
 * estimate for the fact-checker, never proof. */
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
      <p className="mt-1 text-xs text-muted-foreground">
        {c(
          "تقدير آلي من شكل الصورة على مستوى الدولة فقط، وقد يخطئ. ليس دليلًا على مكان التقاطها.",
          "An automatic, country-level guess from the look of the image. It may be wrong and is no proof of the place.",
        )}
      </p>
    </div>
  );
}

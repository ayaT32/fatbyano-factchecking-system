import { useI18n } from "@/lib/i18n";
import type { GeolocationResult } from "@/lib/factcheck/types";

/** The geolocation's result, also when it is inconclusive or failed (#51): the likeliest countries
 * and places to check on a map (#53). An estimate for the fact-checker, never proof. */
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
          <ol className="mt-1 flex flex-wrap gap-1.5">
            {result.areas.map((a) => (
              <li key={`${a.lat},${a.lon}`}>
                <a
                  href={`https://www.google.com/maps?q=${a.lat},${a.lon}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block rounded-full border px-2 py-0.5 text-xs text-primary underline-offset-2 hover:underline"
                >
                  <bdi dir="ltr">
                    {a.lat}, {a.lon}
                  </bdi>
                </a>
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
              "تتحسن النتيجة إذا رفعت الصورة وحدها دون نص لقطة الشاشة.",
              "It works better if you upload the photo alone, without the screenshot's text.",
            )}
      </p>
    </div>
  );
}

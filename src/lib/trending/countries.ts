/**
 * The countries each trending source supports (DECISIONS.md #63). DEFAME has the same two lists in
 * `defame/trends/countries.py`. For GDELT it is the outlet's country, not where the story happened.
 */
import type { TrendSource } from "./types";

const codes = (list: string) => list.trim().split(/\s+/);

export const SOURCE_COUNTRIES: Record<TrendSource, string[]> = {
  // Google's daily trends feed; Sudan (SD) is not in it, so it shows news only (#66)
  feeds: codes(`
    AE AL AM AO AR AT AU AZ BA BD BE BF BG BH BJ BO BR BY CA CD CH CI CL CM CO CR CU CY CZ DE DK
    DO DZ EC EE EG ES ET FI FR GB GE GH GR GT HK HN HR HT HU ID IE IL IN IQ IR IT JM JO JP KE KG
    KH KR KW KZ LB LK LT LV LY MA MD MK ML MM MX MY MZ NG NI NL NO NP NZ OM PA PE PH PK PL PR PS
    PT PY QA RO RS RU SA SD SE SG SI SK SN SV SY TH TM TN TR TT TW TZ UA UG US UY UZ VE VN YE ZA ZM
    ZW
  `),
  gdelt: codes(`
    AD AE AF AG AI AL AM AO AR AS AT AU AW AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BR BS BT BW
    BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER
    ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GP GQ GR GT GU GW GY HK HN HR HT HU ID
    IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT
    LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG
    NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC
    SD SE SG SH SI SL SM SN SO SR SS ST SV SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA
    UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW
  `),
};
export const COUNTRY_CODES = [
  ...new Set([...SOURCE_COUNTRIES.feeds, ...SOURCE_COUNTRIES.gdelt]),
] as [string, ...string[]];

// Shorter or more usual names than the browser's; these countries also come first in the list
const NAMES: Record<string, { ar: string; en: string }> = {
  EG: { ar: "مصر", en: "Egypt" },
  SA: { ar: "السعودية", en: "Saudi Arabia" },
  AE: { ar: "الإمارات", en: "United Arab Emirates" },
  SD: { ar: "السودان", en: "Sudan" },
  JO: { ar: "الأردن", en: "Jordan" },
  IQ: { ar: "العراق", en: "Iraq" },
  KW: { ar: "الكويت", en: "Kuwait" },
  QA: { ar: "قطر", en: "Qatar" },
  BH: { ar: "البحرين", en: "Bahrain" },
  OM: { ar: "عُمان", en: "Oman" },
  YE: { ar: "اليمن", en: "Yemen" },
  LB: { ar: "لبنان", en: "Lebanon" },
  SY: { ar: "سوريا", en: "Syria" },
  MA: { ar: "المغرب", en: "Morocco" },
  DZ: { ar: "الجزائر", en: "Algeria" },
  TN: { ar: "تونس", en: "Tunisia" },
  LY: { ar: "ليبيا", en: "Libya" },
  US: { ar: "الولايات المتحدة", en: "United States" },
  GB: { ar: "المملكة المتحدة", en: "United Kingdom" },
};
NAMES["PS"] = { ar: "فلسطين", en: "Palestine" };
const FIRST = Object.keys(NAMES);
NAMES["HK"] = { ar: "هونغ كونغ", en: "Hong Kong" };
NAMES["MO"] = { ar: "ماكاو", en: "Macao" };

const regions = {
  ar: new Intl.DisplayNames("ar", { type: "region" }),
  en: new Intl.DisplayNames("en", { type: "region" }),
};

export function countryName(code: string, lang: "ar" | "en"): string {
  return NAMES[code]?.[lang] ?? regions[lang].of(code) ?? code;
}

/** A source's countries: the Arab countries first (with the US and UK), then alphabetically. */
export function countryOptions(source: TrendSource, lang: "ar" | "en") {
  const place = (code: string) => (FIRST.includes(code) ? FIRST.indexOf(code) : FIRST.length);
  return SOURCE_COUNTRIES[source]
    .map((code) => ({ code, name: countryName(code, lang) }))
    .sort((a, b) => place(a.code) - place(b.code) || a.name.localeCompare(b.name, lang));
}

/** The same letters however they are typed: أ/إ/آ as ا, ة as ه, ى as ي, no accents or "ال". */
export function plain(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\p{M}ـ]/gu, "")
    .replace(/ٱ/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .trim()
    .replace(/^ال(?=.{2})/, "");
}

/** 1 if a name starts with what was typed, 0.5 if it is inside a name, 0 if not. */
export function matchCountry(code: string, typed: string): number {
  const search = plain(typed);
  if (!search) return 1;
  const names = [countryName(code, "ar"), countryName(code, "en")].map(plain);
  if (code.toLowerCase() === search || names.some((name) => name.startsWith(search))) return 1;
  return names.some((name) => name.includes(search)) ? 0.5 : 0;
}

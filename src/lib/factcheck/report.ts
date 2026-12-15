/** Helpers for the report page (DECISIONS.md #35). */

/** Same URL, ignoring the scheme, "www." and a trailing slash (as DEFAME matches them). */
export function urlKey(url: string) {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/\/+$/, "");
}

const PLATFORMS: [RegExp, string][] = [
  [/(^|\.)(x|twitter)\.com$/, "X"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.watch$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "YouTube"],
  [/(^|\.)t\.me$|(^|\.)telegram\.org$/, "Telegram"],
  [/(^|\.)whatsapp\.com$/, "WhatsApp"],
  [/(^|\.)threads\.net$/, "Threads"],
];

/** The platform a claim's source link is on (X, Facebook, …), else its domain. */
export function platformOf(url: string): string | undefined {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return PLATFORMS.find(([re]) => re.test(host))?.[1] ?? host;
  } catch {
    return undefined;
  }
}

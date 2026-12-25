/**
 * Links back into the app from Supabase sign-in (DECISIONS.md #54): the confirmation email and
 * Google both return to /auth, which sends a signed-in user on to the app.
 */
import { oauthReturnPath } from "./oauth-return-path";

/** Where Supabase sends the user back: /auth, with the page to open next (only a path in this app). */
export function returnUrl(origin: string, next: string, confirmed: boolean): string {
  const url = new URL("/auth", origin);
  const path = oauthReturnPath(next);
  if (path !== "/") url.searchParams.set("next", path);
  if (confirmed) url.searchParams.set("confirmed", "1");
  return url.href;
}

/** An error Supabase put in the address when a link failed, e.g. an expired confirmation link. */
export function authErrorFromUrl(
  hash: string,
  search: string,
): { expired: boolean; message: string } | null {
  for (const part of [hash.replace(/^#/, ""), search.replace(/^\?/, "")]) {
    const params = new URLSearchParams(part);
    const code = params.get("error_code") ?? params.get("error");
    if (!code) continue;
    const message = params.get("error_description") ?? code;
    return { expired: /otp_expired|expired|access_denied/i.test(code), message };
  }
  return null;
}

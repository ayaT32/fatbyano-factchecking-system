import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Check, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { Logo, LangSwitch } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getPasswordRequirements,
  hasManagementRole,
  isStrongPassword,
  type PasswordRequirement,
} from "@/lib/auth";
import { oauthReturnPath } from "@/lib/oauth-return-path";
import { authErrorFromUrl, returnUrl } from "@/lib/auth-links";

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (
    search: Record<string, unknown>,
  ): { mode?: "in" | "up"; next?: string; confirmed?: boolean } => ({
    mode: search["mode"] === "up" ? "up" : "in",
    next: oauthReturnPath(search["next"]),
    // Set on the link in the confirmation email (DECISIONS.md #54)
    ...(search["confirmed"] === "1" || search["confirmed"] === 1 ? { confirmed: true } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Fattabyno" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        name: "description",
        content: "Staff and management sign-in for Fattabyno fact-checking desk.",
      },
      { property: "og:title", content: "Sign in — Fattabyno" },
      {
        property: "og:description",
        content: "Staff and management sign-in for Fattabyno fact-checking desk.",
      },
    ],
  }),
  beforeLoad: async ({ search }) => {
    // The link in the confirmation email, and Google, come back here with the session in the
    // address; the client reads it before getUser answers, so the user is signed in now (#54)
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      if (search.confirmed) {
        const ar = localStorage.getItem("meeno-lang") !== "en";
        toast.success(
          ar ? "تم تأكيد بريدك الإلكتروني. مرحباً بك!" : "Your email is confirmed. Welcome!",
        );
      }
      if (search.next && search.next !== "/" && !search.next.startsWith("/auth"))
        throw redirect({ href: search.next });
      const { data: roles, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", data.user.id);
      if (error) throw error;
      throw redirect({ to: hasManagementRole(roles) ? "/team" : "/dashboard" });
    }
  },
  component: AuthPage,
});

/** Whether the "Continue with Google" button is shown (#55). */
export function googleSignIn(): boolean {
  return import.meta.env["VITE_GOOGLE_SIGN_IN"] === "true";
}

function AuthPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const next = search.next ?? "/";
  const [mode, setMode] = useState<"in" | "up">(search.mode ?? "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  // The address a confirmation email was sent to: the form then says to check it (#54)
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const submitInFlight = useRef(false);
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);

  // An expired or used confirmation link comes back with an error in the address
  useEffect(() => {
    const error = authErrorFromUrl(window.location.hash, window.location.search);
    if (!error) return;
    toast.error(
      error.expired
        ? c(
            "انتهت صلاحية رابط التأكيد أو استُخدم من قبل. سجّل الدخول، أو أرسل رابطاً جديداً.",
            "The confirmation link has expired or was already used. Sign in, or send a new link.",
          )
        : error.message,
    );
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  async function resend() {
    if (!sentTo || resendIn > 0) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: sentTo,
        options: { emailRedirectTo: returnUrl(window.location.origin, next, true) },
      });
      if (error) throw error;
      toast.success(c("أُرسل رابط جديد.", "A new link was sent."));
      setResendIn(60);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  const requirements = getPasswordRequirements(password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitInFlight.current) return;
    if (mode === "up" && !isStrongPassword(password)) return;
    submitInFlight.current = true;
    setBusy(true);
    try {
      if (mode === "in") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error?.code === "email_not_confirmed") {
          setSentTo(email);
          return;
        }
        if (error) throw error;
        if (next !== "/") {
          window.location.assign(next);
          return;
        }
        const { data: roles, error: roleError } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", data.user.id);
        if (roleError) throw roleError;
        navigate({ to: hasManagementRole(roles) ? "/team" : "/dashboard" });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name },
            // The link in the email signs them in and opens the app (#54)
            emailRedirectTo: returnUrl(window.location.origin, next, true),
          },
        });
        if (error) throw error;
        if (!data.session) {
          // Email confirmation is on: nothing more until they click the link
          setSentTo(email);
          setResendIn(60);
          setPassword("");
          return;
        }
        if (next !== "/") window.location.assign(next);
        else navigate({ to: "/dashboard" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      submitInFlight.current = false;
      setBusy(false);
    }
  }

  // Supabase's own Google sign-in (#54): Google sends them back here, signed in. A new Google
  // user gets an account like any other (a fact-checker); Google has already confirmed the email.
  async function google() {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: returnUrl(window.location.origin, next, false) },
    });
    if (error) {
      setBusy(false);
      toast.error(
        /provider is not enabled|Unsupported provider/i.test(error.message)
          ? c(
              "تسجيل الدخول عبر Google غير مفعّل بعد في إعدادات Supabase.",
              "Google sign-in isn't switched on in Supabase yet.",
            )
          : error.message,
      );
    }
  }

  const ruleLabels: Record<PasswordRequirement, string> = {
    length: lang === "ar" ? "8 أحرف على الأقل" : "At least 8 characters",
    uppercase: lang === "ar" ? "حرف كبير" : "Uppercase letter",
    lowercase: lang === "ar" ? "حرف صغير" : "Lowercase letter",
    number: lang === "ar" ? "رقم" : "Number",
    symbol: lang === "ar" ? "رمز خاص" : "Special character",
  };
  const score = Object.values(requirements).filter(Boolean).length;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div
        aria-hidden="true"
        className="absolute -start-40 -top-40 size-96 rounded-full bg-primary/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-48 -end-24 size-[30rem] rounded-full bg-ink/5 blur-3xl"
      />
      <div className="absolute end-5 top-5 z-10">
        <LangSwitch />
      </div>
      <main className="relative z-10 w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <section className="overflow-hidden rounded-3xl bg-ink p-6 text-white shadow-2xl shadow-ink/20 sm:p-9">
          <div className="mb-7">
            <div>
              <p className="text-xs font-semibold tracking-wide text-white/55">
                {lang === "ar" ? "مساحة عمل خاصة" : "PRIVATE WORKSPACE"}
              </p>
              <h1 className="mt-1 text-2xl font-bold">
                {mode === "in" ? t("signIn") : t("signUp")}
              </h1>
            </div>
          </div>

          {sentTo ? (
            <div aria-live="polite" className="space-y-4 text-sm leading-6">
              <MailCheck className="size-10 text-primary" />
              <p className="text-lg font-semibold">{c("تحقّق من بريدك", "Check your email")}</p>
              <p className="text-white/75">
                {c("أرسلنا رابط تأكيد إلى ", "We sent a confirmation link to ")}
                <bdi className="font-semibold text-white" dir="ltr">
                  {sentTo}
                </bdi>
                {c(
                  ". اضغط الرابط لتأكيد حسابك؛ سيفتح التطبيق وأنت مسجّل الدخول.",
                  ". Click it to confirm your account; it opens the app with you signed in.",
                )}
              </p>
              <p className="text-xs text-white/55">
                {c(
                  "لم يصلك؟ انظر في مجلد الرسائل غير المرغوب فيها، أو أرسله مجدداً.",
                  "Not there? Check your spam folder, or send it again.",
                )}
              </p>
              <Button
                type="button"
                className="w-full"
                disabled={busy || resendIn > 0}
                onClick={() => void resend()}
              >
                {resendIn > 0
                  ? c(`أرسل مجدداً بعد ${resendIn} ث`, `Send again in ${resendIn}s`)
                  : c("أرسل الرابط مجدداً", "Send the link again")}
              </Button>
              <button
                type="button"
                className="w-full text-center font-semibold text-primary hover:underline"
                onClick={() => {
                  setSentTo(null);
                  setMode("in");
                }}
              >
                {c("العودة إلى تسجيل الدخول", "Back to sign in")}
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {mode === "up" && (
                <div className="space-y-1.5">
                  <Label className="text-white/80">{t("fullName")}</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    autoComplete="name"
                    className="border-white/15 bg-white/10 text-white placeholder:text-white/40"
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-white/80">{t("email")}</Label>
                <Input
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="border-white/15 bg-white/10 text-white placeholder:text-white/40"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-white/80">{t("password")}</Label>
                <Input
                  type="password"
                  dir="ltr"
                  minLength={mode === "up" ? 8 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete={mode === "in" ? "current-password" : "new-password"}
                  className="border-white/15 bg-white/10 text-white placeholder:text-white/40"
                />
              </div>
              {mode === "up" && (
                <div
                  aria-live="polite"
                  className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                >
                  <div className="flex items-center justify-between text-xs text-white/65">
                    <span>{lang === "ar" ? "قوة كلمة المرور" : "Password strength"}</span>
                    <span>{score === 5 ? (lang === "ar" ? "قوية" : "Strong") : `${score}/5`}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${score < 2 ? "bg-red-400" : score < 4 ? "bg-amber-400" : score === 4 ? "bg-lime-400" : "bg-emerald-400"}`}
                      style={{ width: `${score * 20}%` }}
                    />
                  </div>
                  <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-white/70">
                    {(Object.keys(ruleLabels) as PasswordRequirement[]).map((rule) => (
                      <li
                        key={rule}
                        className={`flex items-center gap-1.5 ${requirements[rule] ? "text-emerald-300" : ""}`}
                      >
                        <Check
                          className={`size-3.5 ${requirements[rule] ? "" : "text-white/30"}`}
                        />
                        {ruleLabels[rule]}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Button
                type="submit"
                className="mt-2 w-full"
                disabled={busy || (mode === "up" && !isStrongPassword(password))}
              >
                {busy
                  ? lang === "ar"
                    ? "يرجى الانتظار…"
                    : "Please wait…"
                  : mode === "in"
                    ? t("signIn")
                    : t("signUp")}
              </Button>
              {/* Hidden until the Google app is published (only Google's test users could use it):
                  set VITE_GOOGLE_SIGN_IN=true to show it again (DECISIONS.md #55) */}
              {googleSignIn() && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
                  disabled={busy}
                  onClick={() => void google()}
                >
                  {t("google")}
                </Button>
              )}
              <p className="pt-1 text-center text-sm text-white/60">
                {mode === "in" ? t("noAccount") : t("haveAccount")}{" "}
                <button
                  type="button"
                  className="font-semibold text-primary hover:underline"
                  onClick={() => {
                    setMode(mode === "in" ? "up" : "in");
                    setPassword("");
                  }}
                >
                  {mode === "in" ? t("signUp") : t("signIn")}
                </button>
              </p>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}

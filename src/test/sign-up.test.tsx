import type React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authErrorFromUrl, returnUrl } from "@/lib/auth-links";
import { I18nProvider } from "@/lib/i18n";

// Email confirmation and Google sign-in (DECISIONS.md #54)
const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
  resend: vi.fn(),
  getUser: vi.fn(),
};
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({
    options,
    useSearch: () => ({ mode: "up", next: "/" }),
  }),
  redirect: (x: unknown) => x,
  useNavigate: () => vi.fn(),
  Link: () => null,
}));
vi.mock("@/components/app-shell", () => ({ Logo: () => null, LangSwitch: () => null }));
const toast = { error: vi.fn(), success: vi.fn() };
vi.mock("sonner", () => ({ toast }));

const { Route } = await import("@/routes/auth");

beforeEach(() => window.localStorage.setItem("meeno-lang", "en"));
afterEach(() => {
  cleanup();
  [...Object.values(auth), ...Object.values(toast)].forEach((f) => f.mockReset());
});

function show() {
  const Page = (Route as unknown as { options: { component: () => React.ReactElement } }).options
    .component;
  render(
    <I18nProvider>
      <Page />
    </I18nProvider>,
  );
}

function signUp() {
  const boxes = screen.getAllByRole("textbox");
  fireEvent.change(boxes[0]!, { target: { value: "Aya" } });
  fireEvent.change(boxes[1]!, { target: { value: "aya@example.org" } });
  fireEvent.change(document.querySelector('input[type="password"]')!, {
    target: { value: "Strong#Pass1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

describe("creating an account", () => {
  it("asks to confirm the email, with a link that signs in, and can send it again", async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: "u" }, session: null }, error: null });
    auth.resend.mockResolvedValue({ error: null });
    show();
    signUp();
    expect(await screen.findByText("Check your email")).toBeTruthy();
    expect(screen.getByText("aya@example.org")).toBeTruthy();
    const options = auth.signUp.mock.calls[0]![0].options;
    expect(options.data).toEqual({ full_name: "Aya" });
    expect(options.emailRedirectTo).toBe(`${window.location.origin}/auth?confirmed=1`);
    const again = screen.getByRole("button", { name: /Send again in 60s/ });
    expect(again.hasAttribute("disabled")).toBe(true); // not straight away
  });

  it("offers the link again when signing in before confirming", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: "email_not_confirmed", message: "Email not confirmed" },
    });
    auth.resend.mockResolvedValue({ error: null });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" })); // switch to the sign-in form
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "aya@example.org" } });
    fireEvent.change(document.querySelector('input[type="password"]')!, {
      target: { value: "x" },
    });
    fireEvent.submit(document.querySelector("form")!);
    expect(await screen.findByText("Check your email")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send the link again" }));
    await waitFor(() => expect(auth.resend).toHaveBeenCalledTimes(1));
    expect(auth.resend.mock.calls[0]![0]).toMatchObject({
      type: "signup",
      email: "aya@example.org",
    });
  });
});

describe("Google", () => {
  beforeEach(() => vi.stubEnv("VITE_GOOGLE_SIGN_IN", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("has no button unless switched on (#55)", () => {
    vi.stubEnv("VITE_GOOGLE_SIGN_IN", "");
    show();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
  });

  it("uses Supabase's own Google sign-in and comes back to the app", async () => {
    auth.signInWithOAuth.mockResolvedValue({ data: {}, error: null });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledTimes(1));
    expect(auth.signInWithOAuth.mock.calls[0]![0]).toEqual({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth` },
    });
  });

  it("says so when Google isn't switched on in Supabase", async () => {
    auth.signInWithOAuth.mockResolvedValue({
      data: {},
      error: { message: "Unsupported provider: provider is not enabled" },
    });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Google sign-in isn't switched on in Supabase yet."),
    );
  });
});

describe("the links back", () => {
  it("keep only paths in this app", () => {
    expect(returnUrl("http://localhost:5174", "/check", true)).toBe(
      "http://localhost:5174/auth?next=%2Fcheck&confirmed=1",
    );
    expect(returnUrl("http://localhost:5174", "https://evil.example", false)).toBe(
      "http://localhost:5174/auth",
    );
  });

  it("read an expired link's error", () => {
    expect(
      authErrorFromUrl(
        "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
        "",
      ),
    ).toEqual({ expired: true, message: "Email link is invalid or has expired" });
    expect(authErrorFromUrl("#access_token=x", "?next=%2F")).toBeNull();
  });
});

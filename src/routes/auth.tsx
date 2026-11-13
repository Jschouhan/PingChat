import { useCallback, useEffect, useState } from "react";

import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Github, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { BrandMark } from "@/components/chat/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { getAccountStatus } from "@/lib/account-status";
import {
  authErrorMessage,
  getAuthRedirect,
  logAuthError,
  safeAppPath,
  stashPostAuthRedirect,
  takePostAuthRedirect,
} from "@/lib/auth-redirect";

const emailSchema = z.string().trim().email("Enter a valid email address");
const passwordSchema = z.string().min(8, "Password must be at least 8 characters");
const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, "Username: 3–20 characters, letters, numbers or underscore");

/** Normalizes a typed phone number to E.164 (+ followed by 6–15 digits). */
export function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[^0-9]/g, "");
  if (digits.length < 6 || digits.length > 15) return null;
  return `+${digits}`;
}

const searchSchema = (search: Record<string, unknown>): { redirect?: string | undefined } => ({
  redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Sign in — Ping" },
      {
        name: "description",
        content: "Sign in or create your Ping account to start real-time conversations.",
      },
      { property: "og:title", content: "Sign in — Ping" },
      {
        property: "og:description",
        content: "Sign in or create your Ping account to start real-time conversations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.16 3.57-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28v-3.1H1.29a12 12 0 0 0 0 10.76l3.98-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44A11.98 11.98 0 0 0 12 0 12 12 0 0 0 1.29 6.62l3.98 3.1C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return <Github className="h-4 w-4" aria-hidden />;
}

function WebRunnerScene() {
  const [pointer, setPointer] = useState({ x: 0, y: 0 });

  return (
    <div
      className="auth-scene absolute inset-0 overflow-hidden"
      onPointerMove={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        setPointer({
          x: ((event.clientX - bounds.left) / bounds.width - 0.5) * 2,
          y: ((event.clientY - bounds.top) / bounds.height - 0.5) * 2,
        });
      }}
      onPointerLeave={() => setPointer({ x: 0, y: 0 })}
      aria-hidden="true"
    >
      <div className="auth-stars" />
      <div
        className="auth-orbit auth-orbit-one"
        style={{ transform: `translate(${pointer.x * 10}px, ${pointer.y * 8}px)` }}
      />
      <div
        className="auth-orbit auth-orbit-two"
        style={{ transform: `translate(${pointer.x * -14}px, ${pointer.y * -10}px)` }}
      />
      <svg
        viewBox="0 0 640 720"
        className="auth-runner"
        style={{ transform: `translate(${pointer.x * 12}px, ${pointer.y * 8}px)` }}
      >
        <defs>
          <linearGradient id="runnerSuit" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#f9d56e" />
            <stop offset="0.5" stopColor="#f16f5b" />
            <stop offset="1" stopColor="#593b8f" />
          </linearGradient>
          <filter id="runnerGlow">
            <feGaussianBlur stdDeviation="10" />
          </filter>
        </defs>
        <path d="M92 118C210 52 330 76 468 24" className="auth-web" pathLength="1" />
        <path
          d="M470 25C530 106 544 168 612 212"
          className="auth-web auth-web-faint"
          pathLength="1"
        />
        <g className="auth-runner-body">
          <ellipse
            cx="321"
            cy="382"
            rx="88"
            ry="130"
            fill="#170f35"
            opacity=".35"
            filter="url(#runnerGlow)"
          />
          <path
            d="M280 275c-28-30-13-83 37-91 51-8 83 34 61 74-15 28-63 42-98 17Z"
            fill="url(#runnerSuit)"
            stroke="#fff1bc"
            strokeWidth="4"
          />
          <path d="M302 197l12 38m35-40-14 40m-41-17 54 7" className="auth-mask-line" />
          <path
            d="M296 289c-30 52-45 100-39 145m88-145c28 53 42 100 35 144"
            className="auth-limb"
          />
          <path d="M258 430c-30 41-61 70-102 82m225-82c42 38 74 53 117 54" className="auth-limb" />
          <path d="M265 340c-49 14-80 5-112-18m192 15c46 22 78 20 112 4" className="auth-limb" />
          <path d="M244 503l-42 44m175-47 57 34" className="auth-limb auth-limb-thin" />
          <circle cx="306" cy="270" r="6" fill="#fff1bc" />
          <circle cx="353" cy="270" r="6" fill="#fff1bc" />
        </g>
        <g className="auth-runner-sparkles">
          <circle cx="167" cy="164" r="5" />
          <circle cx="514" cy="318" r="7" />
          <circle cx="112" cy="418" r="4" />
        </g>
      </svg>
      <div className="auth-scene-label">
        <span className="auth-scene-dot" />
        Web Runner online
      </div>
    </div>
  );
}

function AuthPage() {
  const { redirect: redirectTo } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const [busy, setBusy] = useState<"email" | "google" | "github" | "reset" | "resend" | null>(null);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [signedUp, setSignedUp] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [accountStatus, setAccountStatus] = useState<"suspended" | "deletion_pending" | null>(null);
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "unavailable">(
    "checking",
  );

  // Supabase JS detects and exchanges PKCE `code` values during client
  // initialization. Surface callback failures once without handling the code
  // a second time (which would race the SDK's exchange).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get("error_description") ?? params.get("error");
    if (!error) return;
    logAuthError("OAuth callback", error);
    toast.error("Could not complete sign-in", { description: authErrorMessage(error) });
    window.history.replaceState({}, document.title, window.location.pathname);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const checkHealth = async () => {
      try {
        const response = await fetch("/api/health", { cache: "no-store" });
        if (!cancelled) setBackendStatus(response.ok ? "ready" : "unavailable");
      } catch {
        if (!cancelled) setBackendStatus("unavailable");
      }
    };
    void checkHealth();
    const interval = window.setInterval(() => void checkHealth(), 15000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  // Post-auth destination: the auth gate's redirect param (deep links such
  // as invite URLs), or a value stashed before a full-page OAuth round-trip.
  const goToApp = useCallback(() => {
    const dest = safeAppPath(takePostAuthRedirect()) ?? safeAppPath(redirectTo) ?? "/chat";
    if (dest === "/chat") {
      void navigate({ to: "/chat", replace: true });
    } else {
      router.history.replace(dest);
    }
  }, [navigate, redirectTo, router]);

  const continueExistingSession = useCallback(async () => {
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!data.session) return;
    const status = await getAccountStatus();
    if (status === "suspended" || status === "deletion_pending") {
      setAccountStatus(status);
      return;
    }
    // New OAuth users have no profile until the existing useProfile bootstrap
    // runs in the app. Keep that distinct from a verified active account.
    goToApp();
  }, [goToApp]);

  async function cancelAccountDeletion() {
    setBusy("email");
    try {
      const { error } = await supabase.rpc("cancel_account_deletion");
      if (error) throw error;
      setAccountStatus(null);
      toast.success("Deletion cancelled — your account is restored.");
      goToApp();
    } catch (error) {
      toast.error("Could not cancel account deletion", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  // Already signed in? Go straight to the app.
  useEffect(() => {
    const reportStatusFailure = () =>
      toast.error("Could not check account status", {
        description: "We couldn't verify your account status. Check your connection and try again.",
      });
    void continueExistingSession().catch((error) => {
      logAuthError("Account status verification", error);
      reportStatusFailure();
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      // Supabase holds its auth lock while notifying listeners. Defer follow-up
      // Supabase requests until the callback returns, or OAuth code exchange can
      // deadlock while checking the session/profile.
      if (event === "SIGNED_IN") {
        window.setTimeout(() => {
          void continueExistingSession().catch((error) => {
            logAuthError("Account status verification after sign-in", error);
            reportStatusFailure();
          });
        }, 0);
      }
    });
    return () => subscription.unsubscribe();
  }, [continueExistingSession]);

  function validate(): string | null {
    const e = emailSchema.safeParse(email);
    if (!e.success) return e.error.issues[0]?.message ?? "Invalid email";
    const p = passwordSchema.safeParse(password);
    if (!p.success) return p.error.issues[0]?.message ?? "Invalid password";
    if (mode === "signup") {
      if (!displayName.trim()) return "Enter your name";
      const u = usernameSchema.safeParse(username);
      if (!u.success) return u.error.issues[0]?.message ?? "Invalid username";
      if (!normalizePhone(phone)) return "Enter a valid phone number with country code";
    }
    return null;
  }

  async function handleEmailAuth() {
    const problem = validate();
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusy("email");
    try {
      if (mode === "signup") {
        const cleanUsername = username.trim().toLowerCase();
        const cleanPhone = normalizePhone(phone)!;

        // Both must be unique across the app — check before creating the user.
        const [
          { data: usernameFree, error: usernameError },
          { data: phoneFree, error: phoneError },
        ] = await Promise.all([
          supabase.rpc("is_username_available", { _username: cleanUsername }),
          supabase.rpc("is_phone_available", { _phone: cleanPhone }),
        ]);
        if (usernameError) throw usernameError;
        if (phoneError) throw phoneError;
        if (usernameFree === false) {
          toast.error("That username is already taken", {
            description: "Pick a different one.",
          });
          return;
        }
        if (phoneFree === false) {
          toast.error("That phone number is already registered", {
            description: "Sign in instead, or use another number.",
          });
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: displayName.trim(),
              username: cleanUsername,
              phone: cleanPhone,
            },
            emailRedirectTo: getAuthRedirect("/auth"),
          },
        });
        if (error) throw error;
        if (!data.session) {
          // Email confirmation required — show the check-your-inbox state.
          setSignedUp(true);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }

      await continueExistingSession();
    } catch (e) {
      logAuthError(mode === "signup" ? "Email sign-up" : "Email sign-in", e);
      toast.error(mode === "signup" ? "Could not create account" : "Sign-in failed", {
        description: authErrorMessage(e),
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleResendConfirmation() {
    if (!emailSchema.safeParse(email).success) {
      toast.error("Enter the email address you used to sign up");
      return;
    }
    setBusy("resend");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: getAuthRedirect("/auth") },
      });
      if (error) throw error;
      toast.success("Confirmation email sent", {
        description: "Check your inbox and spam folder, then sign in.",
      });
    } catch (error) {
      toast.error("Could not resend confirmation email", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleOAuth(provider: "google" | "github", label: string) {
    setBusy(provider);
    try {
      // A full-page OAuth round-trip drops the redirect param — stash it.
      stashPostAuthRedirect(safeAppPath(redirectTo) ?? "/chat");
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: getAuthRedirect("/auth") },
      });
      if (error) {
        logAuthError(`${label} OAuth start`, error);
        toast.error(`${label} sign-in failed`, {
          description: authErrorMessage(error),
        });
        return;
      }
      if (data.url) {
        window.location.assign(data.url);
      } else {
        goToApp();
      }
    } catch (error) {
      logAuthError(`${label} OAuth start`, error);
      toast.error(`${label} sign-in failed`, {
        description: authErrorMessage(error),
      });
    } finally {
      setBusy(null);
    }
  }

  function handleGoogle() {
    return handleOAuth("google", "Google");
  }

  function handleGitHub() {
    return handleOAuth("github", "GitHub");
  }

  async function handleForgotPassword() {
    const e = emailSchema.safeParse(email);
    if (!e.success) {
      toast.error("Enter your email address first");
      return;
    }
    setBusy("reset");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: getAuthRedirect("/reset-password"),
      });
      if (error) throw error;
      toast.success("Password reset email sent", {
        description: "Check your inbox for a reset link.",
      });
      setForgotMode(false);
    } catch (err) {
      toast.error("Could not send reset email", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(420px,0.86fr)]">
      <section className="relative hidden overflow-hidden bg-primary p-10 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <WebRunnerScene />
        <div className="relative z-10 flex items-center gap-3">
          <BrandMark className="h-11 w-11 rounded-xl" />
          <span className="text-xl font-semibold tracking-tight">Ping</span>
        </div>
        <div className="relative z-10 max-w-xl pb-10">
          <p className="mb-4 text-sm font-medium uppercase tracking-[0.18em] opacity-80">
            Real-time conversations
          </p>
          <h2 className="max-w-lg text-5xl font-semibold leading-[1.05]">
            Stay close to the people who matter.
          </h2>
          <p className="mt-6 max-w-md text-base leading-7 opacity-80">
            Message privately, create group chats, share photos and voice notes, and connect with
            voice or video calls.
          </p>
        </div>
        <div className="absolute -bottom-32 -right-24 h-96 w-96 rounded-full border-[48px] border-primary-foreground/10" />
        <div className="absolute -right-16 top-24 h-56 w-56 rounded-full border-[32px] border-primary-foreground/10" />
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandMark className="h-11 w-11 rounded-xl" />
            <span className="text-xl font-semibold tracking-tight">Ping</span>
          </div>
          <Card className="border-0 bg-transparent shadow-none">
            <CardHeader className="px-0">
              <h1 className="text-3xl font-semibold tracking-tight">
                {forgotMode
                  ? "Reset your password"
                  : signedUp
                    ? "Check your email"
                    : mode === "signin"
                      ? "Welcome back"
                      : "Create your account"}
              </h1>
              <CardDescription className="text-base">
                {forgotMode
                  ? "We’ll send you a secure link to choose a new password."
                  : signedUp
                    ? `We sent a confirmation link to ${email}.`
                    : mode === "signin"
                      ? "Sign in to continue your conversations."
                      : "Join Ping with your name, phone number and email."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 px-0">
              {accountStatus ? (
                <div className="space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
                  <p className="text-sm text-muted-foreground">
                    {accountStatus === "deletion_pending"
                      ? "Your account is scheduled for permanent deletion. You can recover it during the 30-day recovery period."
                      : "Your account is suspended. Contact Ping support if you believe this is a mistake."}
                  </p>
                  {accountStatus === "deletion_pending" ? (
                    <Button
                      className="w-full"
                      onClick={() => void cancelAccountDeletion()}
                      disabled={busy !== null}
                    >
                      {busy === "email" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Cancel deletion and recover
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => void supabase.auth.signOut()}
                    disabled={busy !== null}
                  >
                    Sign out
                  </Button>
                </div>
              ) : signedUp ? (
                <div className="space-y-3">
                  <Button
                    className="w-full"
                    onClick={() => void handleResendConfirmation()}
                    disabled={busy !== null}
                  >
                    {busy === "resend" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Resend confirmation email
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setSignedUp(false);
                      setMode("signin");
                    }}
                    disabled={busy !== null}
                  >
                    Back to sign in
                  </Button>
                </div>
              ) : forgotMode ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="reset-email">Email</Label>
                    <Input
                      id="reset-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                  <Button
                    className="w-full"
                    onClick={() => void handleForgotPassword()}
                    disabled={busy !== null}
                  >
                    {busy === "reset" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Send reset link
                  </Button>
                  <Button variant="ghost" className="w-full" onClick={() => setForgotMode(false)}>
                    Back to sign in
                  </Button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 rounded-lg border bg-muted/40 p-1">
                    <Button
                      type="button"
                      variant={mode === "signin" ? "default" : "ghost"}
                      onClick={() => setMode("signin")}
                    >
                      Sign in
                    </Button>
                    <Button
                      type="button"
                      variant={mode === "signup" ? "default" : "ghost"}
                      onClick={() => setMode("signup")}
                    >
                      Sign up
                    </Button>
                  </div>
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
                  >
                    <span
                      className={
                        backendStatus === "ready"
                          ? "h-2 w-2 rounded-full bg-online"
                          : backendStatus === "checking"
                            ? "h-2 w-2 animate-pulse rounded-full bg-muted-foreground"
                            : "h-2 w-2 rounded-full bg-destructive"
                      }
                    />
                    {backendStatus === "ready"
                      ? "Service ready"
                      : backendStatus === "checking"
                        ? "Checking service…"
                        : "Service unavailable — retrying automatically"}
                  </div>
                  <AuthFields
                    mode={mode}
                    email={email}
                    setEmail={setEmail}
                    password={password}
                    setPassword={setPassword}
                    displayName={displayName}
                    setDisplayName={setDisplayName}
                    username={username}
                    setUsername={setUsername}
                    phone={phone}
                    setPhone={setPhone}
                    onSubmit={() => void handleEmailAuth()}
                  />
                  <Button
                    className="w-full"
                    onClick={() => void handleEmailAuth()}
                    disabled={busy !== null}
                  >
                    {busy === "email" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    {mode === "signin" ? "Sign in" : "Create account"}
                  </Button>
                  {mode === "signin" ? (
                    <button
                      type="button"
                      onClick={() => setForgotMode(true)}
                      className="w-full text-center text-sm text-primary hover:underline"
                    >
                      Forgot your password?
                    </button>
                  ) : null}
                  <div className="flex items-center gap-3">
                    <span className="h-px flex-1 bg-border" />
                    <span className="text-xs text-muted-foreground">or</span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <Button
                    variant="outline"
                    className="w-full gap-2"
                    onClick={() => void handleGoogle()}
                    disabled={busy !== null}
                  >
                    {busy === "google" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <GoogleIcon />
                    )}
                    Continue with Google
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full gap-2"
                    onClick={() => void handleGitHub()}
                    disabled={busy !== null}
                  >
                    {busy === "github" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <GitHubIcon />
                    )}
                    Continue with GitHub
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}

function AuthFields({
  mode,
  email,
  setEmail,
  password,
  setPassword,
  displayName,
  setDisplayName,
  username = "",
  setUsername,
  phone = "",
  setPhone,
  onSubmit,
}: {
  mode: "signin" | "signup";
  email: string;
  setEmail: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  displayName: string;
  setDisplayName: (v: string) => void;
  username?: string;
  setUsername?: (v: string) => void;
  phone?: string;
  setPhone?: (v: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div
      className="space-y-3"
      onKeyDown={(e) => {
        if (e.key === "Enter") onSubmit();
      }}
    >
      {mode === "signup" ? (
        <>
          <div className="space-y-2">
            <Label htmlFor="name">Your name</Label>
            <Input
              id="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ada Lovelace"
              maxLength={60}
              autoComplete="name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              value={username}
              onChange={(e) =>
                setUsername?.(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
              }
              placeholder="ada_lovelace"
              maxLength={20}
              autoComplete="username"
            />
            <p className="text-xs text-muted-foreground">
              Must be unique — 3–20 letters, numbers or underscore.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">Phone number</Label>
            <Input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone?.(e.target.value)}
              placeholder="+91 98765 43210"
              autoComplete="tel"
            />
            <p className="text-xs text-muted-foreground">
              Include your country code. Used so friends can find you.
            </p>
          </div>
        </>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
        />
      </div>
    </div>
  );
}

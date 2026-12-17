import { PASSWORD_MIN_LENGTH, passwordStrength } from "@shared/password";
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  LogOut,
  MessageCircle,
  ShieldAlert,
  Ticket,
  Trash2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import WalletPanel from "@/components/customer/WalletPanel";
import MessageComposer, {
  type CustomerAttachment,
} from "@/components/customer/MessageComposer";
import { readBrowserStorage, removeBrowserStorage, writeBrowserStorage } from "@/lib/safeStorage";

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          theme?: string;
        }
      ) => string;
      reset: (id?: string) => void;
      remove: (id: string) => void;
    };
    onCustomerTurnstile?: () => void;
  }
}
const api = trpc as any;
const baseInput =
  "w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-fg placeholder:text-fg-muted focus:border-brand focus:outline-none";
const button =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40";
const quiet =
  "rounded-lg border border-line bg-raised px-4 py-2.5 text-sm text-fg hover:border-brand disabled:opacity-40";
type TicketRow = {
  id: number;
  subject: string;
  status: string;
  createdAt: string;
  lastMessageAt: string;
  unreadCount: number;
};
type Message = {
  id: string;
  authorType: "customer" | "admin";
  authorName: string;
  body: string;
  createdAt: string;
  attachments: {
    fileName: string;
    mime: string;
    size: number;
    signedUrl: string;
  }[];
};
function displayAccountError(message: string) {
  if (message.includes("ACCOUNT_BANNED_PERMANENT"))
    return "This account is permanently blocked.";
  const match = /ACCOUNT_BANNED_UNTIL:(\d+)/.exec(message);
  if (match) {
    const expiry = Number(match[1]);
    const minutes = Math.max(1, Math.ceil((expiry - Date.now()) / 60_000));
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const remainder = minutes % 60;
    const remaining = days ? `${days}d ${hours}h` : hours ? `${hours}h ${remainder}m` : `${remainder}m`;
    return `This account is temporarily blocked. It will unlock in ${remaining}, at ${new Date(expiry).toLocaleString()}.`;
  }
  return message;
}
function readCookie(name: string) {
  return (
    document.cookie
      .split(";")
      .map(x => x.trim())
      .find(x => x.startsWith(`${name}=`))
      ?.slice(name.length + 1) ?? ""
  );
}
function Turnstile({
  sitekey,
  onToken,
}: {
  sitekey: string;
  onToken: (t: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    id = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!sitekey) return;
    let gone = false;
    const mount = () => {
      if (gone || !host.current || !window.turnstile) return;
      id.current = window.turnstile.render(host.current, {
        sitekey,
        theme: "dark",
        callback: onToken,
        "expired-callback": () => onToken(""),
        "error-callback": () => onToken(""),
      });
    };
    if (window.turnstile) mount();
    else {
      window.onCustomerTurnstile = mount;
      const script = document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onCustomerTurnstile&render=explicit";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    return () => {
      gone = true;
      if (id.current) window.turnstile?.remove(id.current);
      if (window.onCustomerTurnstile === mount)
        delete window.onCustomerTurnstile;
    };
  }, [sitekey, onToken]);
  return (
    <div>
      <div ref={host} className="min-h-[66px]" />
      {!sitekey && (
        <p className="flex items-center gap-2 text-xs text-red-300">
          <ShieldAlert size={15} /> Sign-in protection is unavailable. Please
          try again later.
        </p>
      )}
    </div>
  );
}

function StrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const st = passwordStrength(password);
  const color = st.level === "low" ? "bg-red-500" : st.level === "balanced" ? "bg-yellow-400" : "bg-green-500";
  const text = st.level === "low" ? "text-red-300" : st.level === "balanced" ? "text-yellow-300" : "text-green-300";
  return (
    <div className="space-y-1" aria-live="polite">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${st.percent}%` }} />
      </div>
      <p className={`text-xs ${text}`}>Password strength: <b>{st.label}</b> — {st.hint}</p>
    </div>
  );
}

function date(value: string) {
  return new Date(value).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
export default function Account() {
  const config = api.customer.auth.config.useQuery();
  const me = api.customer.auth.me.useQuery();
  // A "verify your email" screen may be restored only briefly (the link lives 10 minutes).
  // A stale browser copy must never override the server's verification state.
  const pendingVerification = (() => {
    try {
      const saved = JSON.parse(readBrowserStorage("noizy-pending-verification") || "null");
      return saved && typeof saved.at === "number" && Date.now() - saved.at < 15 * 60_000 ? saved : null;
    } catch { return null; }
  })();
  const ticketFromUrl = new URLSearchParams(window.location.search).get("ticket");
  const initialTicket = ticketFromUrl && /^[1-9]\d*$/.test(ticketFromUrl) ? Number(ticketFromUrl) : null;
  const [mode, setMode] = useState<"login" | "register" | "verify" | "forgot" | "resetPassword">(pendingVerification?.mode === "verify" ? "verify" : new URLSearchParams(window.location.search).has("reset") ? "resetPassword" : "login"),
    [email, setEmail] = useState(typeof pendingVerification?.email === "string" ? pendingVerification.email : ""),
    [name, setName] = useState(""),
    [age, setAge] = useState(""),
    [password, setPassword] = useState(""),
    [newPassword, setNewPassword] = useState(""),
    [code, setCode] = useState(""),
    [token, setToken] = useState(""),
    [error, setError] = useState(() => {
      const reason = new URLSearchParams(window.location.search).get("authError");
      return reason === "cancelled"
        ? "Google sign-in was cancelled."
        : reason
          ? "Google sign-in could not be completed. Please try again."
          : "";
    }),
    [notice, setNotice] = useState(""),
    [ticket, setTicket] = useState<number | null>(initialTicket),
    [subject, setSubject] = useState(""),
    [newTicket, setNewTicket] = useState(false),
    [deleting, setDeleting] = useState(false),
    [deleteCode, setDeleteCode] = useState("");
  const [googlePending, setGooglePending] = useState(false);
  const utils = api.useUtils();
  const tickets = api.customer.tickets.list.useQuery(undefined, {
    enabled:
      !!me.data?.account?.emailVerifiedAt &&
      !!me.data?.account?.profileComplete,
    refetchInterval: 20000,
  });
  const thread = api.customer.tickets.messages.useQuery(
    { ticketId: ticket },
    { enabled: !!ticket && !!me.data?.account?.emailVerifiedAt && !!me.data?.account?.profileComplete, refetchInterval: 5000 }
  );
  useEffect(() => {
    const url = new URL(window.location.href);
    if (ticket) url.searchParams.set("ticket", String(ticket));
    else url.searchParams.delete("ticket");
    url.searchParams.delete("authError");
    window.history.replaceState(null, "", url);
  }, [ticket]);
  const refresh = async () => {
    await me.refetch();
    await tickets.refetch();
  };
  const auth = api.customer.auth;
  const verifyLink = auth.verifyEmailLink.useMutation({ onSuccess: async () => { removeBrowserStorage("noizy-pending-verification"); await refresh(); } });
  const chatScroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = chatScroll.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [thread.data?.length, ticket]);
  // 60-second gap between e-mails: one shared countdown for "send reset link" and "resend verification".
  const [mailWaitUntil, setMailWaitUntil] = useState(0);
  const [, forceTick] = useState(0);
  useEffect(() => {
    if (mailWaitUntil <= Date.now()) return;
    const id = window.setInterval(() => {
      forceTick(n => n + 1);
      if (Date.now() >= mailWaitUntil) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [mailWaitUntil]);
  const mailWait = Math.max(0, Math.ceil((mailWaitUntil - Date.now()) / 1000));
  const startMailWait = (seconds = 60) => setMailWaitUntil(Date.now() + seconds * 1000);
  const resetRequest = auth.requestPasswordReset.useMutation();
  const resetPassword = auth.completePasswordReset.useMutation({ onSuccess: () => { setMode("login"); setNewPassword(""); setNotice("Password updated. Please sign in with your new password."); } });
  // Captured once on first render. The URL is cleaned afterwards (below), so re-reading it on every render
  // would turn the token into null while typing and leave "Save new password" disabled.
  const [resetToken] = useState<string | null>(() => new URLSearchParams(window.location.search).get("reset"));
  // Reset links carry their expiry inside the payload (id.expiresAt.hash.nonce, base64url). Read it for a live countdown.
  const resetExpiresAt = (() => {
    if (!resetToken) return 0;
    try {
      const b64 = resetToken.split(".")[0]!.replace(/-/g, "+").replace(/_/g, "/");
      return Number(atob(b64).split(".")[1]) || 0;
    } catch { return 0; }
  })();
  const [resetNow, setResetNow] = useState(() => Date.now());
  useEffect(() => {
    if (!resetExpiresAt || resetNow >= resetExpiresAt) return;
    const id = window.setInterval(() => setResetNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [resetExpiresAt, resetNow >= resetExpiresAt]);
  const resetSecondsLeft = resetExpiresAt ? Math.max(0, Math.ceil((resetExpiresAt - resetNow) / 1000)) : 0;
  const resetExpired = !resetToken || (resetExpiresAt > 0 && resetSecondsLeft <= 0);
  const resetClock = `${Math.floor(resetSecondsLeft / 60)}:${String(resetSecondsLeft % 60).padStart(2, "0")}`;
  const verifyToken = new URLSearchParams(window.location.search).get("verify");
  const linkAttempted = useRef(false);
  useEffect(() => {
    if (!verifyToken || linkAttempted.current) return;
    linkAttempted.current = true;
    const url = new URL(window.location.href); url.searchParams.delete("verify"); window.history.replaceState(null, "", url);
    void verifyLink.mutateAsync({ token: verifyToken }).catch((e: any) => setError(e?.message || "Verification link expired. Request a new email."));
  }, [verifyToken]);
  const resetAttempted = useRef(false);
  useEffect(() => {
    if (!resetToken || resetAttempted.current) return;
    resetAttempted.current = true;
    const url = new URL(window.location.href); url.searchParams.delete("reset"); window.history.replaceState(null, "", url);
  }, [resetToken]);
  useEffect(() => {
    if (mode === "verify" && email && !me.data?.account?.emailVerifiedAt) writeBrowserStorage("noizy-pending-verification", JSON.stringify({ mode, email, at: Date.now() }));
    else removeBrowserStorage("noizy-pending-verification");
  }, [mode, email, me.data?.account?.emailVerifiedAt]);
  useEffect(() => {
    // Server says verified (any method: link, Google, admin) -> drop any leftover verify screen.
    if (me.data?.account?.emailVerifiedAt) {
      removeBrowserStorage("noizy-pending-verification");
      setMode(current => (current === "verify" ? "login" : current));
    }
  }, [me.data?.account?.emailVerifiedAt]);
  const register = auth.register.useMutation({
    onSuccess: (r: any) => {
      setMode("verify");
      startMailWait(r?.retryAfterSeconds ?? 60);
      if (r?.emailSent === false) {
        setError("Your account was created, but we could not send the verification email right now. Press Resend in a minute, or contact an admin.");
        setNotice("");
      } else {
        setNotice("Check your email (and the spam folder) and open the verification link. It expires in 10 minutes.");
      }
    },
  });
  const resend = auth.resendCode.useMutation();
  const resendVerificationLink = async (targetEmail: string) => {
    setError(""); setNotice("");
    try {
      await resend.mutateAsync({ email: targetEmail });
      startMailWait(60);
      setNotice("If this account needs verification, a secure link has been sent. It expires in 10 minutes.");
    } catch (e: any) {
      const m = /wait (\d+)s/.exec(e?.message || "");
      if (m) startMailWait(Number(m[1]));
      setError(e?.message || "The verification link could not be sent.");
    }
  };
  const login = auth.login.useMutation({
    onSuccess: (r: any) => {
      if (r?.verificationRequired) {
        setMode("verify");
        setNotice("Verify your email to continue.");
      } else void refresh();
    },
  });
  const complete = auth.completeProfile.useMutation({ onSuccess: refresh });
  const logout = auth.logout.useMutation({ onSuccess: refresh });
  const requestDelete = api.customer.account.requestDeletionCode.useMutation({
    onSuccess: () => setNotice("A confirmation code was sent to your email."),
  });
  const deleteAccount = api.customer.account.deleteWithCode.useMutation({
    onSuccess: () => {
      setDeleting(false);
      setDeleteCode("");
      void refresh();
    },
  });
  const create = api.customer.tickets.create.useMutation({
    onSuccess: (r: any) => {
      setNewTicket(false);
      setSubject("");
      setTicket(Number(r.id));
      void tickets.refetch();
    },
  });
  const send = api.customer.tickets.send.useMutation({
    onSuccess: () => {
      void thread.refetch();
      void tickets.refetch();
    },
  });
  const run = (fn: () => Promise<any>) => {
    setError("");
    setNotice("");
    return fn().catch((e: any) =>
      setError(
        displayAccountError(e?.message || "That request could not be completed. Please try again.")
      )
    );
  };
  const runComposer = async (fn: () => Promise<any>) => {
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e: any) {
      setError(e?.message || "Message could not be sent. Your draft is still here.");
      throw e;
    }
  };
  const account = me.data?.account,
    verified = !!account?.emailVerifiedAt,
    completeProfile = !!account?.profileComplete,
    allowed = !!account && verified && completeProfile;
  const google = async () => {
    if (!token || googlePending) {
      if (!token) setError("Complete the Turnstile checkbox first.");
      return;
    }
    setGooglePending(true);
    setError("");
    try {
      const response = await fetch("/api/oauth/google/customer-login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ turnstileToken: token }),
      });
      const data = await response.json().catch(() => ({})) as { url?: string; error?: string };
      if (!response.ok || typeof data.url !== "string") {
        throw new Error(data.error || "Google login could not be started. Refresh the page and try again.");
      }
      window.location.assign(data.url);
    } catch (e: any) {
      setError(e?.message || "Google login could not be started. Please try again.");
      setGooglePending(false);
    }
  };
  const viewAttachments = (items: Message["attachments"]) =>
    items.map((f, i) => (
      <a
        key={i}
        href={f.signedUrl}
        target="_blank"
        rel="noreferrer"
        className="mt-2 block overflow-hidden rounded-lg border border-line bg-ink text-xs text-fg"
      >
        <span className="block p-2">{f.fileName}</span>
        {f.mime.startsWith("image/") ? (
          <img
            src={f.signedUrl}
            alt={f.fileName}
            className="max-h-64 w-auto max-w-full object-contain"
          />
        ) : f.mime.startsWith("video/") ? (
          <video src={f.signedUrl} controls className="max-h-64 max-w-full" />
        ) : f.mime.startsWith("audio/") ? (
          <audio src={f.signedUrl} controls className="max-w-full" />
        ) : null}
      </a>
    ));
  return (
    <main className="min-h-screen bg-ink text-fg">
      <header className="border-b border-line bg-[#0b0618]/95 backdrop-blur-xl">
        <div className="container flex h-16 items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-fg-muted hover:text-fg"
          >
            <ArrowLeft size={16} /> Store
          </Link>
          <span className="font-display text-sm font-bold tracking-[.16em]">
            NOIZY<span className="text-brand"> / ACCOUNT</span>
          </span>
          {account ? (
            <button
              className="text-xs text-fg-muted hover:text-fg"
              onClick={() => void run(() => logout.mutateAsync())}
            >
              <LogOut size={16} />
            </button>
          ) : (
            <span />
          )}
        </div>
      </header>
      <div className="container max-w-5xl py-8 sm:py-12">
        <div className="mb-8">
          <p className="kicker">CUSTOMER SUPPORT</p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
            Your account<span className="text-brand">.</span>
          </h1>
          <p className="mt-2 text-sm text-fg-muted">
            Account access and private support conversations.
          </p>
        </div>
        {!account && (
          <section className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-5 sm:p-8">
            {(mode === "login" || mode === "register") && (<div className="mb-5 flex gap-2">
              <button
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`${mode === "login" ? button : quiet} flex-1`}
              >
                Sign in
              </button>
              <button
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
                className={`${mode === "register" ? button : quiet} flex-1`}
              >
                Create account
              </button>
            </div>)}
            {mode === "verify" ? (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-semibold">
                  Verify your email
                </h2>
                <p className="text-sm text-fg-muted">
                  Open the secure verification link sent to {email}; your account will verify automatically. The link expires in 10 minutes.
                </p>
                <button
                  type="button"
                  className="w-full text-xs text-fg-muted hover:text-fg"
                  disabled={mailWait > 0 || resend.isPending}
                  onClick={() => void resendVerificationLink(email)}
                >
                  {mailWait > 0 ? `Resend in ${mailWait}s` : "Resend verification link"}
                </button>
                <button type="button" className="w-full text-xs text-fg-muted hover:text-fg" onClick={() => { setMode("login"); setError(""); }}>Back to sign in</button>
              </div>
            ) : mode === "forgot" ? (
              <form onSubmit={e => { e.preventDefault(); if (!token) return setError("Complete the sign-in check first."); if (mailWait > 0) return; setError(""); void resetRequest.mutateAsync({ email, turnstileToken: token }).then(() => { startMailWait(60); setNotice("If that account exists, a password reset link has been emailed. You can request another one in 60 seconds."); }).catch((e: any) => { const m = /wait (\d+)s/.exec(e?.message || ""); if (m) startMailWait(Number(m[1])); setError(e?.message || "The request could not be completed."); }); }} className="space-y-4">
                <h2 className="font-display text-xl font-semibold">Reset password</h2>
                <p className="text-sm text-fg-muted">Enter your email. If an account exists, we will send a secure reset link. Google sign-in passwords must be changed through Google account recovery.</p>
                <input className={baseInput} type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" />
                <Turnstile sitekey={config.data?.turnstileSiteKey || ""} onToken={setToken} />
                <button className={`${button} w-full`} disabled={resetRequest.isPending || !token || mailWait > 0}>{mailWait > 0 ? `Send again in ${mailWait}s` : "Send reset link"}</button>
                <button type="button" className="w-full text-xs text-fg-muted" onClick={() => setMode("login")}>Back to sign in</button>
              </form>
            ) : mode === "resetPassword" ? (
              <form onSubmit={e => { e.preventDefault(); if (resetExpired) return setError("This reset link has expired. Request a new one."); void run(() => resetPassword.mutateAsync({ token: resetToken, password: newPassword })); }} className="space-y-4">
                <h2 className="font-display text-xl font-semibold">Choose a new password</h2>
                <input className={baseInput} type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={256} required value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="New password (10+ characters)" />
                <StrengthMeter password={newPassword} />
                {resetExpired ? (
                  <p className="text-sm text-red-400">This reset link has expired or was already used. Request a new one below.</p>
                ) : resetExpiresAt > 0 ? (
                  <p className="text-xs text-fg-muted">This link expires in <span className="font-mono">{resetClock}</span></p>
                ) : null}
                <button className={`${button} w-full`} disabled={resetPassword.isPending || resetExpired || !passwordStrength(newPassword).allowed}>{resetPassword.isPending ? "Saving…" : "Save new password"}</button>
                {resetExpired && <button type="button" className="w-full text-sm text-red-400 hover:text-red-300" onClick={() => { setMode("forgot"); setError(""); }}>Request a new reset link</button>}
                <button type="button" className="w-full text-xs text-fg-muted hover:text-fg" onClick={() => { setMode("login"); setError(""); }}>Back to sign in</button>
              </form>
            ) : (
              <form
                onSubmit={e => {
                  e.preventDefault();
                  if (!config.data?.turnstileSiteKey)
                    return setError(
                      "Sign-in protection is not configured. Please try later."
                    );
                  if (!token)
                    return setError("Complete the Turnstile checkbox first.");
                  if (mode === "register" && !passwordStrength(password).allowed)
                    return setError("Password is too weak. " + passwordStrength(password).hint);
                  void run(() =>
                    mode === "register"
                      ? register.mutateAsync({
                          email,
                          name,
                          age: Number(age),
                          password,
                          turnstileToken: token,
                        })
                      : login.mutateAsync({
                          email,
                          password,
                          turnstileToken: token,
                        })
                  );
                }}
                className="space-y-3"
              >
                <h2 className="font-display text-xl font-semibold">
                  {mode === "login" ? "Welcome back" : "Join the crew"}
                </h2>
                {mode === "register" && (
                  <>
                    <input
                      className={baseInput}
                      autoComplete="name"
                      required
                      maxLength={100}
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="Name"
                    />
                    <label className="block text-xs text-fg-muted">
                      Age (integer only; you must be at least 13)
                      <input
                        className={`${baseInput} mt-1`}
                        type="number"
                        min={13}
                        max={120}
                        step={1}
                        required
                        value={age}
                        onChange={e => setAge(e.target.value)}
                        placeholder="Age"
                      />
                    </label>
                  </>
                )}
                <input
                  className={baseInput}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="Email"
                />
                <input
                  className={baseInput}
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength={mode === "register" ? PASSWORD_MIN_LENGTH : 1}
                  maxLength={256}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "Password (10+ characters)" : "Password"}
                />
                {mode === "register" && <StrengthMeter password={password} />}
                {mode === "login" && <button type="button" className="text-xs text-brand hover:underline" onClick={() => { setMode("forgot"); setError(""); setToken(""); }}>Forgot password?</button>}
                <Turnstile
                  sitekey={config.data?.turnstileSiteKey || ""}
                  onToken={setToken}
                />
                {config.isLoading && (
                  <p className="text-xs text-fg-muted">
                    Loading sign-in protection…
                  </p>
                )}
                <button
                  className={`${button} w-full`}
                  disabled={
                    register.isPending ||
                    login.isPending ||
                    !config.data?.turnstileSiteKey ||
                    !token
                  }
                >
                  {mode === "login" ? "Sign in" : "Create account"}
                </button>
                <div className="flex items-center gap-3 py-1 text-[10px] uppercase tracking-widest text-fg-muted">
                  <span className="h-px flex-1 bg-line" />
                  or
                  <span className="h-px flex-1 bg-line" />
                </div>
                <button
                  type="button"
                  id="customer-google-signin"
                  className={`${quiet} w-full`}
                  disabled={!config.data?.turnstileSiteKey || !token || googlePending}
                  onClick={() => void google()}
                >
                  {googlePending ? "Connecting to Google…" : "Continue with Google"}
                </button>
              </form>
            )}
          </section>
        )}
        {account && !verified && (
          <section className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-6">
            <h2 className="font-display text-xl font-semibold">
              Verify your email
            </h2>
            <p className="mt-2 text-sm text-fg-muted">
              Open the secure verification link sent to {account.email}. The link verifies your account automatically and expires in 10 minutes.
            </p>
            <button
              type="button"
              className={`${button} mt-4`}
              disabled={mailWait > 0 || resend.isPending}
                  onClick={() => void resendVerificationLink(account.email)}
            >
              {mailWait > 0 ? `Resend in ${mailWait}s` : "Resend verification link"}
            </button>
          </section>
        )}
        {account && verified && !completeProfile && (
          <section className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-6">
            <h2 className="font-display text-xl font-semibold">
              Finish your profile
            </h2>
            <p className="mt-2 text-sm text-fg-muted">
              Add your name and age to open support tickets.
            </p>
            <form
              className="mt-4 space-y-3"
              onSubmit={e => {
                e.preventDefault();
                if (Number(age) < 13)
                  return setError("You must be at least 13.");
                void run(() =>
                  complete.mutateAsync({ name, age: Number(age) })
                );
              }}
            >
              <input
                className={baseInput}
                required
                maxLength={100}
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Name"
              />
              <label className="block text-xs text-fg-muted">
                Age (integer only)
                <input
                  className={`${baseInput} mt-1`}
                  type="number"
                  min={13}
                  max={120}
                  step={1}
                  required
                  value={age}
                  onChange={e => setAge(e.target.value)}
                  placeholder="Age"
                />
              </label>
              <button className={button}>Save profile</button>
            </form>
          </section>
        )}
        {allowed && (
          <>
            <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-fg-muted">
                  Signed in as
                </p>
                <p className="mt-1 font-medium">
                  {account.name}{" "}
                  <span className="text-fg-muted">· {account.email}</span>
                </p>
              </div>
            </section>
            <WalletPanel />
            <section className="overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <Ticket size={18} className="text-brand" />
                    <h2 className="font-display text-lg font-semibold">
                      Messages
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-fg-muted">
                    Chat directly with our admins. Only you and our team can read these.
                  </p>
                </div>
                <button
                  className={button}
                  onClick={() => {
                    setNewTicket(true);
                    setTicket(null);
                  }}
                >
                  New message
                </button>
              </div>
              <div className="grid h-[min(78dvh,780px)] min-h-[420px] grid-rows-[minmax(0,1fr)] md:grid-cols-[280px_minmax(0,1fr)]">
                {" "}
                <aside
                  className={`min-h-0 overflow-hidden border-b border-line md:border-b-0 md:border-r ${ticket && !newTicket ? "hidden md:block" : ""}`}
                >
                  <div className="h-full overflow-y-auto overscroll-contain">
                    {tickets.data?.length ? (
                      tickets.data.map((t: TicketRow) => (
                        <button
                          key={t.id}
                          onClick={() => {
                            setTicket(t.id);
                            setNewTicket(false);
                          }}
                          className={`w-full border-b border-line/70 p-4 text-left hover:bg-raised ${ticket === t.id ? "bg-raised" : ""}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="line-clamp-1 text-sm font-medium">
                              {t.subject}
                            </span>
                            {t.unreadCount > 0 && (
                              <span className="min-w-5 rounded-full bg-brand px-1.5 text-center text-[10px] leading-5 text-white">
                                {t.unreadCount}
                              </span>
                            )}
                          </div>
                          <div className="mt-2 flex justify-between text-[10px] text-fg-muted">
                            <span>{t.status}</span>
                            <span>{date(t.lastMessageAt)}</span>
                          </div>
                        </button>
                      ))
                    ) : (
                      <p className="p-5 text-sm text-fg-muted">
                        {tickets.isLoading
                          ? "Loading chats…"
                          : "No messages yet. Buying a panel or need help? Message our admins."}
                      </p>
                    )}
                  </div>
                </aside>
                <div
                  className={`flex min-h-0 flex-col ${!ticket && !newTicket ? "hidden md:flex" : ""}`}
                >
                  {newTicket ? (
                    <>
                      <div className="border-b border-line p-4">
                        <button
                          onClick={() => setNewTicket(false)}
                          className="mb-3 text-xs text-fg-muted md:hidden"
                        >
                          <ChevronLeft size={14} className="inline" /> Back
                        </button>
                        <h3 className="font-semibold">
                          Message our admins
                        </h3>
                      </div>
                      <div className="flex-1 space-y-3 p-4">
                        <input
                          className={baseInput}
                          required
                          maxLength={160}
                          value={subject}
                          onChange={e => setSubject(e.target.value)}
                          placeholder="Subject"
                        />
                      </div>
                      <MessageComposer
                        disabled={!subject.trim() || create.isPending}
                        placeholder="How can we help?"
                        onSend={({ body, attachments }) => {
                          if (!body.trim() && !attachments.length) {
                            setError("Please include a message or attachment.");
                            return;
                          }
                          return runComposer(() => create.mutateAsync({
                            subject: subject.trim(),
                            body,
                            attachments,
                          }));
                        }}
                      />
                    </>
                  ) : ticket ? (
                    <>
                      <div className="flex items-center gap-3 border-b border-line p-4">
                        <button
                          onClick={() => setTicket(null)}
                          className="text-fg-muted md:hidden"
                          aria-label="Back to chats"
                        >
                          <ChevronLeft size={19} />
                        </button>
                        <MessageCircle size={17} className="text-brand" />
                        <div>
                          <h3 className="text-sm font-semibold">
                            {tickets.data?.find(
                              (x: TicketRow) => x.id === ticket
                            )?.subject || "Admin team"}
                          </h3>
                          <p className="text-[10px] text-fg-muted">
                            Admin team · replies here
                          </p>
                        </div>
                      </div>
                      <div ref={chatScroll} className="chat-wallpaper min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-3 sm:p-4">
                        {thread.data?.map((m: Message) => (
                          <div
                            key={m.id}
                            className={`flex ${m.authorType === "customer" ? "justify-end" : "justify-start"}`}
                          >
                            <article
                              className={`max-w-[85%] rounded-2xl px-3 py-2 shadow-sm ${m.authorType === "customer" ? "rounded-br-sm bg-[#5b21b6] text-white" : "rounded-bl-sm border border-line bg-[#1b1138]"}`}
                            >
                              {m.authorType !== "customer" && <div className="mb-0.5 text-[11px] font-semibold text-brand-soft">{m.authorName}</div>}
                              {m.body && (
                                <p className="whitespace-pre-wrap break-words text-sm">
                                  {m.body}
                                </p>
                              )}
                              {viewAttachments(m.attachments || [])}
                              <div className="mt-1 text-right text-[10px] leading-none text-white/50">{date(m.createdAt)}</div>
                            </article>
                          </div>
                        ))}
                        {thread.isLoading && (
                          <p className="text-sm text-fg-muted">
                            Loading conversation…
                          </p>
                        )}
                      </div>
                      <MessageComposer
                        disabled={send.isPending}
                        onSend={({
                          body,
                          attachments,
                        }: {
                          body: string;
                          attachments: CustomerAttachment[];
                        }) =>
                          runComposer(() =>
                            send.mutateAsync({
                              ticketId: ticket,
                              body,
                              attachments,
                            })
                          )
                        }
                      />
                    </>
                  ) : (
                    <div className="hidden flex-1 flex-col items-center justify-center p-8 text-center md:flex">
                      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full border border-line text-brand">
                        <MessageCircle size={20} />
                      </div>
                      <p className="font-medium">Select a chat</p>
                      <p className="mt-1 text-xs text-fg-muted">
                        Your conversation with the admins will appear here.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </section>
            <section className="mt-6 rounded-xl border border-line bg-surface p-4">
              <h2 className="font-semibold">Account controls</h2>
              <p className="mt-1 text-xs text-fg-muted">
                Request an email confirmation code before permanently deleting
                your account.
              </p>
              {!deleting ? (
                <button
                  className="mt-3 inline-flex items-center gap-2 text-sm text-red-300 hover:text-red-200"
                  onClick={() => {
                    setDeleting(true);
                    void run(() => requestDelete.mutateAsync());
                  }}
                >
                  <Trash2 size={15} /> Delete account
                </button>
              ) : (
                <form
                  className="mt-3 flex flex-wrap gap-2"
                  onSubmit={e => {
                    e.preventDefault();
                    void run(() =>
                      deleteAccount.mutateAsync({ code: deleteCode })
                    );
                  }}
                >
                  <input
                    className={`${baseInput} max-w-xs`}
                    required
                    value={deleteCode}
                    onChange={e => setDeleteCode(e.target.value)}
                    placeholder="Email confirmation code"
                  />
                  <button className="rounded-lg bg-red-800 px-4 py-2 text-sm text-white">
                    Permanently delete
                  </button>
                  <button
                    type="button"
                    className={quiet}
                    onClick={() => setDeleting(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="text-xs text-fg-muted"
                    onClick={() => void run(() => requestDelete.mutateAsync())}
                  >
                    Send a new code
                  </button>
                </form>
              )}
            </section>
          </>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-line bg-surface p-3 text-sm text-fg-muted"
          >
            {notice}
          </p>
        )}
      </div>
    </main>
  );
}

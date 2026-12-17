import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, LogIn, MessageCircle, Send, Sparkles, X } from "lucide-react";
import type { StoreSettings } from "@shared/store";
import { trpc } from "@/lib/trpc";
import { waLink } from "@/lib/format";

type AssistantLanguage = "sinhala" | "english";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const languageQuestion =
  "Ayubowan! First choose your language: Sinhala or English. / ආයුබෝවන්! මුලින්ම භාෂාව තෝරන්න.";

const prompts: Record<AssistantLanguage, string[]> = {
  english: ["What panels support iOS?", "How do I order?", "Show me budget options"],
  sinhala: ["iOS support karana panels monawada?", "Order karanne kohomada?", "Budget options monawada?"],
};

function selectedLanguageMessage(language: AssistantLanguage): string {
  return language === "sinhala"
    ? "සිංහල තෝරාගත්තා. Panel price, device support, duration හෝ order කරන විදිහ ගැන අහන්න."
    : "English selected. Ask me about panel prices, device support, durations, or ordering.";
}

export function StoreAssistant({ settings }: { settings: StoreSettings }) {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<AssistantLanguage | null>(null);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: languageQuestion },
  ]);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const customerAuth = trpc.customer.auth.me.useQuery(undefined, {
    enabled: open,
    retry: false,
    staleTime: 30_000,
  });
  const customer = customerAuth.data?.account;
  // Same account system as the rest of the site (password or Google). One verification
  // state: emailVerifiedAt on the server account.
  const signedIn = Boolean(customer);
  const verified = Boolean(customer?.emailVerifiedAt);
  const profileDone = Boolean(customer?.profileComplete);
  const accountReady = signedIn && verified && profileDone;
  const assistantMutation = trpc.store.assistant.useMutation({
    onSuccess: result => {
      setMessages(current => [...current, { role: "assistant", content: result.answer }]);
    },
    onError: mutationError => {
      setError(mutationError.message || "Assistant unavailable right now.");
    },
  });

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, open, assistantMutation.isPending]);

  const wa = waLink(settings.whatsapp, `Hello ${settings.storeName}, I need help choosing a panel.`);

  const chooseLanguage = (nextLanguage: AssistantLanguage) => {
    setLanguage(nextLanguage);
    setMessages([{ role: "assistant", content: selectedLanguageMessage(nextLanguage) }]);
    setDraft("");
    setError("");
  };

  const submitQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = draft.trim();
    if (!question || !language || assistantMutation.isPending) return;

    const history = messages.slice(-4);
    setMessages(current => [...current, { role: "user", content: question }]);
    setDraft("");
    setError("");
    assistantMutation.mutate({ question, language, history });
  };

  const useQuickPrompt = (prompt: string) => {
    setDraft(prompt);
  };

  return (
    <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-3 z-50 flex flex-col items-end gap-3 sm:right-4">
      {open ? (
        <section
          role="dialog"
          aria-label={`${settings.storeName} AI assistant`}
          className="w-[calc(100vw-1.5rem)] max-w-[23rem] overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_18px_70px_rgba(0,0,0,0.58)]"
        >
          <div className="flex items-start justify-between gap-3 border-b border-line bg-raised px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white shadow-[0_0_24px_rgba(255,26,26,0.3)]">
                <Bot className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="kicker">MANUS AI · STORE GUIDE</p>
                <h2 className="truncate text-sm font-bold text-white">Ask NOIZY AI</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close NOIZY AI assistant"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line text-fg-muted transition hover:border-brand/60 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[min(27rem,calc(100dvh-11rem))] overscroll-contain space-y-3 overflow-y-auto px-3 py-3">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={message.role === "user" ? "flex justify-end" : "flex justify-start"}
              >
                <div
                  className={
                    message.role === "user"
                      ? "max-w-[88%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2.5 text-sm leading-5 text-white"
                      : "max-w-[92%] rounded-2xl rounded-bl-md border border-line bg-raised px-3.5 py-2.5 text-sm leading-5 text-fg"
                  }
                >
                  {message.content}
                </div>
              </div>
            ))}

            {!language ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => chooseLanguage("sinhala")}
                  className="min-h-10 rounded-xl border border-brand/50 bg-brand/10 px-3 text-sm font-semibold text-brand-soft transition hover:bg-brand/20"
                >
                  සිංහල
                </button>
                <button
                  type="button"
                  onClick={() => chooseLanguage("english")}
                  className="min-h-10 rounded-xl border border-line bg-raised px-3 text-sm font-semibold text-white transition hover:border-brand/60"
                >
                  English
                </button>
              </div>
            ) : null}

            {assistantMutation.isPending ? (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-md border border-line bg-raised px-3.5 py-2.5 text-sm text-fg-muted">
                  {language === "sinhala" ? "Live catalog eka check karanawa…" : "Checking the live catalog…"}
                </div>
              </div>
            ) : null}

            {error ? <p className="px-1 text-xs leading-5 text-red-300">{error}</p> : null}
            {language && !customerAuth.isLoading && !customerAuth.isError ? (
              accountReady ? (
                <p className="rounded-xl border border-green-900/70 bg-green-950/20 px-3 py-2 text-[11px] leading-4 text-green-300">
                  {language === "sinhala"
                    ? "ඔබේ ගිණුම සක්‍රියයි. මුළු පණිවිඩ ගණනට සීමාවක් නැහැ; ඉතා වේගවත් යැවීම් පමණක් තාවකාලිකව සීමා විය හැක."
                    : "Your account is active. No total message-count cap; very rapid requests may be temporarily throttled."}
                </p>
              ) : (
                <a
                  href="/account"
                  className="flex min-h-10 items-center justify-center gap-2 rounded-xl border border-brand/35 bg-brand/10 px-3 text-xs font-semibold text-brand-soft transition hover:bg-brand/20"
                >
                  <LogIn className="h-4 w-4" />
                  {language === "sinhala"
                    ? !signedIn
                      ? "AI වැඩිපුර භාවිතයට NOIZY ගිණුමට ඇතුළු වන්න"
                      : !verified
                        ? "AI වැඩිපුර භාවිතයට ඊමේල් තහවුරු කරන්න"
                        : "AI වැඩිපුර භාවිතයට ගිණුම් පැතිකඩ සම්පූර්ණ කරන්න"
                    : !signedIn
                      ? "Sign in to your NOIZY account for more AI use"
                      : !verified
                        ? "Verify your email for more AI use"
                        : "Complete your profile for more AI use"}
                </a>
              )
            ) : null}
            <div ref={endRef} />
          </div>

          {language ? (
            <div className="border-t border-line bg-black/30 px-3 py-3">
              <div className="mb-2 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {prompts[language].map(prompt => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => useQuickPrompt(prompt)}
                    className="shrink-0 rounded-full border border-line px-2.5 py-1.5 text-[11px] text-fg-muted transition hover:border-brand/60 hover:text-white"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form onSubmit={submitQuestion} className="flex items-center gap-2">
                <label className="sr-only" htmlFor="noizy-ai-question">
                  Ask NOIZY AI a question
                </label>
                <input
                  id="noizy-ai-question"
                  value={draft}
                  onChange={event => setDraft(event.target.value)}
                  placeholder={language === "sinhala" ? "Panel eka gena ahanna…" : "Ask about a panel or price…"}
                  maxLength={500}
                  className="min-w-0 flex-1 rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-white outline-none placeholder:text-fg-muted focus:border-brand/70"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || assistantMutation.isPending}
                  aria-label="Send question"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>

              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex min-h-10 items-center justify-center gap-2 rounded-xl border border-brand/35 bg-brand/10 px-3 text-xs font-semibold text-brand-soft transition hover:bg-brand/20"
              >
                <MessageCircle className="h-4 w-4" />
                {language === "sinhala" ? "Human help one nam WhatsApp" : "Need a human? Open WhatsApp"}
              </a>
            </div>
          ) : null}
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-label={open ? "Close NOIZY AI assistant" : "Open NOIZY AI assistant"}
        aria-expanded={open}
        className="group relative grid h-14 w-14 place-items-center rounded-full bg-brand text-white shadow-[0_8px_32px_rgba(255,26,26,0.42)] transition hover:scale-105 hover:bg-brand-soft"
      >
        {open ? <X className="h-6 w-6" /> : <Bot className="h-6 w-6" />}
        {!open ? (
          <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-ink bg-white text-brand">
            <Sparkles className="h-3 w-3" />
          </span>
        ) : null}
        <span className="pointer-events-none absolute bottom-full right-0 mb-2 hidden whitespace-nowrap rounded-md border border-line bg-raised px-2.5 py-1.5 text-[11px] text-white opacity-0 transition group-hover:opacity-100 sm:block">
          Ask NOIZY AI
        </span>
      </button>
    </div>
  );
}

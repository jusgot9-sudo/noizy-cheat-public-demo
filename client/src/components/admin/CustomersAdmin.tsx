import { useState } from "react";
import { Ban, Copy, KeyRound, Loader2, LogOut, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { AdminSectionHeader, EmptyState, StatusBadge, btnDanger, btnGhost, btnPrimary, cardClass, inputClass, selectClass } from "./ui";

type Issued = { email: string; temporaryPassword: string };

export function CustomersAdmin({ active = true }: { active?: boolean }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [issued, setIssued] = useState<Issued | null>(null);
  const utils = trpc.useUtils();
  const list = trpc.admin.customers.list.useQuery({ search: query }, { enabled: active });
  const audit = trpc.admin.customers.audit.useQuery(undefined, { enabled: active });

  const issue = trpc.admin.customers.issueRecoveryPassword.useMutation({
    onSuccess: data => {
      setIssued(data);
      void utils.admin.customers.audit.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const signOut = trpc.admin.customers.signOutEverywhere.useMutation({
    onSuccess: () => {
      toast.success("Customer signed out on every device");
      void utils.admin.customers.audit.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed — select and copy it manually");
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Customer recovery"
        description="Help a customer who is locked out. Only owner, developer and admin can see this page."
      />

      <section className={`${cardClass} p-5 sm:p-6`}>
        <p className="text-xs leading-relaxed text-fg-muted">
          Customer passwords are stored as one-way hashes, so nobody (not even the owner) can read an existing password. Instead, issue a
          <strong className="text-white"> temporary recovery password</strong>: it replaces the old one, signs the customer out everywhere,
          and is shown <strong className="text-white">once</strong> here. Send it to the customer privately and ask them to change it after signing in.
          Every issue is written to the audit log.
        </p>
        <form
          onSubmit={event => {
            event.preventDefault();
            setQuery(search.trim());
          }}
          className="mt-4 flex gap-2"
        >
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by email or name" className={inputClass} maxLength={120} />
          <button type="submit" className={btnPrimary} aria-label="Search customers"><Search className="h-4 w-4" /></button>
        </form>
      </section>

      {issued ? (
        <section className="mt-4 rounded-xl border border-brand/50 bg-brand/10 p-5" role="alert">
          <h2 className="font-display text-lg font-semibold text-white">Temporary password for {issued.email}</h2>
          <p className="mt-1 text-xs text-brand-soft">This is the only time it is shown. It cannot be viewed again.</p>
          <div className="mt-3 flex items-center gap-2">
            <code className="min-w-0 flex-1 select-all break-all rounded-md border border-line bg-black/50 px-3 py-3 font-mono text-base tracking-wider text-white">{issued.temporaryPassword}</code>
            <button type="button" onClick={() => copy(issued.temporaryPassword)} className={btnGhost} aria-label="Copy password"><Copy className="h-4 w-4" /></button>
          </div>
          <button type="button" onClick={() => setIssued(null)} className={`${btnGhost} mt-3`}>I have saved it — hide</button>
        </section>
      ) : null}

      <section className={`${cardClass} mt-4 divide-y divide-line`}>
        {list.isLoading ? (
          <div className="grid place-items-center p-8"><Loader2 className="h-5 w-5 animate-spin text-brand" /></div>
        ) : list.error ? (
          <p className="p-5 text-sm text-brand-soft">{list.error.message}</p>
        ) : list.data?.length ? (
          list.data.map(c => (
            <div key={c.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{c.name || "(no name)"}</p>
                <p className="truncate font-mono text-xs text-fg-muted">{c.email}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <StatusBadge tone={c.verified ? "ok" : "muted"}>{c.verified ? "Verified" : "Pending"}</StatusBadge>
                  <StatusBadge tone="muted">{c.hasPassword ? "Password" : "No password"}</StatusBadge>
                  {c.googleLinked ? <StatusBadge tone="muted">Google</StatusBadge> : null}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  disabled={issue.isPending}
                  onClick={() => {
                    if (window.confirm(`Issue a new temporary password for ${c.email}? Their old password stops working immediately.`)) issue.mutate({ customerId: c.id });
                  }}
                  className={btnPrimary}
                >
                  <KeyRound className="h-4 w-4" /> Recovery password
                </button>
                <button type="button" disabled={signOut.isPending} onClick={() => signOut.mutate({ customerId: c.id })} className={btnGhost}>
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            </div>
          ))
        ) : (
          <EmptyState title="No customers found" body="Try a different search." />
        )}
      </section>

      <EmailCheck active={active} />

      <BansPanel active={active} />

      <section className={`${cardClass} mt-4 p-5`}>
        <h2 className="font-display text-lg font-semibold text-white">Recent recovery activity</h2>
        <ul className="mt-3 space-y-2 text-xs text-fg-muted">
          {audit.data?.length ? audit.data.map(a => (
            <li key={a.id} className="flex flex-wrap justify-between gap-2 border-b border-line/60 pb-2">
              <span><strong className="text-white">{a.actorEmail}</strong> ({a.actorRole}) · {a.action}{a.target ? ` · ${a.target}` : ""}</span>
              <time dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleString()}</time>
            </li>
          )) : <li>No activity yet.</li>}
        </ul>
      </section>
    </div>
  );
}

function BansPanel({ active }: { active: boolean }) {
  const utils = trpc.useUtils();
  const bans = trpc.admin.bans.list.useQuery(undefined, { enabled: active });
  const [kind, setKind] = useState<"ip" | "email">("email");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState("0");

  const add = trpc.admin.bans.add.useMutation({
    onSuccess: res => {
      toast.success(`Blocked ${res.value}`);
      setValue("");
      setReason("");
      void utils.admin.bans.list.invalidate();
      void utils.admin.customers.audit.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const remove = trpc.admin.bans.remove.useMutation({
    onSuccess: () => {
      toast.success("Block removed");
      void utils.admin.bans.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  return (
    <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-white"><Ban className="h-5 w-5 text-brand" /> IP &amp; e-mail bans</h2>
      <p className="mt-1 text-xs leading-relaxed text-fg-muted">
        A blocked IP cannot open the site at all. A blocked e-mail cannot register, sign in (password or Google) and any existing session is cut off.
        Gmail dots and +tags are treated as the same address.
      </p>
      <form
        onSubmit={event => {
          event.preventDefault();
          if (!value.trim()) return;
          add.mutate({ kind, value: value.trim(), reason: reason.trim() || undefined, hours: Number(hours) > 0 ? Number(hours) : null });
        }}
        className="mt-4 grid gap-2 sm:grid-cols-[110px_1fr_1fr_130px_auto]"
      >
        <select value={kind} onChange={e => setKind(e.target.value as "ip" | "email")} className={selectClass} aria-label="Ban type">
          <option value="email">E-mail</option>
          <option value="ip">IP</option>
        </select>
        <input value={value} onChange={e => setValue(e.target.value)} placeholder={kind === "ip" ? "203.0.113.7" : "someone@gmail.com"} className={inputClass} maxLength={320} />
        <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason (optional)" className={inputClass} maxLength={240} />
        <select value={hours} onChange={e => setHours(e.target.value)} className={selectClass} aria-label="Duration">
          <option value="0">Permanent</option>
          <option value="24">24 hours</option>
          <option value="168">7 days</option>
          <option value="720">30 days</option>
        </select>
        <button type="submit" disabled={add.isPending} className={btnDanger}>{add.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />} Block</button>
      </form>
      <ul className="mt-4 divide-y divide-line/60 text-sm">
        {bans.isLoading ? <li className="py-3 text-fg-muted">Loading…</li> : bans.error ? <li className="py-3 text-brand-soft">{bans.error.message}</li> : bans.data?.length ? bans.data.map(b => (
          <li key={b.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate font-mono text-white"><StatusBadge tone="brand">{b.kind}</StatusBadge> <span className="ml-1">{b.value}</span></p>
              <p className="truncate text-xs text-fg-muted">{b.reason || "No reason"} · by {b.createdBy}{b.expiresAt ? ` · until ${new Date(b.expiresAt).toLocaleString()}` : " · permanent"}</p>
            </div>
            <button type="button" onClick={() => remove.mutate({ id: b.id })} disabled={remove.isPending} className={btnGhost} aria-label={`Remove block on ${b.value}`}><Trash2 className="h-4 w-4" /></button>
          </li>
        )) : <li className="py-3 text-fg-muted">No active blocks.</li>}
      </ul>
    </section>
  );
}

function EmailCheck({ active }: { active: boolean }) {
  const status = trpc.admin.customers.emailStatus.useQuery(undefined, { enabled: active });
  const test = trpc.admin.customers.sendTestEmail.useMutation({
    onSuccess: () => toast.success("Test email sent to your admin address — check the inbox and spam."),
    onError: error => toast.error(error.message),
  });
  const problems = status.data?.problems ?? [];
  const ready = status.data ? problems.length === 0 : false;
  return (
    <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
      <h2 className="font-display text-lg font-semibold text-white">E-mail delivery check</h2>
      <p className="mt-1 text-xs leading-relaxed text-fg-muted">
        Verification and password-reset e-mails are sent through Resend. If customers say no e-mail arrives, check here first.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <StatusBadge tone={status.data?.apiKeySet ? "ok" : "brand"}>RESEND_API_KEY {status.data?.apiKeySet ? "set" : "missing"}</StatusBadge>
        <StatusBadge tone={status.data?.fromSet ? "ok" : "brand"}>CUSTOMER_EMAIL_FROM {status.data?.fromSet ? `set (${status.data.fromDomain})` : "missing"}</StatusBadge>
        {status.data ? <StatusBadge tone={ready ? "ok" : "brand"}>{ready ? "Setup looks complete" : `${problems.length} problem${problems.length === 1 ? "" : "s"} found`}</StatusBadge> : null}
      </div>
      {problems.length ? (
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-brand-soft">
          {problems.map(problem => <li key={problem}>{problem}</li>)}
        </ul>
      ) : null}
      <p className="mt-3 text-[11px] leading-relaxed text-fg-muted">
        The test below sends a real e-mail and, if it fails, shows the exact reason in plain language (for example “sender domain not verified”).
      </p>
      <button type="button" disabled={test.isPending} onClick={() => test.mutate()} className={`${btnGhost} mt-3`}>
        {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Send a test email to me
      </button>
    </section>
  );
}

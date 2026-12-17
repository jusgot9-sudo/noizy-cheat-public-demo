import { useEffect, useState } from "react";
import { Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { DEFAULT_WALLET_PAYMENTS, WALLET_METHOD_LABEL, formatLkr, normalizeWalletPayments, type WalletMethod, type WalletPaymentSettings } from "@shared/wallet";
import { AdminSectionHeader, ControlRow, EmptyState, Switch, btnDanger, btnGhost, btnPrimary, cardClass, inputClass } from "./ui";

type Status = "pending" | "approved" | "rejected" | "all";
const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-fg-muted">
      {label}
      <div className="mt-1 text-sm">{children}</div>
    </label>
  );
}

function PaymentSettingsCard({ initial }: { initial: WalletPaymentSettings }) {
  const save = trpc.admin.settings.patch.useMutation();
  const utils = trpc.useUtils();
  const [value, setValue] = useState<WalletPaymentSettings>(initial);
  const initialKey = JSON.stringify(initial);
  // Reset only when the saved copy really changed, not on every render.
  useEffect(() => setValue(initial), [initialKey]);
  const set = <K extends keyof WalletPaymentSettings>(key: K, part: Partial<WalletPaymentSettings[K]>) =>
    setValue(current => ({ ...current, [key]: { ...(current[key] as object), ...part } }) as WalletPaymentSettings);

  async function persist() {
    try {
      await save.mutateAsync({ walletPayments: value });
      toast.success("Payment details saved");
      await utils.admin.settings.get.invalidate();
    } catch (error) {
      toast.error(errorText(error, "Could not save payment details"));
    }
  }
  const text = (current: string, onChange: (next: string) => void, placeholder = "") => (
    <input className={inputClass} value={current} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
  );

  return (
    <section className={`${cardClass} space-y-5 p-5`}>
      <div>
        <p className="font-display text-lg font-semibold text-white">Payment methods</p>
        <p className="mt-1 text-xs text-fg-muted">Customers see these details only after they sign in and the wallet is switched on. A method appears once it is on and its main field is filled in.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Minimum top-up (LKR)">
          <input className={inputClass} inputMode="numeric" value={value.minTopupLkr} onChange={e => setValue({ ...value, minTopupLkr: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
        </Field>
        <Field label="Maximum top-up (LKR)">
          <input className={inputClass} inputMode="numeric" value={value.maxTopupLkr} onChange={e => setValue({ ...value, maxTopupLkr: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
        </Field>
      </div>

      <div className="space-y-3 rounded-lg border border-line p-4">
        <div className="flex items-center justify-between"><p className="font-medium text-white">{WALLET_METHOD_LABEL.bank_transfer}</p><Switch label="Bank transfer" checked={value.bank.enabled} onChange={enabled => set("bank", { enabled })} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Bank name">{text(value.bank.bankName, bankName => set("bank", { bankName }))}</Field>
          <Field label="Branch">{text(value.bank.branch, branch => set("bank", { branch }))}</Field>
          <Field label="Account name">{text(value.bank.accountName, accountName => set("bank", { accountName }))}</Field>
          <Field label="Account number">{text(value.bank.accountNumber, accountNumber => set("bank", { accountNumber }))}</Field>
        </div>
        <Field label="Note for customers (optional)">{text(value.bank.note, note => set("bank", { note }), "e.g. Use your email as the transfer remark")}</Field>
      </div>

      <div className="space-y-3 rounded-lg border border-line p-4">
        <div className="flex items-center justify-between"><p className="font-medium text-white">{WALLET_METHOD_LABEL.google_pay}</p><Switch label="Google Pay" checked={value.googlePay.enabled} onChange={enabled => set("googlePay", { enabled })} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Pay to (phone number or ID)">{text(value.googlePay.payTo, payTo => set("googlePay", { payTo }))}</Field>
          <Field label="Name shown in Google Pay">{text(value.googlePay.accountName, accountName => set("googlePay", { accountName }))}</Field>
        </div>
        <Field label="Note for customers (optional)">{text(value.googlePay.note, note => set("googlePay", { note }))}</Field>
      </div>

      <div className="space-y-3 rounded-lg border border-line p-4">
        <div className="flex items-center justify-between"><p className="font-medium text-white">{WALLET_METHOD_LABEL.paypal}</p><Switch label="PayPal" checked={value.paypal.enabled} onChange={enabled => set("paypal", { enabled })} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="PayPal email">{text(value.paypal.email, email => set("paypal", { email }))}</Field>
          <Field label="PayPal.me link (optional)">{text(value.paypal.link, link => set("paypal", { link }), "https://paypal.me/yourname")}</Field>
        </div>
        <Field label="Note for customers (optional)">{text(value.paypal.note, note => set("paypal", { note }), "e.g. Send as Friends & Family")}</Field>
      </div>

      <button className={btnPrimary} onClick={persist} disabled={save.isPending}>
        {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save payment details
      </button>
    </section>
  );
}

function TopupQueue() {
  const [status, setStatus] = useState<Status>("pending");
  const query = trpc.admin.wallet.topups.useQuery({ status }, { refetchInterval: status === "pending" ? 30_000 : false });
  const approve = trpc.admin.wallet.approve.useMutation();
  const reject = trpc.admin.wallet.reject.useMutation();
  const utils = trpc.useUtils();
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState<number | null>(null);

  const refresh = () => Promise.all([utils.admin.wallet.topups.invalidate(), utils.admin.wallet.overview.invalidate(), utils.admin.wallet.transactions.invalidate()]);

  async function openReceipt(id: number) {
    try {
      const { url } = await utils.admin.wallet.receiptUrl.fetch({ id });
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(errorText(error, "Could not open the receipt"));
    }
  }

  return (
    <section className={`${cardClass} space-y-4 p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-lg font-semibold text-white">Top-up requests</p>
        <div className="flex gap-1" role="tablist" aria-label="Top-up status">
          {(["pending", "approved", "rejected", "all"] as Status[]).map(item => (
            <button key={item} role="tab" aria-selected={status === item} onClick={() => setStatus(item)} className={`rounded-md border px-3 py-1.5 text-xs capitalize ${status === item ? "border-brand bg-brand/10 text-white" : "border-line text-fg-muted"}`}>{item}</button>
          ))}
        </div>
      </div>
      {query.isLoading ? <p className="flex items-center gap-2 text-sm text-fg-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p> : null}
      {query.isError ? <p className="text-sm text-brand-soft">{query.error.message}</p> : null}
      {query.data && query.data.length === 0 ? <EmptyState title="Nothing here" body={status === "pending" ? "No top-ups are waiting for review." : "No top-ups with this status."} /> : null}
      <ul className="space-y-3">
        {(query.data || []).map(t => (
          <li key={t.id} className="rounded-lg border border-line bg-raised/40 p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-display text-lg font-semibold text-white">{formatLkr(t.amountCents)}</p>
                <p className="text-fg-muted">{t.customerName ? `${t.customerName} · ` : ""}{t.customerEmail}</p>
              </div>
              <span className="rounded-full border border-line px-2 py-0.5 text-xs capitalize text-fg-muted">{t.status}</span>
            </div>
            <p className="mt-2 text-fg-muted">{WALLET_METHOD_LABEL[t.method as WalletMethod]} · reference <span className="text-white">{t.reference}</span></p>
            {t.note ? <p className="mt-1 text-fg-muted">Note: {t.note}</p> : null}
            <p className="mt-1 text-xs text-fg-muted">{new Date(t.createdAt).toLocaleString()}{t.reviewedBy ? ` · reviewed by ${t.reviewedBy}` : ""}{t.reviewNote ? ` · ${t.reviewNote}` : ""}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {t.hasReceipt ? <button className={btnGhost} onClick={() => openReceipt(t.id)}>View receipt</button> : <span className="self-center text-xs text-fg-muted">No receipt attached</span>}
              {t.status === "pending" ? (
                <>
                  {confirming === t.id ? (
                    <button
                      className={btnPrimary}
                      disabled={approve.isPending}
                      onClick={async () => {
                        try { await approve.mutateAsync({ id: t.id }); toast.success("Top-up approved and credited"); setConfirming(null); await refresh(); }
                        catch (error) { toast.error(errorText(error, "Could not approve")); await refresh(); }
                      }}
                    >
                      Confirm: credit {formatLkr(t.amountCents)}
                    </button>
                  ) : (
                    <button className={btnPrimary} onClick={() => setConfirming(t.id)}>Approve</button>
                  )}
                  <button className={btnDanger} onClick={() => { setRejecting(rejecting === t.id ? null : t.id); setConfirming(null); }}>Reject</button>
                </>
              ) : null}
            </div>
            {rejecting === t.id ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <input className={`${inputClass} flex-1`} placeholder="Reason shown to the customer" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} />
                <button
                  className={btnDanger}
                  disabled={reject.isPending}
                  onClick={async () => {
                    try { await reject.mutateAsync({ id: t.id, reason }); toast.success("Top-up rejected"); setRejecting(null); setReason(""); await refresh(); }
                    catch (error) { toast.error(errorText(error, "Could not reject")); }
                  }}
                >
                  Send rejection
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function AdjustCard() {
  const utils = trpc.useUtils();
  const adjust = trpc.admin.wallet.adjust.useMutation();
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const found = trpc.admin.wallet.findCustomer.useQuery({ search: term }, { enabled: term.length >= 2 });
  const [customer, setCustomer] = useState<{ id: number; email: string } | null>(null);
  const [kind, setKind] = useState<"credit" | "debit">("credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");

  async function submit() {
    if (!customer) return;
    try {
      const result = await adjust.mutateAsync({ customerId: customer.id, kind, amountLkr: Number(amount), reason });
      toast.success(`Done. New balance ${formatLkr(result.balanceCents)}`);
      setAmount(""); setReason("");
      await Promise.all([utils.admin.wallet.transactions.invalidate(), utils.admin.wallet.overview.invalidate()]);
    } catch (error) {
      toast.error(errorText(error, "Could not change the balance"));
    }
  }

  return (
    <section className={`${cardClass} space-y-3 p-5`}>
      <div>
        <p className="font-display text-lg font-semibold text-white">Manual credit / debit</p>
        <p className="mt-1 text-xs text-fg-muted">Owner and developer only. Use for refunds, corrections, or taking payment for an order. Every change is written to the history and the audit log.</p>
      </div>
      <div className="flex gap-2">
        <input className={inputClass} placeholder="Find customer by email or name" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === "Enter") setTerm(search.trim()); }} />
        <button className={btnGhost} onClick={() => setTerm(search.trim())}>Find</button>
      </div>
      {found.data?.length ? (
        <ul className="space-y-1">
          {found.data.map(c => (
            <li key={c.id}>
              <button className={`w-full rounded-md border px-3 py-2 text-left text-sm ${customer?.id === c.id ? "border-brand bg-brand/10 text-white" : "border-line text-fg-muted"}`} onClick={() => setCustomer({ id: c.id, email: c.email })}>
                {c.name ? `${c.name} · ` : ""}{c.email}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {customer ? (
        <div className="space-y-3 rounded-lg border border-line p-3">
          <p className="text-sm text-white">Selected: {customer.email}</p>
          <div className="flex gap-2">
            {(["credit", "debit"] as const).map(item => (
              <button key={item} onClick={() => setKind(item)} className={`rounded-md border px-3 py-1.5 text-xs capitalize ${kind === item ? "border-brand bg-brand/10 text-white" : "border-line text-fg-muted"}`}>{item}</button>
            ))}
          </div>
          <input className={inputClass} inputMode="numeric" placeholder="Amount (LKR)" value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} />
          <input className={inputClass} placeholder="Reason (shown in the customer's history)" value={reason} onChange={e => setReason(e.target.value)} maxLength={120} />
          <button className={btnPrimary} disabled={adjust.isPending || !amount || reason.trim().length < 3} onClick={submit}>
            {adjust.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Apply {kind}
          </button>
        </div>
      ) : null}
    </section>
  );
}

function TransactionsCard() {
  const query = trpc.admin.wallet.transactions.useQuery();
  if (!query.data?.length) return null;
  return (
    <section className={`${cardClass} space-y-3 p-5`}>
      <p className="font-display text-lg font-semibold text-white">Recent wallet activity</p>
      <ul className="divide-y divide-line/60 text-sm">
        {query.data.map(t => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="truncate text-white">{t.customerEmail}</p>
              <p className="text-xs text-fg-muted">{t.reference} · {new Date(t.createdAt).toLocaleString()}{t.actor ? ` · ${t.actor}` : ""}</p>
            </div>
            <p className={t.kind === "credit" ? "text-emerald-300" : "text-brand-soft"}>{t.kind === "credit" ? "+" : "−"}{formatLkr(t.amountCents)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WalletAdmin({ active = true }: { active?: boolean }) {
  const settings = trpc.admin.settings.get.useQuery(undefined, { enabled: active });
  const overview = trpc.admin.wallet.overview.useQuery(undefined, { enabled: active && Boolean(settings.data?.walletEnabled) });
  const save = trpc.admin.settings.patch.useMutation();
  const utils = trpc.useUtils();

  if (settings.isError) return <EmptyState title="Could not load wallet settings" body="Reload and try again." />;
  if (settings.isLoading || !settings.data) return <p className="flex items-center gap-2 text-sm text-fg-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>;

  const enabled = settings.data.walletEnabled;
  const payments = normalizeWalletPayments(settings.data.walletPayments ?? DEFAULT_WALLET_PAYMENTS);

  async function setEnabled(walletEnabled: boolean) {
    try {
      await save.mutateAsync({ walletEnabled });
      toast.success(walletEnabled ? "Wallet switched on" : "Wallet switched off");
      await Promise.all([utils.admin.settings.get.invalidate(), utils.store.get.invalidate()]);
    } catch (error) {
      toast.error(errorText(error, "Could not change wallet status"));
    }
  }

  return (
    <div className="space-y-6">
      <AdminSectionHeader title="Wallet" description="Customers add money by bank transfer, Google Pay or PayPal. You check each payment, then approve it to credit their wallet." />
      <section className={`${cardClass} space-y-4 p-5`}>
        <div className="flex items-center gap-3">
          <Wallet className="h-5 w-5 text-brand-soft" aria-hidden="true" />
          <p className="font-display text-lg font-semibold text-white">{enabled ? "Switched on" : "Switched off"}</p>
        </div>
        <ControlRow icon={Wallet} title="Wallet switch" description="When on, signed-in customers see their wallet and the payment details below on their account page." checked={enabled} onChange={setEnabled} disabled={save.isPending} onLabel="On" offLabel="Off" />
        {enabled && overview.data ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-line p-3"><p className="text-xs text-fg-muted">Held in all wallets</p><p className="font-display text-xl text-white">{formatLkr(overview.data.totalBalanceCents)}</p></div>
            <div className="rounded-lg border border-line p-3"><p className="text-xs text-fg-muted">Waiting for review</p><p className="font-display text-xl text-white">{overview.data.pendingCount}</p></div>
          </div>
        ) : null}
      </section>
      <PaymentSettingsCard initial={payments} />
      {enabled ? <TopupQueue /> : null}
      {enabled ? <AdjustCard /> : null}
      {enabled ? <TransactionsCard /> : null}
    </div>
  );
}

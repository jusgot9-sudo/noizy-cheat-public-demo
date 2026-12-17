import { useState } from "react";
import { Check, Copy, Loader2, Wallet, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { WALLET_METHOD_LABEL, formatLkr, type WalletMethod } from "@shared/wallet";

const api = trpc as any;
const input =
  "w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-fg placeholder:text-fg-muted focus:border-brand focus:outline-none";
const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;

const STATUS_STYLE: Record<string, string> = {
  pending: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  approved: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  rejected: "border-brand/40 bg-brand/10 text-brand-soft",
  cancelled: "border-line bg-raised text-fg-muted",
};

function readFile(file: File): Promise<{ fileName: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ fileName: file.name, data: String(reader.result) });
    reader.onerror = () => reject(new Error("Could not read that file"));
    reader.readAsDataURL(file);
  });
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line/60 py-2 last:border-0">
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-widest text-fg-muted">{label}</p>
        <p className="break-all font-medium text-fg">{value}</p>
      </div>
      <button
        type="button"
        aria-label={`Copy ${label}`}
        className="flex-none rounded-md border border-line p-2 text-fg-muted hover:text-white"
        onClick={() => {
          navigator.clipboard?.writeText(value).then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          }).catch(() => undefined);
        }}
      >
        {done ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  );
}

function PaymentDetails({ method, details }: { method: WalletMethod; details: any }) {
  if (!details) return null;
  return (
    <div className="rounded-lg border border-line bg-ink/60 p-3 text-sm">
      {method === "bank_transfer" ? (
        <>
          <CopyRow label="Bank" value={details.bankName} />
          <CopyRow label="Account name" value={details.accountName} />
          <CopyRow label="Account number" value={details.accountNumber} />
          <CopyRow label="Branch" value={details.branch} />
        </>
      ) : null}
      {method === "google_pay" ? (
        <>
          <CopyRow label="Pay to (number / ID)" value={details.payTo} />
          <CopyRow label="Name" value={details.accountName} />
        </>
      ) : null}
      {method === "paypal" ? (
        <>
          <CopyRow label="PayPal email" value={details.email} />
          {details.link ? (
            <a className="mt-2 block text-brand underline" href={details.link} target="_blank" rel="noopener noreferrer">
              Open PayPal link
            </a>
          ) : null}
        </>
      ) : null}
      {details.note ? <p className="mt-2 text-xs text-fg-muted">{details.note}</p> : null}
    </div>
  );
}

export default function WalletPanel() {
  const utils = api.useUtils();
  const overview = api.customer.wallet.overview.useQuery(undefined, { refetchOnWindowFocus: true });
  const request = api.customer.wallet.requestTopup.useMutation();
  const cancel = api.customer.wallet.cancelTopup.useMutation();
  const [method, setMethod] = useState<WalletMethod | "">("");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const data = overview.data;
  if (overview.isLoading) return null;
  if (overview.isError || !data?.enabled) return null;

  const methods: WalletMethod[] = data.methods;
  const chosen: WalletMethod | "" = method && methods.includes(method) ? method : methods[0] || "";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    if (!chosen) return;
    const lkr = Number(amount);
    if (!Number.isInteger(lkr) || lkr <= 0) return setMessage({ kind: "error", text: "Enter the amount as a whole number of rupees." });
    if (receipt && receipt.size > MAX_RECEIPT_BYTES) return setMessage({ kind: "error", text: "The receipt image must be 8 MB or smaller." });
    try {
      await request.mutateAsync({
        method: chosen,
        amountLkr: lkr,
        reference,
        note,
        receipt: receipt ? await readFile(receipt) : undefined,
      });
      setAmount("");
      setReference("");
      setNote("");
      setReceipt(null);
      setMessage({ kind: "ok", text: "Top-up sent for review. Your balance updates as soon as it is approved." });
      await utils.customer.wallet.overview.invalidate();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Could not send the top-up" });
    }
  }

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Wallet size={18} className="text-brand" />
          <h2 className="font-display text-lg font-semibold">Wallet</h2>
        </div>
        <p className="font-display text-2xl font-bold" aria-label="Wallet balance">{formatLkr(data.balanceCents)}</p>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        {methods.length === 0 ? (
          <p className="text-sm text-fg-muted">Top-ups are not open yet. Please check back soon.</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <p className="text-sm font-medium">Add money</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Payment method">
              {methods.map(item => (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={chosen === item}
                  onClick={() => setMethod(item)}
                  className={`rounded-lg border px-3 py-2 text-sm transition ${chosen === item ? "border-brand bg-brand/10 text-white" : "border-line text-fg-muted hover:text-white"}`}
                >
                  {WALLET_METHOD_LABEL[item]}
                </button>
              ))}
            </div>
            {chosen ? <PaymentDetails method={chosen} details={data.details[chosen]} /> : null}
            <p className="text-xs text-fg-muted">
              1. Send the money using the details above. 2. Fill in the form with the amount and your payment reference. 3. We check it and add it to your wallet.
            </p>
            <label className="block text-sm">
              Amount sent (LKR, {data.bounds.min.toLocaleString()} – {data.bounds.max.toLocaleString()})
              <input className={`${input} mt-1`} inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} placeholder="e.g. 2500" required />
            </label>
            <label className="block text-sm">
              {chosen === "bank_transfer" ? "Bank reference / slip number" : "Transaction ID"}
              <input className={`${input} mt-1`} value={reference} onChange={e => setReference(e.target.value)} maxLength={120} minLength={4} required />
            </label>
            <label className="block text-sm">
              Receipt screenshot {chosen === "bank_transfer" ? "(required)" : "(recommended)"}
              <input
                className={`${input} mt-1 file:mr-3 file:rounded file:border-0 file:bg-raised file:px-3 file:py-1 file:text-fg`}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                required={chosen === "bank_transfer"}
                onChange={e => setReceipt(e.target.files?.[0] || null)}
              />
            </label>
            <label className="block text-sm">
              Note (optional)
              <input className={`${input} mt-1`} value={note} onChange={e => setNote(e.target.value)} maxLength={300} />
            </label>
            {message ? (
              <p role="status" className={`text-sm ${message.kind === "ok" ? "text-emerald-300" : "text-brand-soft"}`}>{message.text}</p>
            ) : null}
            <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white disabled:opacity-50" disabled={request.isPending}>
              {request.isPending ? <Loader2 size={14} className="animate-spin" /> : null} Send top-up for review
            </button>
          </form>
        )}

        {data.topups.length > 0 ? (
          <div>
            <p className="mb-2 text-sm font-medium">Your top-ups</p>
            <ul className="space-y-2">
              {data.topups.map((t: any) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-ink/60 p-3 text-sm">
                  <div>
                    <p className="font-medium">{formatLkr(t.amountCents)} · {WALLET_METHOD_LABEL[t.method as WalletMethod]}</p>
                    <p className="text-xs text-fg-muted">{new Date(t.createdAt).toLocaleString()} · ref {t.reference}</p>
                    {t.status === "rejected" && t.reviewNote ? <p className="mt-1 text-xs text-brand-soft">Reason: {t.reviewNote}</p> : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full border px-2 py-0.5 text-xs capitalize ${STATUS_STYLE[t.status] || ""}`}>{t.status}</span>
                    {t.status === "pending" ? (
                      <button
                        type="button"
                        aria-label="Cancel this top-up"
                        className="rounded-md border border-line p-1.5 text-fg-muted hover:text-white disabled:opacity-50"
                        disabled={cancel.isPending}
                        onClick={async () => {
                          try { await cancel.mutateAsync({ id: t.id }); await utils.customer.wallet.overview.invalidate(); } catch { /* shown on refresh */ }
                        }}
                      >
                        <X size={14} />
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {data.transactions.length > 0 ? (
          <div>
            <p className="mb-2 text-sm font-medium">Wallet history</p>
            <ul className="divide-y divide-line/60 rounded-lg border border-line text-sm">
              {data.transactions.map((t: any) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate">{t.reference || (t.kind === "credit" ? "Credit" : "Debit")}</p>
                    <p className="text-xs text-fg-muted">{new Date(t.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="text-right">
                    <p className={t.kind === "credit" ? "text-emerald-300" : "text-brand-soft"}>{t.kind === "credit" ? "+" : "−"}{formatLkr(t.amountCents)}</p>
                    <p className="text-xs text-fg-muted">Balance {formatLkr(t.balanceAfterCents)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

import { useState } from "react";
import { Loader2, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { AdminAccount, AdminRole } from "@shared/store";
import {
  AdminSectionHeader,
  EmptyState,
  Field,
  StatusBadge,
  btnGhost,
  btnPrimary,
  cardClass,
  inputClass,
  selectClass,
} from "./ui";

const ROLES: { value: AdminRole; label: string; hint: string }[] = [
  { value: "owner", label: "Owner", hint: "Full access including accounts" },
  { value: "developer", label: "Developer", hint: "Full access, same as owner (granted by owner only)" },
  { value: "admin", label: "Admin", hint: "Manage panels, content and orders" },
  { value: "staff", label: "Staff", hint: "View orders, update status and read support messages" },
];

export function AccessAdmin({ active = true }: { active?: boolean }) {
  const list = trpc.admin.accounts.list.useQuery(undefined, { enabled: active });
  const utils = trpc.useUtils();
  const add = trpc.admin.accounts.add.useMutation();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("staff");

  async function addAccount(event: React.FormEvent) {
    event.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast.error("Enter a valid email address.");
      return;
    }
    try {
      await add.mutateAsync({ email: value, role });
      toast.success(`${value} can now sign in`);
      setEmail("");
      setRole("staff");
      utils.admin.accounts.list.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add the account");
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Account / Access"
        description="Approve the Manus accounts that can open this admin panel. Access changes apply on their next request."
      />

      <section className={`${cardClass} p-5 sm:p-6`}>
        <h2 className="font-display text-lg font-semibold text-white">Approve an account</h2>
        <p className="mt-1 text-xs text-fg-muted">
          The person must sign in with Manus using this exact email address.
        </p>
        <form onSubmit={addAccount} className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
          <Field label="Email address">
            <input
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="name@gmail.com"
              className={inputClass}
              autoComplete="off"
            />
          </Field>
          <Field label="Role">
            <select value={role} onChange={event => setRole(event.target.value as AdminRole)} className={selectClass}>
              {ROLES.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <button type="submit" disabled={add.isPending} className={btnPrimary}>
            {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Add account
          </button>
        </form>
      </section>

      <section className={`${cardClass} mt-4 overflow-hidden`}>
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-sm font-semibold text-white">Approved accounts</h2>
        </div>
        {list.isLoading ? (
          <p className="px-5 py-6 text-sm text-fg-muted">Loading accounts…</p>
        ) : list.isError ? (
          <div className="p-5" role="alert">
            <p className="text-sm text-brand-soft">Account access could not be loaded.</p>
            <button type="button" onClick={() => void list.refetch()} className={`${btnGhost} mt-3`}>Retry</button>
          </div>
        ) : list.data?.length ? (
          <ul className="divide-y divide-line">
            {list.data.map(account => (
              <AccountRow key={account.email} account={account} />
            ))}
          </ul>
        ) : (
          <div className="p-5">
            <EmptyState title="No approved accounts yet" body="Add the owner email first." />
          </div>
        )}
      </section>

      <section className={`${cardClass} mt-4 p-5`}>
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
          <ShieldCheck className="h-4 w-4 text-brand" /> Role permissions
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
          {ROLES.map(option => (
            <li key={option.value} className="rounded-md border border-line bg-black/30 p-3">
              <StatusBadge tone={option.value === "owner" ? "brand" : "muted"}>{option.label}</StatusBadge>
              <p className="mt-2 text-[11px] leading-relaxed text-fg-muted">{option.hint}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function AccountRow({ account }: { account: AdminAccount }) {
  const utils = trpc.useUtils();
  const update = trpc.admin.accounts.update.useMutation();
  const remove = trpc.admin.accounts.remove.useMutation();
  const [role, setRole] = useState<AdminRole>(account.role);
  const [active, setActive] = useState(account.active);
  const [busy, setBusy] = useState(false);

  const changed = role !== account.role || active !== account.active;

  async function save() {
    setBusy(true);
    try {
      await update.mutateAsync({ email: account.email, role, active });
      toast.success("Access updated");
      utils.admin.accounts.list.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update access");
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount() {
    if (!window.confirm(`Remove admin access for ${account.email}?`)) return;
    setBusy(true);
    try {
      await remove.mutateAsync({ email: account.email });
      toast.success("Access removed");
      utils.admin.accounts.list.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove access");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="grid gap-3 px-4 py-4 sm:grid-cols-[1fr_auto] sm:items-center sm:px-5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium text-white">{account.email}</p>
          {account.protected ? <StatusBadge tone="brand">Primary owner</StatusBadge> : null}
          {!account.active ? <StatusBadge tone="muted">Disabled</StatusBadge> : null}
        </div>
        <p className="mt-0.5 text-[11px] text-fg-muted">
          {account.name || "Approved account"} · {account.protected ? "cannot be removed or demoted" : "Manus sign-in"}
        </p>
      </div>

      {account.protected ? (
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-fg-muted">Protected</span>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={role}
            onChange={event => setRole(event.target.value as AdminRole)}
            className={`${selectClass} h-9 w-28 text-xs`}
            aria-label={`Role for ${account.email}`}
          >
            {ROLES.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          <label className="flex h-9 items-center gap-1.5 text-xs text-white">
            <input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)} className="h-4 w-4 accent-brand" />
            Active
          </label>
          <button type="button" onClick={save} disabled={!changed || busy} className={btnGhost}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Save
          </button>
          <button
            type="button"
            onClick={removeAccount}
            disabled={busy}
            className="grid h-9 w-9 place-items-center rounded-md border border-brand/30 text-brand-soft transition hover:bg-brand/10"
            aria-label={`Remove ${account.email}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </li>
  );
}

import { useMemo, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { lkr, timeAgo } from "@/lib/format";
import type { AdminRole, OrderStatus } from "@shared/store";
import {
  AdminSectionHeader,
  EmptyState,
  StatusBadge,
  btnGhost,
  cardClass,
  selectClass,
} from "./ui";

const STATUSES: { value: OrderStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "done", label: "Done" },
];

export function OrdersAdmin({ role, active = true }: { role: AdminRole; active?: boolean }) {
  const [filter, setFilter] = useState<OrderStatus | "all">("all");
  const list = trpc.admin.orders.list.useQuery(undefined, { enabled: active, refetchInterval: active ? 30_000 : false });
  const utils = trpc.useUtils();
  const setStatus = trpc.admin.orders.setStatus.useMutation();
  const remove = trpc.admin.orders.remove.useMutation();

  const orders = list.data ?? [];
  const visible = useMemo(
    () => (filter === "all" ? orders : orders.filter(order => order.status === filter)),
    [orders, filter]
  );

  const counts = useMemo(
    () => ({
      all: orders.length,
      new: orders.filter(o => o.status === "new").length,
      contacted: orders.filter(o => o.status === "contacted").length,
      done: orders.filter(o => o.status === "done").length,
    }),
    [orders]
  );

  async function changeStatus(id: string, status: OrderStatus) {
    try {
      await setStatus.mutateAsync({ id, status });
      toast.success(`Order marked ${status}`);
      utils.admin.orders.list.invalidate();
      utils.admin.overview.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the order");
    }
  }

  async function deleteOrder(id: string) {
    if (!window.confirm("Delete this order record?")) return;
    try {
      await remove.mutateAsync({ id });
      toast.success("Order deleted");
      utils.admin.orders.list.invalidate();
      utils.admin.overview.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the order");
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Orders"
        description="Every tap on a WhatsApp buy button is logged here. Payment still happens in WhatsApp — mark orders as you handle them."
        action={
          <button type="button" onClick={() => list.refetch()} className={btnGhost}>
            <RefreshCw className={`h-4 w-4 ${list.isFetching ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {STATUSES.map(status => (
          <button
            key={status.value}
            type="button"
            onClick={() => setFilter(status.value)}
            className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] transition ${
              filter === status.value
                ? "border-brand bg-brand text-white"
                : "border-line bg-surface text-fg-muted hover:text-white"
            }`}
          >
            {status.label}
            <span className={`rounded-full px-1.5 text-[9px] ${filter === status.value ? "bg-black/25" : "bg-raised"}`}>
              {counts[status.value]}
            </span>
          </button>
        ))}
      </div>

      {list.isLoading ? (
        <p className="text-sm text-fg-muted">Loading orders…</p>
      ) : list.isError ? (
        <div role="alert" className={`${cardClass} p-5`}>
          <p className="text-sm text-brand-soft">Orders could not be loaded.</p>
          <button type="button" onClick={() => void list.refetch()} className={`${btnGhost} mt-3`}>Retry</button>
        </div>
      ) : visible.length ? (
        <div className={`${cardClass} overflow-hidden`}>
          <div className="hidden grid-cols-[1.4fr_0.8fr_0.6fr_0.7fr_auto] gap-3 border-b border-line px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.12em] text-fg-muted sm:grid">
            <span>Panel</span>
            <span>Option</span>
            <span>Price</span>
            <span>When</span>
            <span>Status</span>
          </div>
          <ul className="divide-y divide-line">
            {visible.map(order => (
              <li key={order.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1.4fr_0.8fr_0.6fr_0.7fr_auto] sm:items-center sm:gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{order.productName}</p>
                  <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-fg-muted sm:hidden">
                    {order.packageLabel} · {lkr(order.price)} · {timeAgo(order.createdAt)}
                  </p>
                </div>
                <span className="hidden truncate text-xs text-fg-muted sm:block">{order.packageLabel}</span>
                <span className="hidden text-sm font-semibold text-white sm:block">{lkr(order.price)}</span>
                <span className="hidden font-mono text-[10px] text-fg-muted sm:block">{timeAgo(order.createdAt)}</span>
                <div className="flex items-center gap-2">
                  <select
                    value={order.status}
                    onChange={event => changeStatus(order.id, event.target.value as OrderStatus)}
                    className={`${selectClass} h-9 w-32 text-xs`}
                    aria-label={`Status for ${order.productName}`}
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="done">Done</option>
                  </select>
                  {role !== "staff" ? (
                    <button
                      type="button"
                      onClick={() => deleteOrder(order.id)}
                      className="grid h-9 w-9 place-items-center rounded-md border border-brand/30 text-brand-soft transition hover:bg-brand/10"
                      aria-label="Delete order"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <EmptyState
          title="No orders here"
          body={filter === "all" ? "Orders appear when customers tap a WhatsApp buy button." : "Try another status filter."}
        />
      )}

      <div className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-surface p-4 text-xs leading-relaxed text-fg-muted">
        <StatusBadge tone="brand">Note</StatusBadge>
        <span>
          These records are WhatsApp button taps, not payments. Confirm the panel, duration and price in WhatsApp
          before sending any payment details.
        </span>
      </div>
    </div>
  );
}

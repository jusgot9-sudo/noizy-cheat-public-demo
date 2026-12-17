import { useMemo, useState } from "react";
import { ArrowLeft, MessageSquare, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { AdminRole } from "@shared/store";
import MessageComposer from "../customer/MessageComposer";
import {
  AdminSectionHeader,
  EmptyState,
  StatusBadge,
  btnGhost,
  btnPrimary,
  cardClass,
  inputClass,
} from "./ui";

const SupportMessageComposer =
  MessageComposer as unknown as React.ComponentType<{
    onSend: (value: {
      body: string;
      attachments: { fileName: string; data: string }[];
    }) => void | Promise<void>;
    disabled?: boolean;
    sending?: boolean;
  }>;

function dateLabel(value: string | Date) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

function SafeAttachment({
  attachment,
}: {
  attachment: {
    fileName: string;
    mime: string;
    size: number;
    signedUrl: string;
  };
}) {
  let url: URL | null = null;
  try {
    url = new URL(attachment.signedUrl, window.location.href);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const mime = attachment.mime.toLowerCase();
  return (
    <div className="mt-2 max-w-full rounded-lg border border-line bg-black/20 p-2">
      {mime.startsWith("image/") ? (
        <a
          href={url.href}
          target="_blank"
          rel="noopener noreferrer"
          className="block"
        >
          <img
            src={url.href}
            alt={attachment.fileName}
            loading="lazy"
            className="max-h-64 max-w-full rounded object-contain"
          />
        </a>
      ) : mime.startsWith("video/") ? (
        <video
          controls
          preload="none"
          className="max-h-64 max-w-full rounded"
          src={url.href}
          aria-label={attachment.fileName}
        />
      ) : mime.startsWith("audio/") ? (
        <audio
          controls
          preload="none"
          className="max-w-full"
          src={url.href}
          aria-label={attachment.fileName}
        />
      ) : null}
      <a
        href={url.href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 block truncate text-xs text-brand-soft underline"
      >
        {attachment.fileName || "Download attachment"} ·{" "}
        {formatSize(attachment.size)}
      </a>
    </div>
  );
}

function formatSize(size: number) {
  if (!Number.isFinite(size) || size < 0) return "file";
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function MessagesAdmin({ role, active = true }: { role: AdminRole; active?: boolean }) {
  const canManage = role !== "staff";
  const [ticketId, setTicketId] = useState<number | null>(null);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [initialBody, setInitialBody] = useState("");
  const list = trpc.supportAdmin.list.useQuery(undefined, {
    enabled: active,
    refetchInterval: active ? 10_000 : false,
  });
  const customers = trpc.supportAdmin.customers.useQuery(
    { query: customerQuery.trim() },
    { enabled: active && canManage && customerQuery.trim().length >= 2 }
  );
  const messages = trpc.supportAdmin.messages.useQuery(
    { ticketId: ticketId ?? 0 },
    { enabled: active && Boolean(ticketId), refetchInterval: active && ticketId ? 10_000 : false }
  );
  const reply = trpc.supportAdmin.reply.useMutation();
  const close = trpc.supportAdmin.close.useMutation();
  const reopen = trpc.supportAdmin.reopen.useMutation();
  const start = trpc.supportAdmin.startConversation.useMutation();

  const tickets = list.data ?? [];
  const selected = tickets.find(ticket => ticket.id === ticketId);
  const orderedMessages = useMemo(
    () =>
      [...(messages.data ?? [])].sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      ),
    [messages.data]
  );

  async function refresh() {
    await Promise.all([list.refetch(), messages.refetch()]);
  }

  async function sendMessage({
    body,
    attachments,
  }: {
    body: string;
    attachments: { fileName: string; data: string }[];
  }) {
    if (!ticketId || !canManage) return;
    try {
      await reply.mutateAsync({ ticketId, body, attachments });
      toast.success("Reply sent");
      await Promise.all([messages.refetch(), list.refetch()]);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not send reply"
      );
      throw error;
    }
  }

  async function startConversation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !customerId || !initialBody.trim()) return;
    try {
      const result = await start.mutateAsync({
        customerId: Number(customerId),
        body: initialBody.trim(),
      });
      setInitialBody("");
      setCustomerId("");
      toast.success("Conversation started");
      await list.refetch();
      setTicketId(result.id);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not start conversation"
      );
    }
  }

  async function changeStatus(action: "close" | "reopen") {
    if (!ticketId || !canManage) return;
    try {
      if (action === "close") await close.mutateAsync({ ticketId });
      else await reopen.mutateAsync({ ticketId });
      toast.success(
        action === "close" ? "Conversation closed" : "Conversation reopened"
      );
      await Promise.all([list.refetch(), messages.refetch()]);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : `Could not ${action} conversation`
      );
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Messages"
        description="Customer support inbox. Conversations refresh automatically every 10 seconds."
        action={
          <button
            type="button"
            onClick={() => void refresh()}
            className={btnGhost}
          >
            <RefreshCw
              className={`h-4 w-4 ${list.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        }
      />

      {canManage ? (
        <form
          onSubmit={event => void startConversation(event)}
          className={`${cardClass} mb-5 grid gap-3 p-4 md:grid-cols-[1fr_1fr_1.5fr_auto] md:items-end`}
        >
          <label className="block">
            <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">
              Find customer
            </span>
            <input
              className={inputClass}
              value={customerQuery}
              onChange={event => setCustomerQuery(event.target.value)}
              placeholder="Search name or email"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">
              Customer
            </span>
            <select
              className={inputClass}
              value={customerId}
              onChange={event => setCustomerId(event.target.value)}
            >
              <option value="">Select customer</option>
              {(customers.data ?? []).map(customer => (
                <option key={customer.id} value={customer.id}>
                  {customer.name} · {customer.email}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">
              First message
            </span>
            <input
              className={inputClass}
              value={initialBody}
              onChange={event => setInitialBody(event.target.value)}
              placeholder="Write an opening message"
            />
          </label>
          <button
            type="submit"
            className={btnPrimary}
            disabled={!customerId || !initialBody.trim() || start.isPending}
          >
            <MessageSquare className="h-4 w-4" />
            Start conversation
          </button>
        </form>
      ) : null}

      <div className="grid min-h-[34rem] gap-4 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.7fr)]">
        <section
          className={`${cardClass} overflow-hidden`}
          aria-label="Conversation list"
        >
          <div className="border-b border-line px-4 py-3">
            <h2 className="font-display text-sm font-semibold text-white">
              Inbox{" "}
              <span className="ml-1 font-mono text-xs text-fg-muted">
                {tickets.length}
              </span>
            </h2>
          </div>
          {list.isLoading ? (
            <p className="p-4 text-sm text-fg-muted">Loading conversations…</p>
          ) : list.isError ? (
            <div role="alert" className="p-4">
              <p className="text-sm text-brand-soft">Conversations could not be loaded.</p>
              <button type="button" onClick={() => void list.refetch()} className={`${btnGhost} mt-3`}>Retry</button>
            </div>
          ) : tickets.length ? (
            <ul className="max-h-[34rem] divide-y divide-line overflow-y-auto">
              {tickets.map(ticket => (
                <li key={ticket.id}>
                  <button
                    type="button"
                    onClick={() => setTicketId(ticket.id)}
                    className={`w-full p-4 text-left transition hover:bg-raised ${ticketId === ticket.id ? "bg-raised" : ""}`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 truncate text-sm font-semibold text-white">
                        {ticket.subject || "Support conversation"}
                      </span>
                      {ticket.unreadCount > 0 ? (
                        <span className="rounded-full bg-brand px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                          {ticket.unreadCount} unread
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 block truncate text-xs text-fg-muted">
                      {ticket.customerName} · {ticket.customerEmail}
                    </span>
                    <span className="mt-2 flex items-center justify-between gap-2">
                      <StatusBadge
                        tone={ticket.status === "closed" ? "muted" : "ok"}
                      >
                        {ticket.status}
                      </StatusBadge>
                      <span className="font-mono text-[10px] text-fg-muted">
                        {dateLabel(ticket.lastMessageAt || ticket.createdAt)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-3">
              <EmptyState
                title="No conversations"
                body="Customer messages will appear here."
              />
            </div>
          )}
        </section>

        <section
          className={`${cardClass} flex min-h-[34rem] min-w-0 flex-col overflow-hidden`}
          aria-label="Conversation detail"
        >
          {!ticketId ? (
            <div className="grid flex-1 place-items-center p-6 text-center text-sm text-fg-muted">
              Select a conversation to view its messages.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setTicketId(null)}
                    className="grid h-9 w-9 flex-none place-items-center rounded-md border border-line text-white lg:hidden"
                    aria-label="Back to inbox"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-white">
                      {selected?.subject || "Support conversation"}
                    </h2>
                    <p className="truncate text-xs text-fg-muted">
                      {selected?.customerName || "Customer"} ·{" "}
                      {selected?.customerEmail || ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {selected ? (
                    <StatusBadge
                      tone={selected.status === "closed" ? "muted" : "ok"}
                    >
                      {selected.status}
                    </StatusBadge>
                  ) : null}
                  {canManage && selected ? (
                    <button
                      type="button"
                      disabled={close.isPending || reopen.isPending}
                      onClick={() =>
                        void changeStatus(
                          selected.status === "closed" ? "reopen" : "close"
                        )
                      }
                      className={btnGhost}
                    >
                      {selected.status === "closed" ? "Reopen" : "Close"}
                    </button>
                  ) : null}
                </div>
              </div>
              <div
                className="flex-1 space-y-4 overflow-y-auto p-4"
                aria-live="polite"
              >
                {messages.isLoading ? (
                  <p className="text-sm text-fg-muted">Loading messages…</p>
                ) : messages.isError ? (
                  <div role="alert">
                    <p className="text-sm text-brand-soft">Messages could not be loaded.</p>
                    <button type="button" onClick={() => void messages.refetch()} className={`${btnGhost} mt-3`}>Retry</button>
                  </div>
                ) : orderedMessages.length ? (
                  orderedMessages.map(message => (
                    <article
                      key={message.id}
                      className={`max-w-[92%] rounded-xl border p-3 sm:max-w-[80%] ${message.authorType === "admin" ? "ml-auto border-brand/30 bg-brand/10" : "border-line bg-raised"}`}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-xs font-semibold text-white">
                          {message.authorName ||
                            (message.authorType === "admin"
                              ? "Support"
                              : "Customer")}
                        </p>
                        <time className="font-mono text-[9px] text-fg-muted">
                          {dateLabel(message.createdAt)}
                        </time>
                      </div>
                      {message.body ? (
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-white">
                          {message.body}
                        </p>
                      ) : null}
                      {message.attachments?.map((attachment, index) => (
                        <SafeAttachment
                          key={`${message.id}-${index}`}
                          attachment={attachment}
                        />
                      ))}
                    </article>
                  ))
                ) : (
                  <p className="text-sm text-fg-muted">
                    No messages in this conversation yet.
                  </p>
                )}
              </div>
              {canManage ? (
                <div className="border-t border-line p-3">
                  <SupportMessageComposer
                    onSend={sendMessage}
                    disabled={reply.isPending}
                    sending={reply.isPending}
                  />
                </div>
              ) : (
                <p className="border-t border-line p-4 text-xs text-fg-muted">
                  Staff access is read-only.
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

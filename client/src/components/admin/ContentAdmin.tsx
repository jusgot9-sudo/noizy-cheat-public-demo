import { useEffect, useState } from "react";
import { HelpCircle, Loader2, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { FaqRecord, ReviewRecord } from "@shared/store";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AdminSectionHeader,
  ControlRow,
  EmptyState,
  Field,
  StatusBadge,
  btnGhost,
  btnPrimary,
  cardClass,
  inputClass,
  selectClass,
  Switch,
  textareaClass,
} from "./ui";

function newReview(): ReviewRecord {
  return {
    id: "",
    author: "",
    productName: "",
    body: "",
    stars: 5,
    hidden: false,
    sort: 99,
  };
}

export function ReviewsAdmin({ active = true }: { active?: boolean }) {
  const list = trpc.admin.reviews.list.useQuery(undefined, { enabled: active });
  const utils = trpc.useUtils();
  const remove = trpc.admin.reviews.remove.useMutation();
  const save = trpc.admin.reviews.save.useMutation();
  const [editing, setEditing] = useState<ReviewRecord | null>(null);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reviews = [...(list.data ?? [])].sort((a, b) => a.sort - b.sort);

  async function deleteReview(review: ReviewRecord) {
    if (!window.confirm(`Delete the review by ${review.author}?`)) return;
    try {
      await remove.mutateAsync({ id: review.id });
      toast.success("Review deleted");
      utils.admin.reviews.list.invalidate();
      utils.store.get.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the review");
    }
  }

  async function toggleReview(review: ReviewRecord) {
    setBusyId(review.id);
    try {
      await save.mutateAsync({ ...review, hidden: !review.hidden });
      toast.success(review.hidden ? "Review is live" : "Review hidden");
      utils.admin.reviews.list.invalidate();
      utils.store.get.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the review");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Reviews"
        description="Buyer reviews shown on the storefront. Hide a review instead of deleting it if you may want it back."
        action={
          <button
            type="button"
            onClick={() => {
              setEditing(newReview());
              setOpen(true);
            }}
            className={btnPrimary}
          >
            <Plus className="h-4 w-4" /> Add review
          </button>
        }
      />

      {list.isLoading ? (
        <p className="text-sm text-fg-muted">Loading reviews…</p>
      ) : list.isError ? (
        <div role="alert" className={`${cardClass} p-5`}>
          <p className="text-sm text-brand-soft">Reviews could not be loaded.</p>
          <button type="button" onClick={() => void list.refetch()} className={`${btnGhost} mt-3`}>Retry</button>
        </div>
      ) : reviews.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {reviews.map(review => (
            <article key={review.id} className={`${cardClass} p-5`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-0.5" aria-label={`${review.stars} stars`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} className={`h-3.5 w-3.5 ${i < review.stars ? "fill-brand text-brand" : "text-line"}`} />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {review.hidden ? <StatusBadge tone="muted">Hidden</StatusBadge> : <StatusBadge tone="ok">Live</StatusBadge>}
                  <Switch
                    checked={!review.hidden}
                    onChange={() => toggleReview(review)}
                    disabled={busyId === review.id}
                    label={`Show review by ${review.author}`}
                    size="sm"
                  />
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-fg/90">“{review.body}”</p>
              <div className="mt-4 flex items-end justify-between gap-3 border-t border-line pt-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{review.author}</p>
                  <p className="mt-0.5 truncate font-mono text-[9px] uppercase tracking-[0.1em] text-fg-muted">{review.productName}</p>
                </div>
                <div className="flex flex-none gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(review);
                      setOpen(true);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-white transition hover:border-brand/60"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteReview(review)}
                    className="grid h-8 w-8 place-items-center rounded-md border border-brand/30 text-brand-soft transition hover:bg-brand/10"
                    aria-label="Delete review"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No reviews yet" body="Add a few real buyer quotes to build trust." />
      )}

      {open && editing ? (
        <ReviewEditor
          key={editing.id || "new"}
          review={editing}
          open={open && active}
          onOpenChange={setOpen}
          onSaved={() => {
            utils.admin.reviews.list.invalidate();
            utils.store.get.invalidate();
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function ReviewEditor({
  review,
  open,
  onOpenChange,
  onSaved,
}: {
  review: ReviewRecord;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const isNew = !review.id;
  const [draft, setDraft] = useState<ReviewRecord>(review);
  const [busy, setBusy] = useState(false);
  const save = trpc.admin.reviews.save.useMutation();

  useEffect(() => setDraft(review), [review]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.author.trim() || !draft.body.trim()) {
      toast.error("Name and review text are required.");
      return;
    }
    setBusy(true);
    try {
      await save.mutateAsync({ ...draft, author: draft.author.trim(), body: draft.body.trim() });
      toast.success(isNew ? "Review added" : "Review saved");
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the review");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto border-line bg-surface sm:w-full">
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-xl font-bold text-white">{isNew ? "Add review" : "Edit review"}</DialogTitle>
          <DialogDescription className="text-xs text-fg-muted">Only use real buyer feedback.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Buyer name">
              <input value={draft.author} onChange={e => setDraft({ ...draft, author: e.target.value })} className={inputClass} maxLength={80} required />
            </Field>
            <Field label="Panel / order">
              <input value={draft.productName} onChange={e => setDraft({ ...draft, productName: e.target.value })} className={inputClass} maxLength={140} placeholder="X reg · 1 day" />
            </Field>
          </div>
          <Field label="Review">
            <textarea value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} className={textareaClass} maxLength={2000} required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Stars">
              <select value={draft.stars} onChange={e => setDraft({ ...draft, stars: Number(e.target.value) })} className={selectClass}>
                {[5, 4, 3, 2, 1].map(n => (
                  <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>
                ))}
              </select>
            </Field>
            <Field label="Order">
              <input type="number" min={0} value={draft.sort} onChange={e => setDraft({ ...draft, sort: Number(e.target.value) })} className={inputClass} />
            </Field>
          </div>
          <ControlRow
            icon={Star}
            title="Show on the storefront"
            description="Turn off to keep this review saved but hidden."
            checked={!draft.hidden}
            onChange={value => setDraft({ ...draft, hidden: !value })}
            compact
          />
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => onOpenChange(false)} className={btnGhost}>Cancel</button>
            <button type="submit" disabled={busy} className={btnPrimary}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save review
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function newFaq(): FaqRecord {
  return { id: "", question: "", answer: "", hidden: false, sort: 99 };
}

export function FaqAdmin({ active = true }: { active?: boolean }) {
  const list = trpc.admin.faqs.list.useQuery(undefined, { enabled: active });
  const utils = trpc.useUtils();
  const remove = trpc.admin.faqs.remove.useMutation();
  const save = trpc.admin.faqs.save.useMutation();
  const [editing, setEditing] = useState<FaqRecord | null>(null);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const faqs = [...(list.data ?? [])].sort((a, b) => a.sort - b.sort);

  async function deleteFaq(faq: FaqRecord) {
    if (!window.confirm("Delete this question?")) return;
    try {
      await remove.mutateAsync({ id: faq.id });
      toast.success("Question deleted");
      utils.admin.faqs.list.invalidate();
      utils.store.get.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the question");
    }
  }

  async function toggleFaq(faq: FaqRecord) {
    setBusyId(faq.id);
    try {
      await save.mutateAsync({ ...faq, hidden: !faq.hidden });
      toast.success(faq.hidden ? "Question is live" : "Question hidden");
      utils.admin.faqs.list.invalidate();
      utils.store.get.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the question");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="FAQ"
        description="Questions buyers see near the bottom of the storefront."
        action={
          <button
            type="button"
            onClick={() => {
              setEditing(newFaq());
              setOpen(true);
            }}
            className={btnPrimary}
          >
            <Plus className="h-4 w-4" /> Add question
          </button>
        }
      />

      {list.isLoading ? (
        <p className="text-sm text-fg-muted">Loading FAQ…</p>
      ) : list.isError ? (
        <div role="alert" className={`${cardClass} p-5`}>
          <p className="text-sm text-brand-soft">FAQ entries could not be loaded.</p>
          <button type="button" onClick={() => void list.refetch()} className={`${btnGhost} mt-3`}>Retry</button>
        </div>
      ) : faqs.length ? (
        <div className={`${cardClass} divide-y divide-line`}>
          {faqs.map(faq => (
            <article key={faq.id} className="flex items-start justify-between gap-4 p-4 sm:p-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-white">{faq.question}</h3>
                  {faq.hidden ? <StatusBadge tone="muted">Hidden</StatusBadge> : null}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">{faq.answer}</p>
              </div>
              <div className="flex flex-none items-center gap-1.5">
                <Switch
                  checked={!faq.hidden}
                  onChange={() => toggleFaq(faq)}
                  disabled={busyId === faq.id}
                  label={`Show question: ${faq.question}`}
                  size="sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    setEditing(faq);
                    setOpen(true);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-white transition hover:border-brand/60"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => deleteFaq(faq)}
                  className="grid h-8 w-8 place-items-center rounded-md border border-brand/30 text-brand-soft transition hover:bg-brand/10"
                  aria-label="Delete question"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No questions yet" body="Add answers to the things buyers ask on WhatsApp most." />
      )}

      {open && editing ? (
        <FaqEditor
          key={editing.id || "new"}
          faq={editing}
          open={open && active}
          onOpenChange={setOpen}
          onSaved={() => {
            utils.admin.faqs.list.invalidate();
            utils.store.get.invalidate();
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function FaqEditor({
  faq,
  open,
  onOpenChange,
  onSaved,
}: {
  faq: FaqRecord;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const isNew = !faq.id;
  const [draft, setDraft] = useState<FaqRecord>(faq);
  const [busy, setBusy] = useState(false);
  const save = trpc.admin.faqs.save.useMutation();

  useEffect(() => setDraft(faq), [faq]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.question.trim() || !draft.answer.trim()) {
      toast.error("Question and answer are required.");
      return;
    }
    setBusy(true);
    try {
      await save.mutateAsync({ ...draft, question: draft.question.trim(), answer: draft.answer.trim() });
      toast.success(isNew ? "Question added" : "Question saved");
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the question");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto border-line bg-surface sm:w-full">
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-xl font-bold text-white">{isNew ? "Add question" : "Edit question"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Question">
            <input value={draft.question} onChange={e => setDraft({ ...draft, question: e.target.value })} className={inputClass} maxLength={500} required />
          </Field>
          <Field label="Answer">
            <textarea value={draft.answer} onChange={e => setDraft({ ...draft, answer: e.target.value })} className={`${textareaClass} min-h-32`} maxLength={3000} required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Order">
              <input type="number" min={0} value={draft.sort} onChange={e => setDraft({ ...draft, sort: Number(e.target.value) })} className={inputClass} />
            </Field>
            <ControlRow
              icon={HelpCircle}
              title="Show on the storefront"
              description="Turn off to keep this question saved but hidden."
              checked={!draft.hidden}
              onChange={value => setDraft({ ...draft, hidden: !value })}
              compact
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => onOpenChange(false)} className={btnGhost}>Cancel</button>
            <button type="submit" disabled={busy} className={btnPrimary}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save question
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

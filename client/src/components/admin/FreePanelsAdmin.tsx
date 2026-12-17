import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, Gift, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { FreePanel } from "@shared/store";
import { ImageUploader } from "./ImageUploader";
import { AdminSectionHeader, ControlRow, EmptyState, Field, StatusBadge, btnDanger, btnGhost, btnPrimary, cardClass, inputClass, selectClass, textareaClass } from "./ui";

function blank(sort: number): FreePanel {
  return { id: `free-${Math.random().toString(36).slice(2, 9)}`, name: "", version: "", platform: "android", description: "", size: "", imageUrl: "", downloadUrl: "", hidden: false, sort };
}

export function FreePanelsAdmin({ active = true, canEdit = true }: { active?: boolean; canEdit?: boolean }) {
  const query = trpc.admin.settings.get.useQuery(undefined, { enabled: active });
  const utils = trpc.useUtils();
  const save = trpc.admin.settings.patch.useMutation();
  const [list, setList] = useState<FreePanel[] | null>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (query.data && !(list && dirtyRef.current)) setList(query.data.freePanels);
  }, [query.data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (query.isError) return <EmptyState title="Could not load free panels" body="Check your connection and reload." />;
  if (query.isLoading || !list || !query.data) return <p className="text-sm text-fg-muted">Loading free panels…</p>;

  const server = query.data;
  const dirty = JSON.stringify(list) !== JSON.stringify(server.freePanels);
  dirtyRef.current = dirty;

  function update(id: string, change: Partial<FreePanel>) {
    setList(current => (current ?? []).map(item => (item.id === id ? { ...item, ...change } : item)));
  }
  function move(index: number, dir: -1 | 1) {
    setList(current => {
      const next = [...(current ?? [])];
      const target = index + dir;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((item, i) => ({ ...item, sort: i + 1 }));
    });
  }

  async function persist(payload: Record<string, unknown>, success: string) {
    try {
      await save.mutateAsync(payload);
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    } finally {
      await Promise.all([utils.admin.settings.get.invalidate(), utils.store.get.invalidate()]);
    }
  }

  async function saveList() {
    const missing = (list ?? []).find(item => !item.name.trim() || !item.downloadUrl.trim());
    if (missing) {
      toast.error("Every free panel needs a name and a download link (https://…)");
      return;
    }
    await persist({ freePanels: (list ?? []).map((item, i) => ({ ...item, sort: i + 1 })) }, "Free panels saved");
  }

  return (
    <div className="pb-24">
      <AdminSectionHeader
        title="Free panels"
        description="Add free panel downloads. Buyers see a Download button on the storefront. Use a direct link (Google Drive, MediaFire, GitHub, Mega…)."
        action={
          <>
            <button type="button" disabled={!canEdit} onClick={() => setList(current => [...(current ?? []), blank((current?.length ?? 0) + 1)])} className={btnGhost}><Plus className="h-4 w-4" /> Add free panel</button>
            <button type="button" disabled={!dirty || save.isPending || !canEdit} onClick={saveList} className={btnPrimary}>
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </button>
          </>
        }
      />

      <div className={`${cardClass} mb-4 p-4`}>
        <ControlRow
          icon={Gift}
          title="Show “Free panels” section on the website"
          description="Saves instantly. Hidden if there are no visible panels."
          checked={server.showFreePanels}
          onChange={value => persist({ showFreePanels: value }, `Free panels section turned ${value ? "on" : "off"}`)}
          disabled={save.isPending || !canEdit}
          onLabel="Shown"
          offLabel="Hidden"
        />
      </div>

      {list.length === 0 ? (
        <EmptyState title="No free panels yet" body="Tap “Add free panel”, fill the name and download link, then Save." />
      ) : (
        <div className="grid gap-4">
          {list.map((item, index) => (
            <article key={item.id} className={`${cardClass} p-4 sm:p-5`}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Download className="h-4 w-4 text-brand" />
                  <h3 className="font-display text-base font-semibold text-white">{item.name || "New free panel"}</h3>
                  <StatusBadge tone={item.hidden ? "muted" : "ok"}>{item.hidden ? "Hidden" : "Visible"}</StatusBadge>
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => move(index, -1)} disabled={index === 0} className={btnGhost} aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" onClick={() => move(index, 1)} disabled={index === list.length - 1} className={btnGhost} aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" onClick={() => update(item.id, { hidden: !item.hidden })} className={btnGhost} aria-label="Toggle visibility">{item.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                  <button type="button" onClick={() => { if (window.confirm(`Remove “${item.name || "this free panel"}”?`)) setList(current => (current ?? []).filter(x => x.id !== item.id)); }} className={btnDanger} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name"><input value={item.name} onChange={e => update(item.id, { name: e.target.value })} maxLength={80} className={inputClass} placeholder="Free Fire Lite Panel" /></Field>
                <Field label="Version"><input value={item.version} onChange={e => update(item.id, { version: e.target.value })} maxLength={24} className={inputClass} placeholder="v1.0" /></Field>
                <Field label="Platform">
                  <select value={item.platform} onChange={e => update(item.id, { platform: e.target.value as FreePanel["platform"] })} className={selectClass}>
                    <option value="android">Android</option><option value="ios">iOS</option><option value="both">Android + iOS</option>
                  </select>
                </Field>
                <Field label="File size"><input value={item.size} onChange={e => update(item.id, { size: e.target.value })} maxLength={24} className={inputClass} placeholder="48 MB" /></Field>
                <Field label="Download link" className="sm:col-span-2" hint="Must start with https://"><input value={item.downloadUrl} onChange={e => update(item.id, { downloadUrl: e.target.value })} maxLength={600} className={inputClass} placeholder="https://…" inputMode="url" /></Field>
                <Field label="Description" className="sm:col-span-2"><textarea value={item.description} onChange={e => update(item.id, { description: e.target.value })} maxLength={400} className={textareaClass} /></Field>
                <div className="sm:col-span-2"><ImageUploader value={item.imageUrl} onChange={url => update(item.id, { imageUrl: url })} label="Cover image (optional)" /></div>
              </div>
            </article>
          ))}
        </div>
      )}

      {dirty ? (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-brand/50 bg-deep/95 px-4 py-3 backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-brand-soft">Unsaved changes</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setList(server.freePanels)} className={btnGhost}>Discard</button>
              <button type="button" onClick={saveList} disabled={save.isPending} className={btnPrimary}>Save free panels</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

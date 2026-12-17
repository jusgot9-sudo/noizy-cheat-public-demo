import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { discountPercent, type PackageOption } from "@shared/store";
import { lkr } from "@/lib/format";

/** Dropdown for package options; prices are displayed exactly as stored. */
export function PackagePicker({
  packages,
  selectedId,
  onSelect,
}: {
  packages: PackageOption[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const selected = packages.find(p => p.id === selectedId) ?? packages[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    // Lift the whole picker (button + list) into the middle of the window so the list is never cut off at the bottom.
    const raf = requestAnimationFrame(() => {
      rootRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    });
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  if (!packages.length || !selected) return <p className="text-sm text-fg-muted">No options available right now.</p>;

  const row = (item: PackageOption) => {
    const off = discountPercent(item);
    return (
      <>
        <span className="min-w-0 flex-1 break-words text-left text-sm font-semibold">{item.label}</span>
        {off > 0 ? <span className="rounded-full bg-ok px-1.5 py-0.5 font-mono text-[9px] font-bold text-black">-{off}%</span> : null}
        <span className="text-right">
          <strong className="block whitespace-nowrap font-mono text-sm text-white">{lkr(item.price)}</strong>
          {off > 0 && item.compareAtPrice != null ? (
            <span className="block whitespace-nowrap font-mono text-[10px] text-fg-muted line-through">{lkr(item.compareAtPrice)}</span>
          ) : null}
        </span>
      </>
    );
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
        className={`flex min-h-14 w-full touch-manipulation items-center gap-3 rounded-lg border px-4 text-white transition ${
          open ? "border-brand bg-brand/10 shadow-[0_0_22px_rgba(255,26,26,0.25)]" : "border-line bg-black/30 hover:border-brand/50"
        }`}
      >
        {row(selected)}
        <ChevronDown className={`h-5 w-5 shrink-0 text-brand transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {open ? (
        <ul
          ref={listRef}
          role="listbox"
          aria-label="Choose duration"
          className="mt-2 max-h-[38dvh] overflow-y-auto overscroll-contain rounded-lg border border-brand/40 bg-black/80 p-1 shadow-[0_8px_30px_rgba(0,0,0,0.6)]"
        >
          {packages.map(item => {
            const active = item.id === selected.id;
            return (
              <li key={item.id} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(item.id);
                    setOpen(false);
                  }}
                  className={`flex min-h-12 w-full touch-manipulation items-center gap-3 rounded-md px-3 text-white transition ${
                    active ? "bg-brand/20" : "hover:bg-white/5 active:bg-brand/10"
                  }`}
                >
                  {row(item)}
                  <Check className={`h-4 w-4 shrink-0 ${active ? "text-brand" : "opacity-0"}`} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { resizeImageToDataUrl } from "@/lib/image";
import { safeSrc } from "@/lib/format";
import { btnGhost, btnPrimary } from "./ui";

export function ImageUploader({
  value,
  onChange,
  label = "Photo",
  help = "JPG, PNG or WebP. Resized automatically before upload.",
  keepTransparency = false,
}: {
  value: string;
  onChange: (url: string) => void;
  label?: string;
  help?: string;
  /** Keep see-through (PNG) backgrounds instead of flattening to JPG. */
  keepTransparency?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = trpc.admin.upload.useMutation();
  const preview = safeSrc(value);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const data = await resizeImageToDataUrl(file, keepTransparency ? 900 : 1200, keepTransparency);
      const result = await upload.mutateAsync({ data });
      onChange(result.url);
      toast.success("Photo uploaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">{label}</span>
      <div className="flex items-start gap-3">
        <div className="relative grid h-24 w-24 flex-none place-items-center overflow-hidden rounded-md border border-line bg-raised">
          {preview ? (
            <img src={preview} alt="Upload preview" className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="h-6 w-6 text-fg-muted" />
          )}
          {busy ? (
            <span className="absolute inset-0 grid place-items-center bg-black/70">
              <Loader2 className="h-5 w-5 animate-spin text-brand" />
            </span>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className={btnPrimary}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              {preview ? "Replace photo" : "Upload photo"}
            </button>
            {preview ? (
              <button type="button" onClick={() => onChange("")} disabled={busy} className={btnGhost}>
                <Trash2 className="h-4 w-4" />
                Remove
              </button>
            ) : null}
          </div>
          <p className="text-[11px] leading-relaxed text-fg-muted">{help}</p>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={event => handleFile(event.target.files?.[0])}
          />
        </div>
      </div>
    </div>
  );
}

export function GalleryUploader({
  value,
  onChange,
  max = 6,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = trpc.admin.upload.useMutation();

  async function handleFiles(files: FileList | null) {
    if (!files || !files.length) return;
    const room = Math.max(0, max - value.length);
    const list = Array.from(files).slice(0, room);
    if (!list.length) {
      toast.error(`You can add up to ${max} extra photos.`);
      return;
    }
    setBusy(true);
    const uploaded: string[] = [];
    try {
      for (const file of list) {
        const data = await resizeImageToDataUrl(file, 1200, false);
        const result = await upload.mutateAsync({ data });
        uploaded.push(result.url);
      }
      onChange([...value, ...uploaded]);
      toast.success(`${uploaded.length} photo${uploaded.length > 1 ? "s" : ""} added`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">
        Extra photos ({value.length}/{max})
      </span>
      <div className="flex flex-wrap gap-3">
        {value.map((url, index) => {
          const src = safeSrc(url);
          return (
            <div key={`${url}-${index}`} className="relative h-20 w-20 overflow-hidden rounded-md border border-line">
              {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : null}
              <button
                type="button"
                onClick={() => onChange(value.filter((_, i) => i !== index))}
                className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded bg-black/80 text-white hover:text-brand"
                aria-label="Remove photo"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          );
        })}
        {value.length < max ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="grid h-20 w-20 place-items-center rounded-md border border-dashed border-line bg-raised text-fg-muted transition hover:border-brand/60 hover:text-white"
            aria-label="Add photos"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin text-brand" /> : <ImagePlus className="h-5 w-5" />}
          </button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={event => handleFiles(event.target.files)}
      />
    </div>
  );
}

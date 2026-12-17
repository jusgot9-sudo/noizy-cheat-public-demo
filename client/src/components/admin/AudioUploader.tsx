import { useRef } from "react";
import { Download, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { btnGhost } from "./ui";

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

function fileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that audio file."));
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read that audio file."));
    reader.readAsDataURL(file);
  });
}

function audioMimeForFile(file: File): string | null {
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "mp3") return "audio/mpeg";
  if (extension === "wav") return "audio/wav";
  if (extension === "ogg") return "audio/ogg";
  return null;
}

export function AudioUploader({ value, onChange, label }: { value: string; onChange: (url: string) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = trpc.admin.uploadStoreAudio.useMutation();

  async function handleFile(file?: File) {
    if (!file) return;
    const mime = audioMimeForFile(file);
    if (!mime) {
      toast.error("Choose an MP3, WAV or OGG audio file.");
      if (input.current) input.current.value = "";
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      toast.error("Audio file is too large. Maximum size is 5 MB.");
      if (input.current) input.current.value = "";
      return;
    }
    try {
      const data = (await fileAsDataUrl(file)).replace(/^data:[^;]+;/, `data:${mime};`);
      const result = await upload.mutateAsync({ data });
      onChange(result.url);
      toast.success("Audio uploaded. Save settings to use it on the storefront.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload the audio file.");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input
        ref={input}
        type="file"
        accept="audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg"
        className="sr-only"
        onChange={event => void handleFile(event.target.files?.[0])}
        aria-label={`Upload ${label.toLowerCase()} audio`}
      />
      <button type="button" onClick={() => input.current?.click()} disabled={upload.isPending} className={btnGhost}>
        {upload.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {upload.isPending ? "Uploading audio…" : `Upload ${label} (MP3/WAV/OGG, max 5 MB)`}
      </button>
      {value ? (
        <a href={value} download className={btnGhost} aria-label={`Download current ${label.toLowerCase()}`}>
          <Download className="h-4 w-4" /> Download
        </a>
      ) : null}
      {value ? (
        <button type="button" onClick={() => onChange("")} className={btnGhost} aria-label={`Remove ${label.toLowerCase()} audio`}>
          <X className="h-4 w-4" /> Remove
        </button>
      ) : null}
    </div>
  );
}

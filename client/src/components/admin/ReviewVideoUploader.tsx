import { useRef } from "react";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { btnGhost } from "./ui";

const MAX_VIDEO_BYTES = 24 * 1024 * 1024;

function fileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that video file."));
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read that video file."));
    reader.readAsDataURL(file);
  });
}

export function ReviewVideoUploader({ onChange }: { value: string; onChange: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = trpc.admin.uploadReviewVideo.useMutation();

  async function handleFile(file?: File) {
    if (!file) return;
    if (!new Set(["video/mp4", "video/webm"]).has(file.type)) {
      toast.error("Choose an MP4 or WebM video file.");
      if (input.current) input.current.value = "";
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      toast.error("Video is too large. Maximum size is 24 MB.");
      if (input.current) input.current.value = "";
      return;
    }
    try {
      const data = await fileAsDataUrl(file);
      const result = await upload.mutateAsync({ data });
      onChange(result.url);
      toast.success("Review video uploaded. Save the product or settings to publish it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload the video.");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="mt-2">
      <input
        ref={input}
        type="file"
        accept="video/mp4,video/webm,.mp4,.webm"
        className="sr-only"
        onChange={event => void handleFile(event.target.files?.[0])}
        aria-label="Upload an MP4 or WebM review video"
      />
      <button type="button" onClick={() => input.current?.click()} disabled={upload.isPending} className={btnGhost}>
        {upload.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {upload.isPending ? "Uploading video…" : "Upload review video (MP4/WebM, max 24 MB)"}
      </button>
      <p className="mt-1 text-[11px] text-fg-muted">The uploaded video is publicly viewable on the storefront; upload only approved review footage.</p>
    </div>
  );
}

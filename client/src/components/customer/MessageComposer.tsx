import { useRef, useState } from "react";
import { Mic, Paperclip, Send, Square, X } from "lucide-react";

export type CustomerAttachment = { fileName: string; data: string };
type Props = {
  onSend: (value: {
    body: string;
    attachments: CustomerAttachment[];
  }) => void | Promise<void>;
  disabled?: boolean;
  placeholder?: string;
};
const MAX_FILES = 5,
  MAX_TOTAL = 25 * 1024 * 1024,
  MAX_ONE = 16 * 1024 * 1024;

function readFile(file: File) {
  return new Promise<CustomerAttachment>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({ fileName: file.name, data: String(reader.result) });
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function MessageComposer({
  onSend,
  disabled = false,
  placeholder = "Write a message…",
}: Props) {
  const [body, setBody] = useState(""),
    [files, setFiles] = useState<File[]>([]),
    [recording, setRecording] = useState(false),
    [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null),
    recorder = useRef<MediaRecorder | null>(null),
    chunks = useRef<Blob[]>([]);
  const addFiles = (incoming: FileList | File[] | null) => {
    if (!incoming) return;
    const next = [...files, ...Array.from(incoming)];
    if (next.length > MAX_FILES) {
      setError("Choose no more than five files.");
      return;
    }
    if (
      next.some(f => f.size > MAX_ONE) ||
      next.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL
    ) {
      setError(
        "Each file must be at most 16 MiB and all files together at most 25 MiB."
      );
      return;
    }
    setError("");
    setFiles(next);
  };
  const toggleRecording = async () => {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Voice recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : undefined,
      });
      recorder.current = rec;
      chunks.current = [];
      rec.ondataavailable = e => {
        if (e.data.size) chunks.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunks.current, {
          type: rec.mimeType || "audio/webm",
        });
        const file = new File([blob], `voice-message-${Date.now()}.webm`, {
          type: blob.type,
        });
        addFiles([file]);
        setRecording(false);
      };
      rec.start();
      setRecording(true);
      setError("");
    } catch {
      setError("Microphone access was not granted.");
    }
  };
  const submit = async () => {
    if (disabled || busy || (!body.trim() && !files.length)) return;
    setBusy(true);
    setError("");
    try {
      await onSend({
        body: body.trim(),
        attachments: await Promise.all(files.map(readFile)),
      });
      setBody("");
      setFiles([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Message could not be sent.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="border-t border-line bg-[#0b0b0b] p-3 sm:p-4">
      {files.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {files.map((f, i) => (
            <span
              key={`${f.name}-${i}`}
              className="inline-flex max-w-full items-center gap-2 rounded-lg border border-line bg-raised px-2 py-1 text-xs text-fg-muted"
            >
              {f.name}{" "}
              <button
                aria-label={`Remove ${f.name}`}
                onClick={() => setFiles(files.filter((_, n) => n !== i))}
              >
                <X size={14} />
              </button>
            </span>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="mb-2 text-xs text-red-400">
          {error}
        </p>
      )}
      <div className="flex items-end gap-2">
        <input
          ref={picker}
          type="file"
          multiple
          accept="image/*,video/*,audio/*"
          className="hidden"
          onChange={e => {
            addFiles(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
        <button
          type="button"
          disabled={disabled || busy || files.length >= MAX_FILES}
          onClick={() => picker.current?.click()}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line text-fg-muted hover:border-brand hover:text-fg disabled:opacity-40"
          aria-label="Attach photo, video, or audio"
        >
          <Paperclip size={17} />
        </button>
        <button
          type="button"
          disabled={disabled || busy}
          onClick={toggleRecording}
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line text-fg-muted hover:border-brand hover:text-fg disabled:opacity-40 ${recording ? "text-brand" : ""}`}
          aria-label={recording ? "Stop recording" : "Record voice message"}
        >
          {recording ? <Square size={16} /> : <Mic size={17} />}
        </button>
        <textarea
          value={body}
          onChange={e => setBody(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          rows={1}
          disabled={disabled || busy}
          placeholder={recording ? "Recording voice message…" : placeholder}
          className="max-h-32 min-h-10 flex-1 resize-y rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-fg placeholder:text-fg-muted focus:border-brand focus:outline-none disabled:opacity-50"
        />
        <button
          type="button"
          disabled={disabled || busy || (!body.trim() && !files.length)}
          onClick={() => void submit()}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand text-white hover:bg-brand-soft disabled:opacity-40"
          aria-label="Send message"
        >
          {busy ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          ) : (
            <Send size={17} />
          )}
        </button>
      </div>
      <p className="mt-2 pl-1 text-[10px] text-fg-muted">
        Up to 5 files · 25 MiB total · photos, video, audio · Shift+Enter for a
        new line
      </p>
    </div>
  );
}

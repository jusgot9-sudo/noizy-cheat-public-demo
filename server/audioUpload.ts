export const MAX_STORE_AUDIO_BYTES = 5 * 1024 * 1024;
export const MAX_STORE_AUDIO_DATA_URL_LENGTH = 7_100_000;

export type StoreAudioFile = {
  mime: "audio/mpeg" | "audio/wav" | "audio/ogg";
  ext: "mp3" | "wav" | "ogg";
  buffer: Buffer;
};

export function parseStoreAudioDataUrl(data: string): StoreAudioFile | null {
  if (data.length > MAX_STORE_AUDIO_DATA_URL_LENGTH) return null;
  const match = /^data:(audio\/(?:mpeg|wav|ogg));base64,([A-Za-z0-9+/=]+)$/.exec(data);
  if (!match) return null;

  const mime = match[1] as StoreAudioFile["mime"];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > MAX_STORE_AUDIO_BYTES) return null;

  if (mime === "audio/mpeg") {
    const hasId3 = buffer.length >= 3 && buffer.toString("ascii", 0, 3) === "ID3";
    const hasMpegFrame = buffer.length >= 2 && buffer[0] === 0xff && (buffer[1]! & 0xe0) === 0xe0;
    return hasId3 || hasMpegFrame ? { mime, ext: "mp3", buffer } : null;
  }
  if (mime === "audio/wav" && buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WAVE") {
    return { mime, ext: "wav", buffer };
  }
  if (mime === "audio/ogg" && buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "OggS") {
    return { mime, ext: "ogg", buffer };
  }
  return null;
}

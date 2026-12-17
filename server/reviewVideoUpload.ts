export const MAX_REVIEW_VIDEO_BYTES = 24 * 1024 * 1024;
export const MAX_REVIEW_VIDEO_DATA_URL_LENGTH = 33_555_000;

export type ReviewVideoFile = {
  mime: "video/mp4" | "video/webm";
  ext: "mp4" | "webm";
  buffer: Buffer;
};

export function parseReviewVideoDataUrl(data: string): ReviewVideoFile | null {
  if (data.length > MAX_REVIEW_VIDEO_DATA_URL_LENGTH) return null;
  const match = /^data:(video\/(?:mp4|webm));base64,([A-Za-z0-9+/=]+)$/.exec(data);
  if (!match) return null;

  const mime = match[1] as ReviewVideoFile["mime"];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > MAX_REVIEW_VIDEO_BYTES) return null;

  if (mime === "video/mp4" && buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp") {
    return { mime, ext: "mp4", buffer };
  }
  if (mime === "video/webm" && buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    return { mime, ext: "webm", buffer };
  }
  return null;
}

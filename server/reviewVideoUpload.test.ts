import { describe, expect, it } from "vitest";
import { MAX_REVIEW_VIDEO_BYTES, parseReviewVideoDataUrl } from "./reviewVideoUpload";

function dataUrl(mime: string, bytes: Buffer) {
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

describe("parseReviewVideoDataUrl", () => {
  it("accepts MP4 data with an ftyp file signature", () => {
    const bytes = Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    expect(parseReviewVideoDataUrl(dataUrl("video/mp4", bytes))).toMatchObject({ mime: "video/mp4", ext: "mp4" });
  });

  it("accepts WebM data with the EBML file signature", () => {
    const bytes = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x93, 0x42, 0x82, 0x88]);
    expect(parseReviewVideoDataUrl(dataUrl("video/webm", bytes))).toMatchObject({ mime: "video/webm", ext: "webm" });
  });

  it("rejects unsupported MIME types and MIME/signature mismatches", () => {
    const bytes = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x93, 0x42, 0x82, 0x88]);
    expect(parseReviewVideoDataUrl(dataUrl("video/ogg", bytes))).toBeNull();
    expect(parseReviewVideoDataUrl(dataUrl("video/mp4", bytes))).toBeNull();
  });

  it("rejects malformed data URLs and invalid signatures", () => {
    expect(parseReviewVideoDataUrl("https://example.com/review.mp4")).toBeNull();
    expect(parseReviewVideoDataUrl("data:video/mp4;base64,not-base64!")).toBeNull();
    expect(parseReviewVideoDataUrl(dataUrl("video/webm", Buffer.from("plain text")))).toBeNull();
  });

  it("enforces the 24 MB binary limit and encoded size bound", () => {
    const tooLarge = Buffer.alloc(MAX_REVIEW_VIDEO_BYTES + 1);
    tooLarge.write("ftyp", 4, "ascii");
    expect(parseReviewVideoDataUrl(dataUrl("video/mp4", tooLarge))).toBeNull();
    expect(parseReviewVideoDataUrl("x".repeat(33_555_001))).toBeNull();
  });
});

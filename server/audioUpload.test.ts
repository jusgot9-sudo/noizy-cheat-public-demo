import { describe, expect, it } from "vitest";
import { MAX_STORE_AUDIO_BYTES, parseStoreAudioDataUrl } from "./audioUpload";

function dataUrl(mime: string, bytes: Buffer) {
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

describe("parseStoreAudioDataUrl", () => {
  it("accepts valid MP3, WAV, and OGG signatures", () => {
    expect(parseStoreAudioDataUrl(dataUrl("audio/mpeg", Buffer.from("ID3sample")))).toMatchObject({ ext: "mp3" });
    expect(parseStoreAudioDataUrl(dataUrl("audio/wav", Buffer.from("RIFF0000WAVEfmt ")))).toMatchObject({ ext: "wav" });
    expect(parseStoreAudioDataUrl(dataUrl("audio/ogg", Buffer.from("OggSsample")))).toMatchObject({ ext: "ogg" });
  });

  it("rejects invalid signatures and mismatched media types", () => {
    expect(parseStoreAudioDataUrl(dataUrl("audio/mpeg", Buffer.from("not audio")))).toBeNull();
    expect(parseStoreAudioDataUrl(dataUrl("audio/wav", Buffer.from("OggSsample")))).toBeNull();
    expect(parseStoreAudioDataUrl(dataUrl("audio/mp4", Buffer.from("ftyp")))).toBeNull();
  });

  it("rejects malformed data URLs and oversized files", () => {
    expect(parseStoreAudioDataUrl("https://example.invalid/audio.mp3")).toBeNull();
    expect(parseStoreAudioDataUrl("data:audio/mpeg;base64,***")).toBeNull();
    const tooLarge = Buffer.alloc(MAX_STORE_AUDIO_BYTES + 1);
    tooLarge.write("ID3", 0, "ascii");
    expect(parseStoreAudioDataUrl(dataUrl("audio/mpeg", tooLarge))).toBeNull();
    expect(parseStoreAudioDataUrl("x".repeat(7_100_001))).toBeNull();
  });
});

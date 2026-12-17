import { describe, expect, it } from "vitest";
import { resolveReviewVideo } from "./ReviewVideo";

describe("resolveReviewVideo", () => {
  it("converts a YouTube short URL into a privacy-enhanced embed", () => {
    expect(resolveReviewVideo("https://youtu.be/abcDEF_1234?si=share")).toEqual({
      kind: "youtube",
      src: "https://www.youtube-nocookie.com/embed/abcDEF_1234?playsinline=1&rel=0",
    });
  });

  it("accepts direct video URLs with query parameters", () => {
    expect(resolveReviewVideo("https://cdn.example.com/review.mp4?token=abc")).toEqual({
      kind: "file",
      src: "https://cdn.example.com/review.mp4?token=abc",
    });
  });

  it("plays uploaded public MP4 and WebM assets from stable storage paths", () => {
    expect(resolveReviewVideo("/manus-storage/public/reviews/123-abcd.mp4")).toEqual({
      kind: "file",
      src: "/manus-storage/public/reviews/123-abcd.mp4",
    });
    expect(resolveReviewVideo("/manus-storage/public/reviews/123-abcd.webm")).toEqual({
      kind: "file",
      src: "/manus-storage/public/reviews/123-abcd.webm",
    });
  });

  it("rejects private and unsupported storage paths", () => {
    expect(resolveReviewVideo("/manus-storage/private/reviews/secret.mp4")).toBeNull();
    expect(resolveReviewVideo("/manus-storage/public/reviews/readme.txt")).toBeNull();
  });

  it("returns null for blank or non-HTTPS URLs", () => {
    expect(resolveReviewVideo("  ")).toBeNull();
    expect(resolveReviewVideo("http://cdn.example.com/review.mp4")).toBeNull();
    expect(resolveReviewVideo("javascript:alert(1)")).toBeNull();
  });
});

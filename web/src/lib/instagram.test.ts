import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { parseInstagramInput } = await import("./instagram");

describe("parseInstagramInput", () => {
  it.each([
    ["maganginfo_", "maganginfo_"],
    ["@MaganGinfo_", "maganginfo_"],
    ["https://www.instagram.com/maganginfo_/", "maganginfo_"],
    ["instagram.com/maganginfo_?igsh=abc123", "maganginfo_"],
    ["https://instagram.com/info.loker.jatim/reels/", "info.loker.jatim"],
  ])("profile %s", (input, username) => {
    expect(parseInstagramInput(input)).toEqual({ kind: "profile", username });
  });

  it("recognises post and reel links", () => {
    expect(parseInstagramInput("https://www.instagram.com/p/DgSGO2wFMR9/?img_index=1")).toEqual({
      kind: "post",
      url: "https://www.instagram.com/p/DgSGO2wFMR9/",
    });
    expect(parseInstagramInput("instagram.com/reel/AbC123")).toMatchObject({ kind: "post" });
  });

  it.each([
    "",
    "bad username!",
    "https://www.instagram.com/explore/",
    "https://www.instagram.com/",
  ])("rejects %j", (input) => expect(parseInstagramInput(input).kind).toBe("invalid"));
});

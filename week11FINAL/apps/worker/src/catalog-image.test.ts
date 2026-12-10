import { describe, expect, it } from "vitest";
import { resolveTcgDexCardImage, tcgDexImageUrl } from "./catalog-image";

describe("catalog image matching", () => {
  it("only creates upstream URLs for valid TCGdex image paths", () => {
    expect(tcgDexImageUrl("/api/images/tcgdex/ja/SV/SV2a/205/high.webp"))
      .toBe("https://assets.tcgdex.net/ja/SV/SV2a/205/high.webp");
    expect(tcgDexImageUrl("/api/images/tcgdex/ja/SV/../205/high.webp")).toBeNull();
    expect(tcgDexImageUrl("/api/images/tcgdex/ja/SV/SV2a/205/low.webp")).toBeNull();
  });

  it("uses localized card art when the original set has none", () => {
    expect(resolveTcgDexCardImage(null, "https://assets.tcgdex.net/zh-tw/SV/SV9a/022"))
      .toBe("https://assets.tcgdex.net/zh-tw/SV/SV9a/022");
    expect(resolveTcgDexCardImage("https://assets.tcgdex.net/ja/SV/SV9a/022", null))
      .toBe("https://assets.tcgdex.net/ja/SV/SV9a/022");
  });
});

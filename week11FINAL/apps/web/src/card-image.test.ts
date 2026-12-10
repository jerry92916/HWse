import { describe, expect, it } from "vitest";
import { getCardImageUrl } from "./card-image";

describe("card image URLs", () => {
  it("uses the Worker image route for TCGdex images", () => {
    expect(getCardImageUrl("https://assets.tcgdex.net/ja/SV/SV2a/205", "https://cards.example"))
      .toBe("https://cards.example/api/images/tcgdex/ja/SV/SV2a/205/high.webp");
    expect(getCardImageUrl("https://assets.tcgdex.net/ja/SV/SV2a/205/high.webp", ""))
      .toBe("/api/images/tcgdex/ja/SV/SV2a/205/high.webp");
  });

  it("does not proxy URLs outside the TCGdex asset host", () => {
    expect(getCardImageUrl("https://images.example/card.jpg", "https://cards.example"))
      .toBe("https://images.example/card.jpg");
    expect(getCardImageUrl("http://assets.tcgdex.net/ja/SV/SV2a/205", ""))
      .toBe("http://assets.tcgdex.net/ja/SV/SV2a/205");
  });
});

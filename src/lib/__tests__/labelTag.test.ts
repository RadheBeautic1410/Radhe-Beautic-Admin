import { describe, expect, it } from "vitest";
import { buildLabelTag, isValidSupplierCode, priceDigits } from "@/src/lib/labelTag";

describe("label tag", () => {
  it("joins the supplier code and (price + 100) / 10", () => {
    expect(buildLabelTag("1245", "700")).toBe("124580");
  });

  it("rounds the price down", () => {
    expect(buildLabelTag("1245", "695")).toBe("124579");
  });

  it("uses 3 digits once price + 100 reaches 1000", () => {
    expect(buildLabelTag("1245", "1250")).toBe("1245135");
    expect(buildLabelTag("1245", "900")).toBe("1245100");
  });

  it("prints 2 digits for small prices", () => {
    expect(buildLabelTag("1245", "85")).toBe("124518");
    expect(priceDigits(10)).toBe("11");
  });

  it("accepts numbers and stray spaces", () => {
    expect(buildLabelTag(" 1245 ", 700)).toBe("124580");
    expect(buildLabelTag("1245", " 700 ")).toBe("124580");
  });

  it("gives no tag without a usable price", () => {
    for (const p of [undefined, null, "", "0", "5", "abc", "-700"]) {
      expect(buildLabelTag("1245", p)).toBeNull();
    }
  });

  it("gives no tag without a valid 4-digit supplier code", () => {
    for (const c of [undefined, null, "", "124", "12345", "12a4"]) {
      expect(buildLabelTag(c, "700")).toBeNull();
    }
    expect(isValidSupplierCode("0042")).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { buildLabelTag, isValidSupplierCode, priceDigits } from "@/src/lib/labelTag";

describe("label tag", () => {
  it("joins the supplier code and price / 10", () => {
    expect(buildLabelTag("1245", "700")).toBe("124570");
  });

  it("rounds the price down", () => {
    expect(buildLabelTag("1245", "695")).toBe("124569");
  });

  it("keeps 3 digits for prices of 1000 and up", () => {
    expect(buildLabelTag("1245", "1250")).toBe("1245125");
  });

  it("pads small prices to 2 digits", () => {
    expect(buildLabelTag("1245", "85")).toBe("124508");
    expect(priceDigits(10)).toBe("01");
  });

  it("accepts numbers and stray spaces", () => {
    expect(buildLabelTag(" 1245 ", 700)).toBe("124570");
    expect(buildLabelTag("1245", " 700 ")).toBe("124570");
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

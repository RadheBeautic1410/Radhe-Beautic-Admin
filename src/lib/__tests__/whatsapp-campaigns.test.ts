import { describe, expect, it } from "vitest";
import {
  cleanNumbers,
  isSendingHour,
  isStopRequest,
  normalizeIndianMobile,
  numbersFromTable,
  offersPer24Hours,
  sendOutcome,
} from "@/src/lib/whatsapp-campaigns";

describe("numbers", () => {
  it("accepts the usual ways of writing an Indian mobile", () => {
    for (const raw of ["9876543210", "+91 98765 43210", "09876543210", "919876543210", "0091-9876543210"]) {
      expect(normalizeIndianMobile(raw)).toBe("+919876543210");
    }
    for (const raw of ["", "12345", "5876543210", "+1 415 555 2671", null]) expect(normalizeIndianMobile(raw)).toBeNull();
  });

  it("reads only the phone column when the sheet has a heading", () => {
    const table = [
      ["Customer list"],
      ["Name", "Mobile No", "Order number"],
      ["Asha", "9876543210", "7777777777"],
      ["Ben", "98765 43211 / 98765 43212", ""],
      ["Chi", "wrong", ""],
      ["Dee", "", ""],
    ];
    expect(numbersFromTable(table)).toEqual(["9876543210", "98765 43211", "98765 43212", "wrong"]);
  });

  it("finds numbers anywhere when there is no heading", () => {
    expect(numbersFromTable([["Asha", "9876543210", "380001"], ["Ben", "9.87654E+09"]])).toEqual([
      "9876543210",
      "9.87654E+09",
    ]);
  });

  it("counts duplicates and invalid numbers", () => {
    expect(cleanNumbers(["9876543210", "+919876543210", "123", "9.87654E+09"])).toEqual({
      phones: ["+919876543210"],
      duplicates: 1,
      invalid: 2,
    });
  });
});

describe("limits", () => {
  it("leaves part of Meta's limit for order messages", () => {
    expect(offersPer24Hours("TIER_2K")).toBe(1500);
    expect(offersPer24Hours("TIER_250")).toBe(187);
    expect(offersPer24Hours(null)).toBe(187);
  });

  it("sends from 9 am to 8 pm India time", () => {
    expect(isSendingHour(new Date("2026-12-18T03:29:00Z"))).toBe(false); // 8:59 am
    expect(isSendingHour(new Date("2026-12-18T03:30:00Z"))).toBe(true);
    expect(isSendingHour(new Date("2026-12-18T14:29:00Z"))).toBe(true);
    expect(isSendingHour(new Date("2026-12-18T14:30:00Z"))).toBe(false); // 8 pm
  });
});

describe("sendOutcome", () => {
  it("retries only what Meta clearly did not send", () => {
    expect(sendOutcome({ success: true })).toBe("sent");
    expect(sendOutcome({ success: false, unclear: true })).toBe("unknown");
    expect(sendOutcome({ success: false, errorCode: 130429 })).toBe("retry");
    expect(sendOutcome({ success: false, errorCode: 132015 })).toBe("stopAll");
    expect(sendOutcome({ success: false, skipped: true })).toBe("stopAll");
    expect(sendOutcome({ success: false, errorCode: 131050 })).toBe("optedOut");
    expect(sendOutcome({ success: false, errorCode: 131026 })).toBe("failed");
  });
});

it("recognises a request to stop offers", () => {
  for (const text of ["Stop offers", " STOP ", "unsubscribe."]) expect(isStopRequest(text)).toBe(true);
  for (const text of ["", "Is the shop open? Don't stop", "stop my order"]) expect(isStopRequest(text)).toBe(false);
});

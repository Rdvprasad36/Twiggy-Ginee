import { describe, it, expect } from "vitest";
import { evaluatePlaceOrderGate, isClearAffirmative } from "@/agent/gate";

describe("Genie confirmation gate", () => {
  it("recognizes clear affirmative replies and rejects ambiguous/negative ones", () => {
    expect(isClearAffirmative("yes")).toBe(true);
    expect(isClearAffirmative("Yes, go ahead!")).toBe(true);
    expect(isClearAffirmative("confirm")).toBe(true);
    expect(isClearAffirmative("haan")).toBe(true);
    expect(isClearAffirmative("no wait")).toBe(false);
    expect(isClearAffirmative("yes but change the paneer")).toBe(false);
    expect(isClearAffirmative("maybe")).toBe(false);
  });

  it("blocks place_order when no preview exists", () => {
    const res = evaluatePlaceOrderGate(
      { currentTurn: 2, pendingConfirmationId: null, pendingTurn: null, pendingTotal: null, highValueAcked: false },
      "yes"
    );
    expect(res.allowed).toBe(false);
  });

  it("blocks place_order in the same turn as preview_order", () => {
    const res = evaluatePlaceOrderGate(
      { currentTurn: 2, pendingConfirmationId: "cfm_123", pendingTurn: 2, pendingTotal: 300, highValueAcked: true },
      "yes"
    );
    expect(res.allowed).toBe(false);
  });

  it("allows place_order on next turn after clear yes (<= 2000)", () => {
    const res = evaluatePlaceOrderGate(
      { currentTurn: 3, pendingConfirmationId: "cfm_123", pendingTurn: 2, pendingTotal: 300, highValueAcked: true },
      "yes"
    );
    expect(res.allowed).toBe(true);
  });

  it("requires second confirmation above Rs 2000", () => {
    const first = evaluatePlaceOrderGate(
      { currentTurn: 3, pendingConfirmationId: "cfm_123", pendingTurn: 2, pendingTotal: 2500, highValueAcked: false },
      "yes"
    );
    expect(first.allowed).toBe(false);
    expect(first.requiresSecondYes).toBe(true);

    const second = evaluatePlaceOrderGate(
      { currentTurn: 4, pendingConfirmationId: "cfm_123", pendingTurn: 2, pendingTotal: 2500, highValueAcked: true },
      "yes"
    );
    expect(second.allowed).toBe(true);
  });
});

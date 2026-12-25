/**
 * Deterministic confirmation gate for Genie agent.
 * `place_order` is ONLY allowed when:
 *   1. `preview_order` happened in an earlier turn (pendingTurn < currentTurn)
 *   2. The newest user message is a clear affirmative ("yes", "confirm", etc.) OR explicit confirm action
 *   3. If the order total is > Rs 2000, a second affirmative after the high-value warning is required.
 */

const AFFIRMATIVE_RE =
  /^\s*(yes|yep|yeah|yup|ok|okay|sure|confirm|confirmed|go ahead|place it|place order|place the order|do it|proceed|haan|ha|ji|bilkul|confirm order|confirm\s+above\s+2000)(?:[\s,]+(?:yes|please|go ahead|place it|place order|place the order|proceed|confirm|do it))?[.!?\s]*$/i;

const NEGATIVE_RE =
  /\b(no|nope|cancel|stop|wait|hold|change|swap|remove|add|instead|don't|dont|nahi|mat)\b/i;

export function isClearAffirmative(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return false;
  if (NEGATIVE_RE.test(cleaned)) return false;
  return AFFIRMATIVE_RE.test(cleaned);
}

export interface GateState {
  currentTurn: number;
  pendingConfirmationId: string | null;
  pendingTurn: number | null;
  pendingTotal: number | null;
  highValueAcked: boolean;
}

export interface GateDecision {
  allowed: boolean;
  requiresSecondYes?: boolean;
  reason?: string;
}

export function evaluatePlaceOrderGate(
  state: GateState,
  newestUserText: string,
  explicitConfirmAction = false
): GateDecision {
  if (!state.pendingConfirmationId || state.pendingTurn == null) {
    return {
      allowed: false,
      reason:
        "No active preview_order confirmation exists. Show the order preview first and ask the user to confirm.",
    };
  }

  // Must come from an earlier turn so the user actually saw the preview
  if (!explicitConfirmAction && state.pendingTurn >= state.currentTurn) {
    return {
      allowed: false,
      reason:
        "preview_order was called in this same turn. Stop and show the preview to the user, then wait for their confirmation in the next turn.",
    };
  }

  if (!explicitConfirmAction && !isClearAffirmative(newestUserText)) {
    return {
      allowed: false,
      reason:
        "The user's latest message is not a clear confirmation. Ask the user to reply 'yes' or click Confirm to place the order.",
    };
  }

  if (state.pendingTotal != null && state.pendingTotal > 2000 && !state.highValueAcked) {
    return {
      allowed: false,
      requiresSecondYes: true,
      reason: `Order total Rs ${state.pendingTotal} is above Rs 2000. Ask for an explicit second confirmation before placing the order.`,
    };
  }

  return { allowed: true };
}

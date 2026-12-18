export type DecisionState = "approved" | "pending" | "declined" | "error";

export interface Decision {
  title: string;
  message: string;
  nextStep: string;
  tone: "ok" | "wait" | "bad";
}

export const decisions: Record<DecisionState, Decision> = {
  approved: {
    title: "Credit approved",
    message:
      "Nedbank approved the loan and your order is placed. CSMS now orders from the suppliers and pays them within 24 hours of receiving funds.",
    nextStep: "We email every state change. Open the order to see the supplier, delivery and payment timeline.",
    tone: "ok",
  },
  pending: {
    title: "Your credit check is still open",
    message: "We could not finish the bank profile check yet. Your order is saved and nothing has been charged.",
    nextStep: "Check the mobile number on your Nedbank profile, then try again. A consultant can also help with the reference below.",
    tone: "wait",
  },
  declined: {
    title: "Nedbank could not approve this application",
    message:
      "The credit decision belongs to Nedbank. This application did not meet its criteria, so no loan was created and no supplier was paid.",
    nextStep:
      "You can try a smaller basket or a different term, or contact support to understand the decision. A decline here is not a credit record by itself.",
    tone: "bad",
  },
  error: {
    title: "Something went wrong after checkout",
    message:
      "The order is saved, but the credit step did not finish cleanly. We did not retry the lender automatically, because that could create a second loan.",
    nextStep: "Open the order to see its latest state before trying again. Send the reference below to support if the state looks wrong.",
    tone: "bad",
  },
};

export const isDecisionState = (value: string): value is DecisionState => value in decisions;

export const pendingReason = (reason: string | null): string => {
  if (reason === "bank_record") return "Nedbank could not find a bank profile for this mobile number.";
  if (reason === "mobile") return "The mobile number did not match the Nedbank profile.";
  return "The bank profile check did not complete.";
};

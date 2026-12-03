export const ROOT_CAUSES = {
  EXPIRED_CARD: {title:"Expired card", explanation:"Stripe reported an expired card.", steps:["Review the recorded decline code.", "Ask the customer to update their payment method."]},
  GENERIC_DECLINE: {title:"Issuer decline", explanation:"Stripe reported an unspecified issuer decline.", steps:["Review the Stripe events.", "Ask the customer to contact their issuer or choose another payment method."]},
  CARD_DECLINED: {title:"Card declined", explanation:"Stripe reported a card decline.", steps:["Inspect the decline code and event timeline.", "Do not retry without confirming the payment outcome."]},
  PROCESSING_ERROR: {title:"Processing error", explanation:"Stripe reported a payment processing error.", steps:["Inspect the provider event timeline.", "Verify the payment outcome before retrying."]},
  INCORRECT_CVC: {title:"Security code verification", explanation:"Stripe reported incorrect CVC.", steps:["Ask the customer to verify their payment details through the payment provider."]},
  GATEWAY_TIMEOUT: {
    title: "Gateway timeout",
    explanation: "The payment gateway did not respond within the expected time.",
    steps: ["Check gateway status and request latency.", "Confirm whether the gateway later settled this transaction.", "Retry only after verifying that no debit occurred."]
  },
  INSUFFICIENT_FUNDS: {
    title: "Insufficient funds",
    explanation: "The available balance reported by the issuer was insufficient.",
    steps: ["Confirm the issuer response code.", "Do not retry automatically without customer confirmation."]
  },
  DUPLICATE_REQUEST: {
    title: "Duplicate request",
    explanation: "Multiple requests share the same transaction reference.",
    steps: ["Compare idempotency keys and request timestamps.", "Check for a later successful or settled attempt.", "Prevent another retry until the duplicate is reconciled."]
  },
  NETWORK_ERROR: {
    title: "Network error",
    explanation: "Communication between payment services was interrupted.",
    steps: ["Inspect service connectivity and gateway logs.", "Check whether the payment outcome is known before retrying."]
  },
  AUTHENTICATION_FAILED: {
    title: "Authentication failed",
    explanation: "Payment authentication did not complete successfully.",
    steps: ["Review the authentication response and challenge result.", "Ask the customer to retry with their issuer if appropriate."]
  }
};

export function analyzeRootCauses(transactions) {
  const groups = new Map();
  for (const transaction of transactions.filter((item) => item.status === "failed")) {
    const code = transaction.errorCode || "UNKNOWN_ERROR";
    const group = groups.get(code) || {
      code,
      title: ROOT_CAUSES[code]?.title || (transaction.providerId && transaction.errorCode ? code.replaceAll("_", " ") : "Unknown — Further investigation required"),
      explanation: ROOT_CAUSES[code]?.explanation || transaction.failureReason || "No supported failure details were recorded.",
      count: 0,
      amount: 0
    };
    group.count += 1;
    group.amount += Number(transaction.amount) || 0;
    groups.set(code, group);
  }
  return [...groups.values()].sort((left, right) => right.count - left.count || right.amount - left.amount);
}

export function scopeRootCausesToSelection(transactions, selectedRecord) {
  if (!selectedRecord) return transactions;
  if (selectedRecord.status !== "failed") return [];
  return transactions.filter((record) =>
    record.status === "failed" && record._id === selectedRecord._id
  );
}

export function getInvestigationStatusLabel(record) {
  if (record?.investigation?.status) {
    const status = record.investigation.status;
    return status.charAt(0).toUpperCase() + status.slice(1);
  }
  return record ? "Not started" : "Not applicable";
}

export function resolutionSteps(errorCode) {
  return ROOT_CAUSES[errorCode]?.steps || ["Review the related events and gateway logs.", "Gather more evidence before assigning a root cause or retrying the payment."];
}

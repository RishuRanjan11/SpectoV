export const MAX_INTENT_REQUEST_LENGTH = 500;

export function isIntentRequestLengthValid(value) {
  return typeof value === "string" && value.trim().length <= MAX_INTENT_REQUEST_LENGTH;
}

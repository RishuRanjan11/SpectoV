const DEFAULT_COUNT = 500;
const MAX_COUNT = 500;

export function scenarioForRoll(roll) {
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) {
    throw new Error('Random outcome roll must be between 0 and 1.');
  }

  if (roll < 0.5) return 'successful';
  if (roll < 0.75) return 'failed';
  if (roll < 0.9) return 'pending';
  return 'refunded';
}

export function parseSeedOptions(args) {
  let count = DEFAULT_COUNT;
  let countProvided = false;
  let confirmTest = false;

  for (const arg of args) {
    if (arg === '--confirm-test') {
      if (confirmTest) {
        throw new Error('Pass --confirm-test only once.');
      }

      confirmTest = true;
      continue;
    }

    if (arg.startsWith('--count=')) {
      if (countProvided) {
        throw new Error('Pass --count only once.');
      }

      const value = arg.slice('--count='.length);
      if (!/^\d+$/.test(value)) {
        throw new Error('Count must be a positive whole number.');
      }

      count = Number(value);
      if (!Number.isSafeInteger(count) || count < 1 || count > MAX_COUNT) {
        throw new Error('Count must be an integer between 1 and 500.');
      }

      countProvided = true;
      continue;
    }

    throw new Error(`Unknown option: ${arg}`);
  }

  if (!confirmTest) {
    throw new Error(
      'This script creates Stripe Sandbox records. Pass --confirm-test to continue. ' +
      'Usage: node scripts/seedStripe.js --confirm-test [--count=500]'
    );
  }

  return { count };
}

import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { assertTestKey, stripeRequest } from '../src/services/stripe.js';
import { parseSeedOptions, scenarioForRoll } from './seedStripeOptions.js';

config({
  path: fileURLToPath(new URL('../.env', import.meta.url))
});

const { count } = parseSeedOptions(process.argv.slice(2));
const key = process.env.STRIPE_SECRET_KEY;
assertTestKey(key);

const runId = randomUUID();
const request = (path, params, idempotencyKey) =>
  stripeRequest(path, {
    key,
    params,
    method: 'POST',
    idempotencyKey
  });

const pick = list => list[Math.floor(Math.random() * list.length)];

const successes = [
  'pm_card_visa',
  'pm_card_visa_debit',
  'pm_card_mastercard',
  'pm_card_mastercard_debit',
  'pm_card_mastercard_prepaid',
  'pm_card_amex',
  'pm_card_discover',
  'pm_card_diners',
  'pm_card_jcb',
  'pm_card_unionpay'
];

const failures = [
  'pm_card_visa_chargeDeclined',
  'pm_card_visa_chargeDeclinedInsufficientFunds',
  'pm_card_visa_chargeDeclinedLostCard',
  'pm_card_visa_chargeDeclinedStolenCard',
  'pm_card_chargeDeclinedExpiredCard',
  'pm_card_chargeDeclinedIncorrectCvc',
  'pm_card_chargeDeclinedProcessingError',
  'pm_card_visa_chargeDeclinedVelocityLimitExceeded'
];

const expectedCodes = new Set([
  'card_declined',
  'expired_card',
  'incorrect_cvc',
  'processing_error'
]);

function amountInCents() {
  const r = Math.random();
  const [min, max] = r < 0.75
    ? [500, 10000]
    : r < 0.97
      ? [10000, 50000]
      : [50000, 200000];

  return Math.floor(min + Math.random() * (max - min + 1));
}

const totals = {
  successful: 0,
  failed: 0,
  refunded: 0,
  pending: 0,
  unexpected: 0
};

let consecutiveErrors = 0;

console.log(`Creating ${count} Stripe Sandbox payments.`);
console.log(`Batch ID: ${runId}`);
console.log('Random outcomes: 50% successful, 25% failed, 15% pending, 10% refunded.');
console.log('No real money is involved.');

for (let i = 0; i < count; i++) {
  const scenario = scenarioForRoll(Math.random());

  try {
    const params = {
      amount: String(amountInCents()),
      currency: 'usd',
      'automatic_payment_methods[enabled]': 'true',
      'automatic_payment_methods[allow_redirects]': 'never',
      'metadata[webmorph_demo]': 'true',
      'metadata[webmorph_batch]': runId
    };

    if (scenario !== 'pending') {
      params.payment_method = scenario === 'failed'
        ? pick(failures)
        : pick(successes);
      params.confirm = 'true';
    }

    const payment = await request(
      'payment_intents',
      params,
      `${runId}-${i}-payment`
    );

    if (scenario === 'refunded') {
      if (payment.status !== 'succeeded') {
        throw new Error(`Unexpected refund payment status: ${payment.status}`);
      }

      const refund = await request(
        'refunds',
        { payment_intent: payment.id },
        `${runId}-${i}-refund`
      );

      if (refund.status !== 'succeeded') {
        throw new Error(`Unexpected refund status: ${refund.status}`);
      }

      totals.refunded++;
    } else if (scenario === 'successful' && payment.status === 'succeeded') {
      totals.successful++;
    } else if (scenario === 'pending' && payment.status === 'requires_payment_method') {
      totals.pending++;
    } else {
      throw new Error(`Unexpected ${scenario} payment status: ${payment.status}`);
    }

    consecutiveErrors = 0;
  } catch (error) {
    if (scenario === 'failed' && expectedCodes.has(error.stripeCode)) {
      totals.failed++;
      consecutiveErrors = 0;
    } else {
      totals.unexpected++;
      consecutiveErrors++;
      console.error(`Payment ${i + 1} (${scenario}): ${error.message}`);

      if (consecutiveErrors >= 3) {
        console.error('Stopped after three consecutive unexpected errors.');
        break;
      }
    }
  }

  if ((i + 1) % 25 === 0 || i + 1 === count) {
    console.log(`${i + 1}/${count}`, totals);
  }

  await sleep(350);
}

console.log('\n========== FINAL RESULTS ==========');
console.table(totals);
console.log('Check Stripe Dashboard, then refresh WebMorph.');

if (totals.unexpected) {
  process.exitCode = 1;
}

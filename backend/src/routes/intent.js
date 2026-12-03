import { Router } from "express";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { interpretTransactionRequest } from "../services/geminiIntent.js";

const requestLimit = createRateLimiter({ limit: 20 });

function formatInterpretationError(error) {
  const message = error instanceof Error ? error.message : "";
  if (message === "GEMINI_API_KEY is not configured on the backend.") return message;
  return "Gemini could not interpret this request. Please try again.";
}

export function createIntentRouter({
  getSnapshot,
  interpret = interpretTransactionRequest,
  logger = console
} = {}) {
  const router = Router();

  router.post("/interpret", requestLimit, async (request, response, next) => {
    const body = request.body;
    if (!body || typeof body !== "object" || Array.isArray(body)
      || Object.keys(body).some((key) => key !== "request")
      || typeof body.request !== "string"
      || !body.request.trim()
      || body.request.trim().length > 500) {
      return response.status(400).json({ error: "Provide one transaction request of 1–500 characters." });
    }

    let intent;
    try {
      intent = await interpret(body.request.trim());
    } catch (error) {
      logger.error(
        "Gemini interpretation failed:",
        error instanceof Error ? error.message : "Unknown error"
      );
      return response.status(503).json({ error: formatInterpretationError(error) });
    }
    if (!intent || typeof intent !== "object" || typeof intent.unsupported !== "boolean") {
      return response.status(502).json({ error: "Gemini returned an invalid interpretation. Please retry." });
    }
    if (intent.unsupported || !intent.entities?.transactionId) return response.json(intent);
    if (typeof getSnapshot !== "function") {
      return response.status(503).json({ error: "Stripe transaction data is unavailable for transaction lookup." });
    }

    try {
      const snapshot = await getSnapshot();
      if (!Array.isArray(snapshot.transactions)) throw new Error("The Stripe transaction snapshot is invalid.");
      const transaction = snapshot.transactions.find((record) =>
        record.transactionId === intent.entities.transactionId
        || record.providerId === intent.entities.transactionId);
      if (!transaction) {
        return response.json({
          intent: null,
          label: "Needs clarification",
          unsupported: true,
          ambiguous: false,
          clarification: `I could not find ${intent.entities.transactionId} in the loaded Stripe Sandbox records.`,
          entities: {},
          objectives: [],
          analysis: {},
          queryDescription: [],
          matchedTransaction: null
        });
      }
      return response.json({
        ...intent,
        entities: { ...intent.entities, transactionId: transaction.transactionId },
        matchedTransaction: transaction._id
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

export default createIntentRouter;

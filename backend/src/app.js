import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "./middleware/rateLimit.js";
import { createTransactionRouter } from "./routes/transactions.js";
import { createIntentRouter } from "./routes/intent.js";
import { createStripeSyncManager } from "./services/stripeSync.js";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
export const stripeSyncManager = createStripeSyncManager();
const isProduction = process.env.NODE_ENV === "production";
const configuredFrontendOrigin = process.env.FRONTEND_URL;
if (isProduction && !configuredFrontendOrigin) {
  throw new Error("FRONTEND_URL must be set to the deployed frontend origin in production.");
}
const frontendOrigin = configuredFrontendOrigin || "http://localhost:5173";
let frontendUrl;
try {
  frontendUrl = new URL(frontendOrigin);
} catch {
  throw new Error("FRONTEND_URL must be a valid HTTP(S) origin.");
}
if (!["http:", "https:"].includes(frontendUrl.protocol)
  || frontendUrl.origin !== frontendOrigin
  || (isProduction && frontendUrl.protocol !== "https:")) {
  throw new Error("FRONTEND_URL must be an origin (HTTPS in production), without a path.");
}
const allowedOrigins = new Set([frontendOrigin]);
if (!isProduction) {
  for (const port of [5173, 5174]) {
    allowedOrigins.add(`http://localhost:${port}`);
    allowedOrigins.add(`http://127.0.0.1:${port}`);
  }
}

const trustProxyHops = process.env.TRUST_PROXY_HOPS;
if (trustProxyHops !== undefined && trustProxyHops !== "") {
  const hops = Number(trustProxyHops);
  if (!Number.isSafeInteger(hops) || hops < 1) {
    throw new Error("TRUST_PROXY_HOPS must be a positive integer when configured.");
  }
  app.set("trust proxy", hops);
}

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    const error = new Error("This frontend origin is not allowed by the API.");
    error.status = 403;
    return callback(error);
  },
  credentials: false,
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type"]
}));
app.use(express.json({ limit: "4kb" }));
app.use(rateLimit);

app.get("/api/health", (request, response) => {
  if (Object.keys(request.query).length) return response.status(400).json({ error: "The health endpoint does not accept query parameters." });
  response.json(stripeSyncManager.getStatus());
});

app.use("/api/transactions", createTransactionRouter({
  getSnapshot: stripeSyncManager.getSnapshot,
  sync: stripeSyncManager.sync
}));
app.use("/api/intent", createIntentRouter({ getSnapshot: stripeSyncManager.getSnapshot }));
// Serve React frontend in production
if (isProduction) {
  const frontendDist = fileURLToPath(
    new URL("../../frontend/dist/", import.meta.url)
  );

  app.use(express.static(frontendDist));

  app.get("*", (req, res, next) => {
    if (req.path === "/api" || req.path.startsWith("/api/")) {
      return next();
    }

    res.sendFile(path.join(frontendDist, "index.html"));
  });
}

app.use((error, _request, response, _next) => {
  console.error(error);
  response.status(error.status || 500).json({
    error: error.status ? error.message : "The request could not be completed."
  });
});

export default app;

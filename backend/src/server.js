import { config } from "dotenv";
import { fileURLToPath } from "node:url";

config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

const { default: app, stripeSyncManager } = await import("./app.js");

const port = Number(process.env.PORT || 4000);

app.listen(port, () => {
  console.log(`WebMorph API listening on http://localhost:${port}`);
});

if (process.env.STRIPE_SECRET_KEY) {
  stripeSyncManager.start();
} else {
  console.warn("STRIPE_SECRET_KEY is not configured; Stripe Sandbox data is unavailable.");
}

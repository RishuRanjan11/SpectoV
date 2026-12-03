import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const backendSeeder = fileURLToPath(new URL("../backend/scripts/seedStripe.js", import.meta.url));
const result = spawnSync(process.execPath, [backendSeeder, ...process.argv.slice(2)], {
  stdio: "inherit"
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

/**
 * integrationTesting/setup/globalSetup.ts
 *
 * Runs ONCE before all test suites start.
 * Loads .env.test so that SUPABASE_URL and keys are available
 * to every test file without manual imports.
 */
import * as path from "path";
import * as fs   from "fs";

export default async function globalSetup() {
  const envPath = path.resolve(__dirname, "../.env.test");
  if (!fs.existsSync(envPath)) {
    console.warn(
      "\n⚠️  WARNING: integrationTesting/.env.test not found.\n" +
      "   Copy .env.test.example → .env.test and fill in your test Supabase credentials.\n" +
      "   Tests will be SKIPPED (not failed) when credentials are missing.\n",
    );
    return;
  }

  // Parse .env.test into process.env
  const raw = fs.readFileSync(envPath, "utf-8");
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !process.env[key]) process.env[key] = val;
  }

  console.log("✅  Integration test env loaded from .env.test");
}

import "./config/sentry.js";
import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";

try {
  await connectDatabase();
} catch {
  console.warn("Starting API without a database connection. Database features will be unavailable.");
}

app.listen(env.port, () => {
  console.info(`CREDENZA backend listening on port ${env.port}.`);
});

import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: [".env.local", ".env"], quiet: true });

// Neon needs a direct (not pooled) connection for migrations.
const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;

export default defineConfig({
  dialect: "postgresql",
  out: "./drizzle",
  schema: ["./src/db/auth-schema.ts", "./src/db/schema.ts"],
  ...(url === undefined ? {} : { dbCredentials: { url } }),
});

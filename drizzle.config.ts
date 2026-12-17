import { defineConfig } from "drizzle-kit";

export default defineConfig({ dialect: "postgresql", schema: "./src/booking/schema.ts", out: "./drizzle" });

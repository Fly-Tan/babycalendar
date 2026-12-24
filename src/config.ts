import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { isValidTimeZone } from "./timezone.js";

const EnvSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  TELEGRAM_CHAT_ID: z.string().min(1),
  TIMEZONE: z
    .string()
    .default("Asia/Kuala_Lumpur")
    .refine(isValidTimeZone, "TIMEZONE must be an IANA name like Asia/Kuala_Lumpur (not UTC+8)"),
  NOTIFICATION_HOUR: z.coerce.number().int().min(0).max(23).default(9),
  NOTIFICATION_MINUTE: z.coerce.number().int().min(0).max(59).default(0),
  GOOGLE_CALENDAR_ID: z.string().default("primary"),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_REFRESH_TOKEN: z.string().min(1),
});

export type Config = z.infer<typeof EnvSchema>;

export function loadConfig(): Config {
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, "utf-8");
    for (const line of envContent.split("\n")) {
      const [key, ...valueParts] = line.split("=");
      if (key && !process.env[key.trim()]) {
        process.env[key.trim()] = valueParts.join("=").trim();
      }
    }
  }
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("❌ Invalid config:", parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
}
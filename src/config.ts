import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { isValidTimeZone } from "./timezone.js";

export const DEFAULT_TIMEZONE = "Asia/Kuala_Lumpur";

/** Normalize empty, whitespace-padded, quoted, or UTC+8-style values to a valid IANA name. */
export function normalizeTimeZone(raw?: string): string {
  let tz = (raw ?? "").trim().replace(/^["']|["']$/g, "").trim();
  if (!tz) return DEFAULT_TIMEZONE;

  const aliases: Record<string, string> = {
    "UTC+8": DEFAULT_TIMEZONE,
    "GMT+8": DEFAULT_TIMEZONE,
    "UTC+08": DEFAULT_TIMEZONE,
    "GMT+08": DEFAULT_TIMEZONE,
    "UTC+08:00": DEFAULT_TIMEZONE,
    "GMT+08:00": DEFAULT_TIMEZONE,
    "+08:00": DEFAULT_TIMEZONE,
    "Asia/Kuala_Lumpur": DEFAULT_TIMEZONE,
  };
  tz = aliases[tz] ?? tz;

  if (!isValidTimeZone(tz)) {
    console.warn(`⚠️ Invalid TIMEZONE "${tz}" — using ${DEFAULT_TIMEZONE} instead. Set an IANA name like Asia/Kuala_Lumpur.`);
    return DEFAULT_TIMEZONE;
  }
  return tz;
}

const EnvSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  TELEGRAM_CHAT_ID: z.string().min(1),
  TIMEZONE: z
    .string()
    .default(DEFAULT_TIMEZONE)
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
  process.env.TIMEZONE = normalizeTimeZone(process.env.TIMEZONE);
  const calendarId = (process.env.GOOGLE_CALENDAR_ID ?? "").trim();
  process.env.GOOGLE_CALENDAR_ID = calendarId || "primary";

  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("❌ Invalid config:", parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
}
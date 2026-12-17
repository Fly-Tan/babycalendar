import TelegramBot from "node-telegram-bot-api";
import { CalendarClient } from "../calendar/client.js";
import { BotHandlers } from "./handlers.js";
import { loadConfig } from "../config.js";

export class TelegramBotApp {
  private bot: TelegramBot;
  private calendar: CalendarClient;
  private handlers: BotHandlers;
  private config: ReturnType<typeof loadConfig>;

  constructor() {
    this.config = loadConfig();
    this.bot = new TelegramBot(this.config.TELEGRAM_BOT_TOKEN, { polling: true });
    this.calendar = new CalendarClient(this.config.GOOGLE_CALENDAR_ID);
    this.handlers = new BotHandlers(this.bot, this.calendar);
    this.setupErrorHandling();
  }

  private setupErrorHandling(): void {
    this.bot.on("polling_error", (err: Error) => console.error("Polling error:", err));
    process.on("SIGINT", () => this.shutdown());
    process.on("SIGTERM", () => this.shutdown());
  }

  async start(): Promise<void> {
    console.log("🤖 Calendar Notifications Bot starting...");
    console.log(`⏰ Daily notification: ${this.config.NOTIFICATION_HOUR}:${this.config.NOTIFICATION_MINUTE.toString().padStart(2, "0")} ${this.config.TIMEZONE}`);
    console.log(`📅 Calendar: ${this.config.GOOGLE_CALENDAR_ID}`);
    
    // Test connection
    try {
      await this.calendar.getCalendars();
      console.log("✅ Google Calendar connected (direct API)");
    } catch (e: any) {
      console.warn("⚠️ Calendar connection failed:", e.message);
    }

    console.log("✅ Bot is running! Press Ctrl+C to stop.");
  }

  async shutdown(): Promise<void> {
    console.log("\n🛑 Shutting down...");
    await this.calendar.close();
    this.bot.stopPolling();
    process.exit(0);
  }

  getBot(): TelegramBot {
    return this.bot;
  }

  getCalendar(): CalendarClient {
    return this.calendar;
  }

  getConfig(): ReturnType<typeof loadConfig> {
    return this.config;
  }
}
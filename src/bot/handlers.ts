import TelegramBot from "node-telegram-bot-api";
import { CalendarClient } from "../calendar/client.js";
import { loadConfig } from "../config.js";
import { formatHelp } from "./commands.js";
import { format } from "date-fns-tz";

export class BotHandlers {
  private bot: TelegramBot;
  private calendar: CalendarClient;
  private config: ReturnType<typeof loadConfig>;
  private readonly authorizedChatId: string;

  constructor(bot: TelegramBot, calendar: CalendarClient) {
    this.bot = bot;
    this.calendar = calendar;
    this.config = loadConfig();
    this.authorizedChatId = this.config.TELEGRAM_CHAT_ID;
    this.registerHandlers();
  }

  private registerHandlers(): void {
    // Auth middleware
    this.bot.on("message", (msg: TelegramBot.Message) => {
      if (String(msg.chat.id) !== this.authorizedChatId) {
        this.bot.sendMessage(msg.chat.id, "❌ Unauthorized. This bot is private.");
        return false;
      }
      return true;
    });

    // Commands
    this.bot.onText(/\/start/, () => this.handleStart());
    this.bot.onText(/\/help/, () => this.handleHelp());
    this.bot.onText(/\/events/, () => this.handleEvents(7));
    this.bot.onText(/\/today/, () => this.handleEvents(1));
    this.bot.onText(/\/tomorrow/, () => this.handleEvents(2));
    this.bot.onText(/\/calendars/, () => this.handleCalendars());

    // Natural language
    this.bot.onText(/(?:what'?s|show).*(?:calendar|events|schedule)/i, () => this.handleEvents(7));
    this.bot.onText(/(?:what'?s|show).*(?:tomorrow|tmr)/i, () => this.handleEvents(2));
    this.bot.onText(/(?:what'?s|show).*(?:today|today'?s)/i, () => this.handleEvents(1));
  }

  private async handleStart(): Promise<void> {
    await this.sendAuthorized(formatHelp());
  }

  private async handleHelp(): Promise<void> {
    await this.sendAuthorized(formatHelp());
  }

  private async handleEvents(days: number): Promise<void> {
    await this.sendAuthorized("📅 Fetching events...");
    try {
      const now = new Date();
      const timeMin = now.toISOString();
      const timeMax = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
      
      const events = await this.calendar.listEvents(timeMin, timeMax);
      await this.sendAuthorized(this.formatEvents(events, days));
    } catch (e: any) {
      await this.sendAuthorized(`❌ Error: ${e.message}`);
    }
  }

  private async handleCalendars(): Promise<void> {
    try {
      const calendars = await this.calendar.getCalendars();
      const text = calendars.length === 0 
        ? "No calendars found"
        : calendars.map((c: any) => `📅 ${c.summary} (${c.id})${c.primary ? " ⭐" : ""}`).join("\n");
      await this.sendAuthorized(text);
    } catch (e: any) {
      await this.sendAuthorized(`❌ Error: ${e.message}`);
    }
  }

  private async sendAuthorized(text: string): Promise<void> {
    await this.bot.sendMessage(this.authorizedChatId, text, { parse_mode: "HTML" });
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  private formatEvents(events: any[], days: number): string {
    if (events.length === 0) {
      const label = days === 1 ? "today" : days === 2 ? "tomorrow" : `next ${days} days`;
      return `📅 No events ${label}.`;
    }
    const label = days === 1 ? "Today" : days === 2 ? "Tomorrow" : `Next ${days} Days`;
    return `📅 <b>${label}</b> (${events.length} events)\n\n` + 
      events.slice(0, 20).map((e: any) => this.formatEvent(e)).join("\n\n");
  }

  private formatEvent(e: any): string {
    const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date);
    const end = e.end.dateTime ? new Date(e.end.dateTime) : new Date(e.end.date);
    const isAllDay = !e.start.dateTime;
    const timeStr = isAllDay 
      ? "🗓️ All day"
      : `⏰ ${format(start, "HH:mm", { timeZone: this.config.TIMEZONE })} - ${format(end, "HH:mm", { timeZone: this.config.TIMEZONE })}`;
    const dateStr = format(start, "EEEE, MMM d", { timeZone: this.config.TIMEZONE });
    const location = e.location ? `\n📍 ${this.escapeHtml(e.location)}` : "";
    const desc = e.description ? `\n📝 ${this.escapeHtml(e.description.slice(0, 100))}` : "";
    return `<b>${this.escapeHtml(e.summary)}</b>\n📅 ${dateStr} ${timeStr}${location}${desc}`;
  }
}
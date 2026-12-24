import TelegramBot from "node-telegram-bot-api";
import { CalendarClient } from "../calendar/client.js";
import { loadConfig } from "../config.js";
import { formatHelp } from "./commands.js";
import { formatInTimeZone } from "date-fns-tz";
import { getZonedDayRange, parseEventDate } from "../timezone.js";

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
    this.bot.onText(/\/events/, () => this.handleEvents(0, 7));
    this.bot.onText(/\/today/, () => this.handleEvents(0, 1));
    this.bot.onText(/\/tomorrow/, () => this.handleEvents(1, 1));
    this.bot.onText(/\/calendars/, () => this.handleCalendars());

    // Natural language
    this.bot.onText(/(?:what'?s|show).*(?:calendar|events|schedule)/i, () => this.handleEvents(0, 7));
    this.bot.onText(/(?:what'?s|show).*(?:tomorrow|tmr)/i, () => this.handleEvents(1, 1));
    this.bot.onText(/(?:what'?s|show).*(?:today|today'?s)/i, () => this.handleEvents(0, 1));
  }

  private async handleStart(): Promise<void> {
    await this.sendAuthorized(formatHelp());
  }

  private async handleHelp(): Promise<void> {
    await this.sendAuthorized(formatHelp());
  }

  private async handleEvents(dayOffset: number, numDays: number): Promise<void> {
    await this.sendAuthorized("📅 Fetching events...");
    try {
      const { start, end } = getZonedDayRange(this.config.TIMEZONE, dayOffset, numDays);
      const events = await this.calendar.listEvents(
        start.toISOString(),
        end.toISOString(),
        this.config.TIMEZONE
      );
      await this.sendAuthorized(this.formatEvents(events, dayOffset, numDays));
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

  private formatEvents(events: any[], dayOffset: number, numDays: number): string {
    if (events.length === 0) {
      const label = dayOffset === 0 && numDays === 1 ? "today" : dayOffset === 1 && numDays === 1 ? "tomorrow" : `next ${numDays} days`;
      return `📅 No events ${label}.`;
    }
    const label = dayOffset === 0 && numDays === 1 ? "Today" : dayOffset === 1 && numDays === 1 ? "Tomorrow" : `Next ${numDays} Days`;
    return `📅 <b>${label}</b> (${events.length} events)\n\n` +
      events.slice(0, 20).map((e: any) => this.formatEvent(e)).join("\n\n");
  }

  private formatEvent(e: any): string {
    const start = parseEventDate(e.start.dateTime || e.start.date, this.config.TIMEZONE);
    const end = parseEventDate(e.end.dateTime || e.end.date, this.config.TIMEZONE);
    const isAllDay = !e.start.dateTime;
    const timeStr = isAllDay
      ? "🗓️ All day"
      : `⏰ ${formatInTimeZone(start, this.config.TIMEZONE, "HH:mm")} - ${formatInTimeZone(end, this.config.TIMEZONE, "HH:mm")}`;
    const dateStr = formatInTimeZone(start, this.config.TIMEZONE, "EEEE, MMM d");
    const location = e.location ? `\n📍 ${this.escapeHtml(e.location)}` : "";
    const desc = e.description ? `\n📝 ${this.escapeHtml(e.description.slice(0, 100))}` : "";
    return `<b>${this.escapeHtml(e.summary)}</b>\n📅 ${dateStr} ${timeStr}${location}${desc}`;
  }
}
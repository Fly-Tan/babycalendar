import cron from "node-cron";
import { CalendarClient } from "../calendar/client.js";
import TelegramBot from "node-telegram-bot-api";
import { formatInTimeZone } from "date-fns-tz";
import { getZonedDayRange, parseEventDate } from "../timezone.js";

interface SchedulerConfig {
  TIMEZONE: string;
  NOTIFICATION_HOUR: number;
  NOTIFICATION_MINUTE: number;
  TELEGRAM_CHAT_ID: string;
}

export class NotificationScheduler {
  private calendar: CalendarClient;
  private bot: TelegramBot;
  private config: SchedulerConfig;
  private job: cron.ScheduledTask | null = null;

  constructor(calendar: CalendarClient, bot: TelegramBot, config: SchedulerConfig) {
    this.calendar = calendar;
    this.bot = bot;
    this.config = config;
  }

  start(): void {
    if (this.job) return;
    
    const cronExpr = `${this.config.NOTIFICATION_MINUTE} ${this.config.NOTIFICATION_HOUR} * * *`;
    console.log(`⏰ Scheduler: Daily at ${this.config.NOTIFICATION_HOUR}:${this.config.NOTIFICATION_MINUTE.toString().padStart(2, "0")} ${this.config.TIMEZONE}`);
    
    this.job = cron.schedule(cronExpr, () => this.runNotificationJob(), {
      timezone: this.config.TIMEZONE,
    });
    this.job.start();
  }

  stop(): void {
    if (this.job) {
      this.job.stop();
      this.job = null;
    }
  }

  private async runNotificationJob(): Promise<void> {
    console.log("🔔 Running daily notification check...");
    try {
      const { start: timeMin, end: timeMax } = getZonedDayRange(this.config.TIMEZONE, 1);
      const events = await this.calendar.listEvents(
        timeMin.toISOString(),
        timeMax.toISOString(),
        this.config.TIMEZONE
      );

      const message = events.length === 0
        ? this.formatNoEventsMessage(timeMin)
        : this.formatEventsMessage(events, timeMin);
      
      await this.sendNotification(message);
      
    } catch (error: any) {
      console.error("Notification job failed:", error);
      await this.sendNotification(`❌ Failed to check calendar: ${error.message}`);
    }
  }

  private async sendNotification(text: string): Promise<void> {
    try {
      await this.bot.sendMessage(this.config.TELEGRAM_CHAT_ID, text, { parse_mode: "HTML" });
      console.log("✅ Daily notification sent");
    } catch (e) {
      console.error("Failed to send notification:", e);
    }
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  private formatNoEventsMessage(date: Date): string {
    const dateStr = formatInTimeZone(date, this.config.TIMEZONE, "EEEE, MMMM d");
    return `📅 <b>Tomorrow's Schedule (${dateStr})</b>\n\n✨ No events scheduled! Enjoy your free day.`;
  }

  private formatEventsMessage(events: any[], date: Date): string {
    const dateStr = formatInTimeZone(date, this.config.TIMEZONE, "EEEE, MMMM d");
    let message = `📅 <b>Tomorrow's Schedule (${dateStr})</b>\n\n`;
    
    for (const event of events.slice(0, 15)) {
      message += this.formatEventLine(event) + "\n\n";
    }
    
    if (events.length > 15) {
      message += `... and ${events.length - 15} more event${events.length > 16 ? "s" : ""}.`;
    }
    
    return message;
  }

  private formatEventLine(event: any): string {
    const start = parseEventDate(event.start.dateTime || event.start.date, this.config.TIMEZONE);
    const end = parseEventDate(event.end.dateTime || event.end.date, this.config.TIMEZONE);
    const isAllDay = !event.start.dateTime;

    const timeStr = isAllDay
      ? "🗓️ All day"
      : `⏰ ${formatInTimeZone(start, this.config.TIMEZONE, "HH:mm")} - ${formatInTimeZone(end, this.config.TIMEZONE, "HH:mm")}`;
    
    const location = event.location ? ` 📍 ${this.escapeHtml(event.location)}` : "";
    return `• <b>${this.escapeHtml(event.summary)}</b>\n  ${timeStr}${location}`;
  }

  // Manual trigger for testing
  async triggerNow(): Promise<void> {
    await this.runNotificationJob();
  }
}
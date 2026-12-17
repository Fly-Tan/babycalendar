import cron from "node-cron";
import { CalendarClient } from "../calendar/client.js";
import TelegramBot from "node-telegram-bot-api";
import { format } from "date-fns-tz";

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
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      const timeMin = new Date(tomorrow);
      timeMin.setHours(0, 0, 0, 0);
      
      const timeMax = new Date(tomorrow);
      timeMax.setHours(23, 59, 59, 999);
      
      const events = await this.calendar.listEvents(timeMin.toISOString(), timeMax.toISOString());
      
      const message = events.length === 0 
        ? this.formatNoEventsMessage(tomorrow)
        : this.formatEventsMessage(events, tomorrow);
      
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
    const dateStr = format(date, "EEEE, MMMM d", { timeZone: this.config.TIMEZONE });
    return `📅 <b>Tomorrow's Schedule (${dateStr})</b>\n\n✨ No events scheduled! Enjoy your free day.`;
  }

  private formatEventsMessage(events: any[], date: Date): string {
    const dateStr = format(date, "EEEE, MMMM d", { timeZone: this.config.TIMEZONE });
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
    const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date);
    const end = event.end.dateTime ? new Date(event.end.dateTime) : new Date(event.end.date);
    const isAllDay = !event.start.dateTime;
    
    const timeStr = isAllDay 
      ? "🗓️ All day"
      : `⏰ ${format(start, "HH:mm", { timeZone: this.config.TIMEZONE })} - ${format(end, "HH:mm", { timeZone: this.config.TIMEZONE })}`;
    
    const location = event.location ? ` 📍 ${this.escapeHtml(event.location)}` : "";
    return `• <b>${this.escapeHtml(event.summary)}</b>\n  ${timeStr}${location}`;
  }

  // Manual trigger for testing
  async triggerNow(): Promise<void> {
    await this.runNotificationJob();
  }
}
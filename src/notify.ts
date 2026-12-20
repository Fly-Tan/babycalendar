import { google, calendar_v3 } from "googleapis";
import TelegramBot from "node-telegram-bot-api";
import { format } from "date-fns-tz";

interface CalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: { dateTime?: string | null; date?: string | null; timeZone?: string | null };
  end: { dateTime?: string | null; date?: string | null; timeZone?: string | null };
  location?: string;
  htmlLink?: string;
}

async function main() {
  const config = {
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN!,
    TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID!,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID!,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET!,
    GOOGLE_REFRESH_TOKEN: process.env.GOOGLE_REFRESH_TOKEN!,
    TIMEZONE: process.env.TIMEZONE || "Asia/Kuala_Lumpur",
    GOOGLE_CALENDAR_ID: process.env.GOOGLE_CALENDAR_ID || "primary",
  };

  // Validate required env vars
  const required = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"];
  for (const key of required) {
    if (!process.env[key]) {
      console.error(`❌ Missing required env var: ${key}`);
      process.exit(1);
    }
  }

  // Initialize Google Calendar API
  const auth = new google.auth.OAuth2(
    config.GOOGLE_CLIENT_ID,
    config.GOOGLE_CLIENT_SECRET
  );
  auth.setCredentials({ refresh_token: config.GOOGLE_REFRESH_TOKEN });
  const calendar = google.calendar({ version: "v3", auth });

  // Initialize Telegram Bot
  const bot = new TelegramBot(config.TELEGRAM_BOT_TOKEN);

  // Get tomorrow's date range
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  const timeMin = new Date(tomorrow);
  timeMin.setHours(0, 0, 0, 0);
  
  const timeMax = new Date(tomorrow);
  timeMax.setHours(23, 59, 59, 999);

  try {
    // Fetch events
    const response = await calendar.events.list({
      calendarId: config.GOOGLE_CALENDAR_ID,
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 50,
    });

    const events = (response.data.items || []).map(event => ({
      id: event.id || "",
      summary: event.summary || "Untitled",
      description: event.description || undefined,
      start: event.start || {},
      end: event.end || {},
      location: event.location || undefined,
      htmlLink: event.htmlLink || undefined,
    }));

    // Format message
    const dateStr = format(tomorrow, "EEEE, MMMM d", { timeZone: config.TIMEZONE });
    let message: string;

    if (events.length === 0) {
      message = `📅 <b>Tomorrow's Schedule (${dateStr})</b>

✨ No events scheduled! Enjoy your free day.`;
    } else {
      message = `📅 <b>Tomorrow's Schedule (${dateStr})</b>

`;
      for (const event of events.slice(0, 15)) {
        message += formatEvent(event, config.TIMEZONE) + "\n\n";
      }
      if (events.length > 15) {
        message += `... and ${events.length - 15} more event${events.length > 16 ? "s" : ""}.`;
      }
    }

    // Send notification
    await bot.sendMessage(config.TELEGRAM_CHAT_ID, message, { parse_mode: "HTML" });
    console.log("✅ Daily notification sent successfully");
    console.log(`📅 Events found: ${events.length}`);
    
  } catch (error: any) {
    console.error("❌ Error:", error.message);
    // Try to send error notification
    try {
      const bot = new TelegramBot(config.TELEGRAM_BOT_TOKEN);
      await bot.sendMessage(config.TELEGRAM_CHAT_ID, `❌ Failed to check calendar: ${error.message}`, { parse_mode: "HTML" });
    } catch {}
    process.exit(1);
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatEvent(event: CalendarEvent, userTimezone: string): string {
  const start = event.start.dateTime ? new Date(event.start.dateTime) : event.start.date ? new Date(event.start.date) : new Date();
  const end = event.end.dateTime ? new Date(event.end.dateTime) : event.end.date ? new Date(event.end.date) : new Date();
  const isAllDay = !event.start.dateTime;
  
  const timeStr = isAllDay 
    ? "🗓️ All day"
    : `⏰ ${format(start, "HH:mm", { timeZone: userTimezone })} - ${format(end, "HH:mm", { timeZone: userTimezone })}`;
  
  const location = event.location ? ` 📍 ${escapeHtml(event.location)}` : "";
  return `• <b>${escapeHtml(event.summary)}</b>
  ${timeStr}${location}`;
}

main();

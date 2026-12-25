import { google } from "googleapis";
import TelegramBot from "node-telegram-bot-api";
import { formatInTimeZone } from "date-fns-tz";
import { loadConfig } from "./config.js";
import { getZonedDayRange, parseEventDate } from "./timezone.js";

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
  const config = loadConfig();

  // Initialize Google Calendar API
  const auth = new google.auth.OAuth2(
    config.GOOGLE_CLIENT_ID,
    config.GOOGLE_CLIENT_SECRET
  );
  auth.setCredentials({ refresh_token: config.GOOGLE_REFRESH_TOKEN });
  const calendar = google.calendar({ version: "v3", auth });

  // Initialize Telegram Bot
  const bot = new TelegramBot(config.TELEGRAM_BOT_TOKEN);

  // "Today" in the user's timezone (workflow runs at 02:00 UTC+8 = 18:00 UTC).
  // Never use new Date().setHours()/setDate(): those use the host's local timezone (UTC on GitHub Actions).
  const { start: timeMin, end: timeMax } = getZonedDayRange(config.TIMEZONE, 0);

  try {
    // Fetch events
    const response = await calendar.events.list({
      calendarId: config.GOOGLE_CALENDAR_ID,
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      timeZone: config.TIMEZONE,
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
    const dateStr = formatInTimeZone(timeMin, config.TIMEZONE, "EEEE, MMMM d");
    let message: string;

    if (events.length === 0) {
      message = `📅 <b>Today's Schedule (${dateStr})</b>

✨ No events scheduled! Enjoy your free day.`;
    } else {
      message = `📅 <b>Today's Schedule (${dateStr})</b>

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
    console.log(`🕒 Window: ${timeMin.toISOString()} → ${timeMax.toISOString()} (${config.TIMEZONE})`);

  } catch (error: any) {
    console.error("❌ Error:", error.message);
    if (error?.response?.data) {
      console.error("❌ Details:", JSON.stringify(error.response.data));
    }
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
  const start = event.start.dateTime
    ? parseEventDate(event.start.dateTime, userTimezone)
    : event.start.date
      ? parseEventDate(event.start.date, userTimezone)
      : new Date();
  const end = event.end.dateTime
    ? parseEventDate(event.end.dateTime, userTimezone)
    : event.end.date
      ? parseEventDate(event.end.date, userTimezone)
      : new Date();
  const isAllDay = !event.start.dateTime;

  const timeStr = isAllDay
    ? "🗓️ All day"
    : `⏰ ${formatInTimeZone(start, userTimezone, "HH:mm")} - ${formatInTimeZone(end, userTimezone, "HH:mm")}`;

  const location = event.location ? ` 📍 ${escapeHtml(event.location)}` : "";
  return `• <b>${escapeHtml(event.summary)}</b>
  ${timeStr}${location}`;
}

main();

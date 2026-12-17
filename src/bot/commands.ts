export const COMMANDS = {
  start: { command: "start", description: "Show welcome message" },
  help: { command: "help", description: "Show available commands" },
  events: { command: "events", description: "Show upcoming events (next 7 days)" },
  today: { command: "today", description: "Show today's events" },
  tomorrow: { command: "tomorrow", description: "Show tomorrow's events" },
  calendars: { command: "calendars", description: "List available Google calendars" },
} as const;

export function formatHelp(): string {
  const hour = process.env.NOTIFICATION_HOUR || "9";
  const minute = (process.env.NOTIFICATION_MINUTE || "0").padStart(2, "0");
  const tz = process.env.TIMEZONE || "Asia/Kuala_Lumpur";
  
  return `🤖 <b>Calendar Notifications Bot</b>

<b>Commands:</b>
/start - Welcome message
/help - Show this help
/events - Upcoming 7 days
/today - Today's events
/tomorrow - Tomorrow's events
/calendars - List calendars

<b>Daily Notification:</b>
Runs at ${hour}:${minute} ${tz} - sends tomorrow's schedule

<b>Natural Language:</b>
- What's on my calendar?
- Show my events
- What's tomorrow?
`;
}
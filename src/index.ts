import { TelegramBotApp } from "./bot/bot.js";
import { NotificationScheduler } from "./scheduler/notifications.js";
import { loadConfig } from "./config.js";

async function main() {
  console.log("🚀 Starting Telegram Calendar Notifications Bot\n");
  
  const app = new TelegramBotApp();
  const config = app.getConfig();
  
  // Start bot
  await app.start();
  
  // Start notification scheduler
  const scheduler = new NotificationScheduler(
    app.getCalendar(),
    app.getBot(),
    {
      TIMEZONE: config.TIMEZONE,
      NOTIFICATION_HOUR: config.NOTIFICATION_HOUR,
      NOTIFICATION_MINUTE: config.NOTIFICATION_MINUTE,
      TELEGRAM_CHAT_ID: config.TELEGRAM_CHAT_ID,
    }
  );
  scheduler.start();
  
  // Handle graceful shutdown
  const shutdown = async () => {
    console.log("\n🛑 Shutting down...");
    scheduler.stop();
    await app.shutdown();
  };
  
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

process.on("uncaughtException", (err) => {
  console.error("💥 Uncaught exception:", err);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("💥 Unhandled rejection:", reason);
  process.exit(1);
});

main().catch((err) => {
  console.error("💥 Fatal error:", err);
  process.exit(1);
});
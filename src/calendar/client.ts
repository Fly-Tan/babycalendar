import { google, calendar_v3 } from "googleapis";
import { loadConfig } from "../config.js";

interface CalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: { dateTime?: string; date?: string; timeZone?: string };
  end: { dateTime?: string; date?: string; timeZone?: string };
  location?: string;
  htmlLink?: string;
}

export class CalendarClient {
  private calendar: calendar_v3.Calendar;
  private calendarId: string;

  constructor(calendarId: string = "primary") {
    this.calendarId = calendarId;
    
    const config = loadConfig();
    const auth = new google.auth.OAuth2(
      config.GOOGLE_CLIENT_ID,
      config.GOOGLE_CLIENT_SECRET
    );
    auth.setCredentials({ refresh_token: config.GOOGLE_REFRESH_TOKEN });
    
    this.calendar = google.calendar({ version: "v3", auth });
  }

  async listEvents(timeMin: string, timeMax: string, timeZone?: string): Promise<CalendarEvent[]> {
    try {
      const response = await this.calendar.events.list({
        calendarId: this.calendarId,
        timeMin,
        timeMax,
        timeZone,
        singleEvents: true,
        orderBy: "startTime",
        maxResults: 50,
      });
      
      return (response.data.items || []).map(event => ({
        id: event.id || "",
        summary: event.summary || "Untitled",
        description: event.description || undefined,
        start: {
          dateTime: event.start?.dateTime || undefined,
          date: event.start?.date || undefined,
          timeZone: event.start?.timeZone || undefined,
        },
        end: {
          dateTime: event.end?.dateTime || undefined,
          date: event.end?.date || undefined,
          timeZone: event.end?.timeZone || undefined,
        },
        location: event.location || undefined,
        htmlLink: event.htmlLink || undefined,
      }));
    } catch (error: any) {
      console.error("Calendar API error:", error.message);
      throw new Error(`Failed to fetch events: ${error.message}`);
    }
  }

  async getCalendars(): Promise<any[]> {
    try {
      const response = await this.calendar.calendarList.list();
      return response.data.items || [];
    } catch (error: any) {
      console.error("Calendar API error:", error.message);
      throw new Error(`Failed to fetch calendars: ${error.message}`);
    }
  }

  async close(): Promise<void> {
    // No cleanup needed for direct API
  }
}
export type ScheduledCallType = "audio" | "video";

export interface ScheduledCallCalendarEvent {
  id: string;
  chatId: string;
  chatName: string;
  startsAt: string;
  callType: ScheduledCallType;
  timeZone: string;
  origin?: string;
}

export function toLocalDateTimeInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function eventDetails(event: ScheduledCallCalendarEvent) {
  const start = new Date(event.startsAt);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const timezone = event.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const callLabel = event.callType === "video" ? "Video" : "Voice";
  const callUrl = new URL("/chat", event.origin ?? window.location.origin);
  callUrl.searchParams.set("chat", event.chatId);
  callUrl.searchParams.set("scheduledCall", event.id);
  return {
    start,
    end,
    timezone,
    callLabel,
    callUrl: callUrl.toString(),
    title: `PingChat ${callLabel} call: ${event.chatName}`,
    description: `${callLabel} call in ${event.chatName} on PingChat. Open this link and choose Start call: ${callUrl.toString()}\nTimezone: ${timezone}`,
  };
}

function compactUtcDate(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function getScheduledCallLink(event: ScheduledCallCalendarEvent): string {
  return eventDetails(event).callUrl;
}

export function getCalendarProviderUrl(
  event: ScheduledCallCalendarEvent,
  provider: "google" | "outlook",
): string {
  const { start, end, timezone, title, description, callUrl } = eventDetails(event);
  if (provider === "google") {
    const url = new URL("https://calendar.google.com/calendar/render");
    url.searchParams.set("action", "TEMPLATE");
    url.searchParams.set("text", title);
    url.searchParams.set("dates", `${compactUtcDate(start)}/${compactUtcDate(end)}`);
    url.searchParams.set("details", description);
    url.searchParams.set("location", callUrl);
    url.searchParams.set("ctz", timezone);
    return url.toString();
  }
  const url = new URL("https://outlook.live.com/calendar/0/deeplink/compose");
  url.searchParams.set("path", "/calendar/action/compose");
  url.searchParams.set("rru", "addevent");
  url.searchParams.set("subject", title);
  url.searchParams.set("startdt", start.toISOString());
  url.searchParams.set("enddt", end.toISOString());
  url.searchParams.set("body", description);
  url.searchParams.set("location", callUrl);
  return url.toString();
}

export function downloadScheduledCallIcs(event: ScheduledCallCalendarEvent): void {
  const { start, end, title, description, callUrl } = eventDetails(event);
  const contents = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PingChat//Scheduled call//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${event.id}@pingchat`,
    `DTSTAMP:${compactUtcDate(new Date())}`,
    `DTSTART:${compactUtcDate(start)}`,
    `DTEND:${compactUtcDate(end)}`,
    `SUMMARY:${escapeIcs(title)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    `URL:${callUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const file = new Blob([contents], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ping-call-${start.toISOString().slice(0, 10)}.ics`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/**
 * Open hours evaluation in Asia/Kolkata (IST, UTC+05:30, no DST).
 * Handles both normal windows (e.g. "10:00-23:00") and past-midnight windows (e.g. "18:00-02:00").
 */

const IST_OFFSET_MINUTES = 5 * 60 + 30;

export function getIstMinutesSinceMidnight(now: Date = new Date()): number {
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  return (utcMinutes + IST_OFFSET_MINUTES) % (24 * 60);
}

export function parseHhMm(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

export function parseOpenHours(openHours: string): { start: number; end: number } | null {
  const parts = openHours.split("-");
  if (parts.length !== 2) return null;
  const start = parseHhMm(parts[0]);
  const end = parseHhMm(parts[1]);
  if (start < 0 || end < 0) return null;
  return { start, end };
}

export function isWithinOpenHours(openHours: string, now: Date = new Date()): boolean {
  const parsed = parseOpenHours(openHours);
  if (!parsed) return false;
  const current = getIstMinutesSinceMidnight(now);
  const { start, end } = parsed;

  if (start === end) return true; // 24h
  if (start < end) {
    // Same-day window, e.g. 10:00-23:00
    return current >= start && current < end;
  }
  // Crosses midnight, e.g. 18:00-02:00
  return current >= start || current < end;
}

export interface OpenStatus {
  openNow: boolean;
  reason: string | null;
  nextOpen: string | null;
}

export function evaluateRestaurantOpen(
  isOpenFlag: boolean,
  openHours: string,
  now: Date = new Date()
): OpenStatus {
  const parsed = parseOpenHours(openHours);
  const opensAt = openHours.split("-")[0]?.trim() ?? null;

  if (!isOpenFlag) {
    return {
      openNow: false,
      reason: opensAt
        ? `Restaurant is currently closed (regular hours ${openHours} IST; next opens at ${opensAt} IST when active).`
        : "Restaurant is currently closed.",
      nextOpen: opensAt ? `${opensAt} IST` : null,
    };
  }

  if (!parsed) {
    return {
      openNow: false,
      reason: "Restaurant hours are unavailable.",
      nextOpen: null,
    };
  }

  if (isWithinOpenHours(openHours, now)) {
    return { openNow: true, reason: null, nextOpen: null };
  }

  return {
    openNow: false,
    reason: `Restaurant is closed right now (hours ${openHours} IST). It opens at ${opensAt} IST.`,
    nextOpen: opensAt ? `${opensAt} IST` : null,
  };
}

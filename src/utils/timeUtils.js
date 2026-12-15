export function normalizeTimeLabel(input) {
  if (!input) return "";
  const raw = String(input).trim().toUpperCase().replace(/\./g, ":");
  const match = raw.match(/^(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)?$/);
  if (!match) return String(input).trim();

  const hours = Number(match[1]);
  const mins = String(Number(match[2] || 0)).padStart(2, "0");
  const period = match[3] ? ` ${match[3]}` : "";
  return `${hours}:${mins}${period}`;
}

export function parseTimeToMinutes(timeStr) {
  if (!timeStr) return Number.MAX_SAFE_INTEGER;
  const cleaned = String(timeStr).trim().toUpperCase().replace(/\./g, ":");
  const match = cleaned.match(/^(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)?$/);
  if (!match) return Number.MAX_SAFE_INTEGER;

  let hours = Number(match[1]);
  const minutes = Number(match[2] || 0);
  const period = match[3];

  if (period === "PM" && hours < 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

export function minutesToFormattedTime(totalMinutes, hadPeriod = false, period = "") {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  let hours = Math.floor(wrapped / 60);
  const mins = String(wrapped % 60).padStart(2, "0");

  if (hadPeriod) {
    const suffix = hours >= 12 ? "PM" : "AM";
    const twelveHour = hours % 12 === 0 ? 12 : hours % 12;
    return `${twelveHour}:${mins} ${suffix}`;
  }

  return `${hours}:${mins}${period ? ` ${period}` : ""}`;
}

export function generateIntervalSlots({
  group,
  startTime,
  mins,
  count,
  intervalMins,
}) {
  const safeCount = Math.max(1, Math.min(50, Number(count) || 1));
  const safeMins = Math.max(1, Number(mins) || 10);
  const safeInterval = Math.max(1, Number(intervalMins) || safeMins);

  const cleaned = String(startTime || "").trim().toUpperCase().replace(/\./g, ":");
  const match = cleaned.match(/^(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)?$/);

  const baseMinutes = parseTimeToMinutes(cleaned);
  const hasValidStart = baseMinutes !== Number.MAX_SAFE_INTEGER;
  const hadPeriod = Boolean(match && match[3]);

  const rows = [];
  for (let i = 0; i < safeCount; i++) {
    const label = hasValidStart
      ? minutesToFormattedTime(baseMinutes + i * safeInterval, hadPeriod)
      : i === 0
      ? normalizeTimeLabel(startTime)
      : `${normalizeTimeLabel(startTime)} (+${i * safeInterval}m)`;

    rows.push({
      group,
      mins: safeMins,
      time: label,
      name: "",
      status: "OPEN",
      start_time: null,
    });
  }

  return rows;
}

export function sortSlotsChronologically(a, b) {
  const diff = parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time);
  if (diff !== 0) return diff;
  return String(a.time).localeCompare(String(b.time));
}

export function formatCountdown(slot, now) {
  if (slot.status !== "ACTIVE" || !slot.startTime) return "";
  const leftMs = slot.mins * 60 * 1000 - (now - slot.startTime);
  const over = leftMs < 0;
  const totalSec = Math.floor(Math.abs(leftMs) / 1000);
  const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return `${over ? "-" : ""}${m}:${s}`;
}
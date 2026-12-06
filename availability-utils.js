export const DEFAULT_AVAILABILITY = {
  adminTimezone: "Asia/Kolkata",
  activeDays: [1, 2, 3, 4, 5],
  slots: ["10:00", "11:30", "14:00", "15:30", "17:00", "18:30"],
  minLeadHours: 2,
  clientMinMorningTime: "09:00"
};

export const PRESET_TIMEZONES = [
  { id: "Asia/Kolkata", label: "India (IST · UTC+5:30)" },
  { id: "Asia/Dubai", label: "UAE / Dubai (GST · UTC+4)" },
  { id: "Europe/London", label: "UK / Ireland (GMT/BST)" },
  { id: "Europe/Paris", label: "Europe (CET/CEST)" },
  { id: "America/New_York", label: "US Eastern (ET)" },
  { id: "America/Los_Angeles", label: "US Pacific (PT)" },
  { id: "Asia/Singapore", label: "Singapore (SGT · UTC+8)" },
  { id: "Australia/Sydney", label: "Australia (AEST/AEDT)" }
];

export const ALL_PRESET_SLOTS_24H = [
  "08:00", "08:30", "09:00", "09:30", "10:00", "10:30",
  "11:00", "11:30", "12:00", "12:30", "13:00", "14:00",
  "14:30", "15:00", "15:30", "16:00", "16:30", "17:00",
  "18:00", "18:30", "19:00", "19:30", "20:30", "21:30"
];

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function getBrowserTimezone() {
  try {
    let tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz === "Asia/Calcutta") tz = "Asia/Kolkata";
    if (tz) return tz;
  } catch {}
  return DEFAULT_AVAILABILITY.adminTimezone;
}

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function format24hTo12h(time24) {
  const parts = String(time24).split(":");
  const h24 = parseInt(parts[0], 10);
  const m = parseInt(parts[1] || "0", 10);
  if (Number.isNaN(h24) || Number.isNaN(m)) return time24;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return pad2(h12) + ":" + pad2(m) + " " + suffix;
}

export function getPartsInTimezone(date, tz) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const map = {};
  fmt.formatToParts(date).forEach((p) => {
    if (p.type !== "literal") map[p.type] = p.value;
  });
  let hour = parseInt(map.hour, 10);
  if (hour === 24) hour = 0;
  return {
    year: parseInt(map.year, 10),
    month: parseInt(map.month, 10),
    day: parseInt(map.day, 10),
    hour,
    minute: parseInt(map.minute, 10)
  };
}

/* Converts local wall-clock YYYY-MM-DD + HH:MM in IANA `tz` to exact UTC Date */
export function zonedWallClockToUtcDate(dateISO, time24, tz) {
  const [y, m, d] = dateISO.split("-").map(Number);
  const [hh, mm] = time24.split(":").map(Number);
  const targetMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  let guess = targetMs;
  for (let i = 0; i < 2; i++) {
    const p = getPartsInTimezone(new Date(guess), tz);
    const actualAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0, 0);
    const diff = actualAsUtc - targetMs;
    if (diff === 0) break;
    guess -= diff;
  }
  return new Date(guess);
}

export function formatSlotForTimezone(utcDate, tz) {
  const p = getPartsInTimezone(utcDate, tz);
  const dateISO = p.year + "-" + pad2(p.month) + "-" + pad2(p.day);
  const jsDate = new Date(Date.UTC(p.year, p.month - 1, p.day));
  const dow = WEEKDAYS_SHORT[jsDate.getUTCDay()];
  const dayShort = p.day + " " + MONTHS_SHORT[p.month - 1];
  const dateLabel = dow + ", " + dayShort;

  const timeText = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).format(utcDate);

  return {
    dateISO,
    dow,
    dayShort,
    dateLabel,
    timeText
  };
}

export function buildSlotKey(adminDateISO, time24) {
  return adminDateISO + "__" + time24.replace(":", "-");
}

export function resolveRegionForTimezone(tz) {
  const safe = String(tz || "").trim();
  if (
    safe === "Asia/Dubai" ||
    safe === "Asia/Muscat" ||
    safe === "Asia/Qatar" ||
    safe === "Asia/Bahrain" ||
    safe === "Asia/Kuwait" ||
    safe === "Asia/Riyadh"
  ) {
    return "dubai";
  }
  if (
    safe.startsWith("Europe/") ||
    safe === "Atlantic/Canary" ||
    safe === "Atlantic/Faroe" ||
    safe === "GB" ||
    safe === "Eire"
  ) {
    return "europe";
  }
  return "india";
}

export function convertAdminSlotToRegion(time24, adminTz, regionTz) {
  const p = getPartsInTimezone(new Date(), adminTz);
  const dateISO = p.year + "-" + pad2(p.month) + "-" + pad2(p.day);
  const utcDate = zonedWallClockToUtcDate(dateISO, time24, adminTz);
  const regParts = getPartsInTimezone(utcDate, regionTz);
  const regTime24 = pad2(regParts.hour) + ":" + pad2(regParts.minute);
  return {
    time24: regTime24,
    time12: format24hTo12h(regTime24)
  };
}

export function normalizeAvailability(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const adminTimezone = typeof src.adminTimezone === "string" && src.adminTimezone.trim()
    ? src.adminTimezone.trim()
    : DEFAULT_AVAILABILITY.adminTimezone;

  let activeDays = Array.isArray(src.activeDays)
    ? src.activeDays.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : DEFAULT_AVAILABILITY.activeDays.slice();
  if (!activeDays.length) activeDays = DEFAULT_AVAILABILITY.activeDays.slice();

  let slots = Array.isArray(src.slots)
    ? src.slots.filter((s) => typeof s === "string" && /^\d{2}:\d{2}$/.test(s))
    : DEFAULT_AVAILABILITY.slots.slice();
  slots = Array.from(new Set(slots)).sort();
  if (!slots.length) slots = DEFAULT_AVAILABILITY.slots.slice();

  const minLeadHours = typeof src.minLeadHours === "number" && src.minLeadHours >= 0
    ? src.minLeadHours
    : DEFAULT_AVAILABILITY.minLeadHours;

  const clientMinMorningTime = typeof src.clientMinMorningTime === "string" && /^\d{2}:\d{2}$/.test(src.clientMinMorningTime)
    ? src.clientMinMorningTime
    : DEFAULT_AVAILABILITY.clientMinMorningTime;

  return {
    adminTimezone,
    activeDays,
    slots,
    minLeadHours,
    clientMinMorningTime
  };
}

function isSlotOverlappingBooked(slotKey, utcMs, bookedMap) {
  if (!bookedMap || typeof bookedMap !== "object") return false;
  if (bookedMap[slotKey] && bookedMap[slotKey].booked === true) return true;
  const values = Object.values(bookedMap);
  for (let i = 0; i < values.length; i++) {
    const entry = values[i];
    if (!entry || entry.booked !== true || !entry.utcISO) continue;
    const bookedMs = Date.parse(entry.utcISO);
    if (Number.isFinite(bookedMs) && Math.abs(bookedMs - utcMs) < 30 * 60000) {
      return true;
    }
  }
  return false;
}

/* Generates upcoming `maxDays` active days from admin's slots and converts to `visitorTimezone` */
export function buildBookableSchedule(availabilityRaw, bookedMap, visitorTimezone, maxDays = 4) {
  const cfg = normalizeAvailability(availabilityRaw);
  const rawVisitorTz = visitorTimezone || getBrowserTimezone();
  const safeVisitorTz = rawVisitorTz === "Asia/Calcutta" ? "Asia/Kolkata" : rawVisitorTz;
  const regionId = resolveRegionForTimezone(safeVisitorTz);
  const applyMorningFloor = (regionId === "dubai" || regionId === "europe") && cfg.clientMinMorningTime && cfg.clientMinMorningTime !== "00:00";
  const minEpoch = Date.now() + cfg.minLeadHours * 3600000;

  const dayMap = new Map();
  const nowAdminParts = getPartsInTimezone(new Date(), cfg.adminTimezone);
  const startUtcNoon = Date.UTC(nowAdminParts.year, nowAdminParts.month - 1, nowAdminParts.day, 12, 0, 0);

  for (let offset = 0; offset < 21; offset++) {
    const candidateDay = new Date(startUtcNoon + offset * 86400000);
    const adminParts = getPartsInTimezone(candidateDay, cfg.adminTimezone);
    const adminDateObj = new Date(Date.UTC(adminParts.year, adminParts.month - 1, adminParts.day));
    const adminDow = adminDateObj.getUTCDay();
    if (!cfg.activeDays.includes(adminDow)) continue;

    const adminDateISO = adminParts.year + "-" + pad2(adminParts.month) + "-" + pad2(adminParts.day);

    cfg.slots.forEach((time24) => {
      const utcDate = zonedWallClockToUtcDate(adminDateISO, time24, cfg.adminTimezone);
      if (utcDate.getTime() < minEpoch) return;

      const visitorParts = getPartsInTimezone(utcDate, safeVisitorTz);
      const visitorTime24 = pad2(visitorParts.hour) + ":" + pad2(visitorParts.minute);
      if (applyMorningFloor && visitorTime24 < cfg.clientMinMorningTime) return;

      const adminFmt = formatSlotForTimezone(utcDate, cfg.adminTimezone);
      const visitorFmt = formatSlotForTimezone(utcDate, safeVisitorTz);

      const slotKey = buildSlotKey(adminFmt.dateISO, time24);
      const isBooked = isSlotOverlappingBooked(slotKey, utcDate.getTime(), bookedMap);

      if (!dayMap.has(visitorFmt.dateISO)) {
        dayMap.set(visitorFmt.dateISO, {
          dateISO: visitorFmt.dateISO,
          dow: visitorFmt.dow,
          dayShort: visitorFmt.dayShort,
          dateLabel: visitorFmt.dateLabel,
          slots: []
        });
      }

      dayMap.get(visitorFmt.dateISO).slots.push({
        slotKey,
        utcISO: utcDate.toISOString(),
        utcMs: utcDate.getTime(),
        isBooked,
        regionId,
        visitorDateISO: visitorFmt.dateISO,
        visitorDateLabel: visitorFmt.dateLabel,
        visitorTime: visitorFmt.timeText,
        visitorTimezone: safeVisitorTz,
        adminDateISO: adminFmt.dateISO,
        adminDateLabel: adminFmt.dateLabel,
        adminTime24: time24,
        adminTime: adminFmt.timeText,
        adminTimezone: cfg.adminTimezone
      });
    });
  }

  return Array.from(dayMap.values())
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO))
    .slice(0, maxDays)
    .map((day) => {
      day.slots.sort((a, b) => a.utcMs - b.utcMs);
      day.openCount = day.slots.filter((s) => !s.isBooked).length;
      return day;
    });
}

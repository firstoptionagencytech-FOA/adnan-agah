export const DEFAULT_AVAILABILITY = {
  adminTimezone: "Asia/Kolkata",
  activeDays: [1, 2, 3, 4, 5],
  slots: ["10:00", "11:30", "14:00", "15:30", "17:00", "18:30"],
  minLeadHours: 2,
  regionSchedules: {
    india: {
      timezone: "Asia/Kolkata",
      minLocalTime: "09:00",
      slots: ["10:00", "11:30", "14:00", "15:30", "17:00", "18:30"]
    },
    dubai: {
      timezone: "Asia/Dubai",
      minLocalTime: "09:00",
      slots: ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00", "18:30"]
    },
    europe: {
      timezone: "Europe/London",
      minLocalTime: "09:00",
      slots: ["09:00", "10:00", "11:30", "13:00", "14:30", "16:00"]
    }
  }
};

export const REGION_META = {
  india: { id: "india", label: "India / Global", defaultTz: "Asia/Kolkata" },
  dubai: { id: "dubai", label: "Dubai / UAE", defaultTz: "Asia/Dubai" },
  europe: { id: "europe", label: "Europe / UK", defaultTz: "Europe/London" }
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

export function convertRegionSlotToAdmin(time24, regionTz, adminTz) {
  const p = getPartsInTimezone(new Date(), regionTz);
  const dateISO = p.year + "-" + pad2(p.month) + "-" + pad2(p.day);
  const utcDate = zonedWallClockToUtcDate(dateISO, time24, regionTz);
  const adminParts = getPartsInTimezone(utcDate, adminTz);
  const adminTime24 = pad2(adminParts.hour) + ":" + pad2(adminParts.minute);
  return {
    adminTime24,
    adminTime12: format24hTo12h(adminTime24),
    dayShift: adminParts.day !== p.day || adminParts.month !== p.month || adminParts.year !== p.year ? " (+1d)" : ""
  };
}

function normalizeRegionEntry(rawEntry, fallbackEntry, forcedTz) {
  const src = rawEntry && typeof rawEntry === "object" ? rawEntry : {};
  const timezone = typeof forcedTz === "string" && forcedTz.trim()
    ? forcedTz.trim()
    : (typeof src.timezone === "string" && src.timezone.trim() ? src.timezone.trim() : fallbackEntry.timezone);
  const minLocalTime = typeof src.minLocalTime === "string" && /^\d{2}:\d{2}$/.test(src.minLocalTime)
    ? src.minLocalTime
    : (fallbackEntry.minLocalTime || "00:00");
  let slots = Array.isArray(src.slots)
    ? src.slots.filter((s) => typeof s === "string" && /^\d{2}:\d{2}$/.test(s))
    : fallbackEntry.slots.slice();
  slots = Array.from(new Set(slots)).sort();
  if (!slots.length) slots = fallbackEntry.slots.slice();
  return { timezone, minLocalTime, slots };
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

  const rawReg = src.regionSchedules && typeof src.regionSchedules === "object" ? src.regionSchedules : {};
  const hasExplicitIndiaSlots = Boolean(rawReg.india && Array.isArray(rawReg.india.slots) && rawReg.india.slots.length);
  const indiaBase = normalizeRegionEntry(
    hasExplicitIndiaSlots ? rawReg.india : { timezone: adminTimezone, slots: src.slots, minLocalTime: rawReg.india?.minLocalTime },
    DEFAULT_AVAILABILITY.regionSchedules.india,
    adminTimezone
  );

  let slots = hasExplicitIndiaSlots
    ? indiaBase.slots.slice()
    : (Array.isArray(src.slots)
      ? src.slots.filter((s) => typeof s === "string" && /^\d{2}:\d{2}$/.test(s))
      : indiaBase.slots.slice());
  slots = Array.from(new Set(slots)).sort();
  if (!slots.length) slots = indiaBase.slots.slice();
  indiaBase.slots = slots.slice();

  const dubaiReg = normalizeRegionEntry(rawReg.dubai, DEFAULT_AVAILABILITY.regionSchedules.dubai);
  const europeReg = normalizeRegionEntry(rawReg.europe, DEFAULT_AVAILABILITY.regionSchedules.europe);

  const minLeadHours = typeof src.minLeadHours === "number" && src.minLeadHours >= 0
    ? src.minLeadHours
    : DEFAULT_AVAILABILITY.minLeadHours;

  return {
    adminTimezone,
    activeDays,
    slots,
    minLeadHours,
    regionSchedules: {
      india: indiaBase,
      dubai: dubaiReg,
      europe: europeReg
    }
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

/* Generates upcoming `maxDays` active days using the admin-configured schedule for `visitorTimezone` */
export function buildBookableSchedule(availabilityRaw, bookedMap, visitorTimezone, maxDays = 4) {
  const cfg = normalizeAvailability(availabilityRaw);
  const rawVisitorTz = visitorTimezone || getBrowserTimezone();
  const safeVisitorTz = rawVisitorTz === "Asia/Calcutta" ? "Asia/Kolkata" : rawVisitorTz;
  const regionId = resolveRegionForTimezone(safeVisitorTz);
  const regionCfg = (cfg.regionSchedules && cfg.regionSchedules[regionId]) || cfg.regionSchedules.india;
  const sourceTz = regionId === "india" ? cfg.adminTimezone : regionCfg.timezone;
  const minLocalTime = regionCfg.minLocalTime || "00:00";
  const activeSlots = regionCfg.slots.filter((t24) => t24 >= minLocalTime);
  const minEpoch = Date.now() + cfg.minLeadHours * 3600000;

  const dayMap = new Map();
  const nowParts = getPartsInTimezone(new Date(), sourceTz);
  const startUtcNoon = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day, 12, 0, 0);

  for (let offset = 0; offset < 21; offset++) {
    const candidateDay = new Date(startUtcNoon + offset * 86400000);
    const srcParts = getPartsInTimezone(candidateDay, sourceTz);
    const srcDateObj = new Date(Date.UTC(srcParts.year, srcParts.month - 1, srcParts.day));
    const srcDow = srcDateObj.getUTCDay();
    if (!cfg.activeDays.includes(srcDow)) continue;

    const srcDateISO = srcParts.year + "-" + pad2(srcParts.month) + "-" + pad2(srcParts.day);

    activeSlots.forEach((time24) => {
      const utcDate = zonedWallClockToUtcDate(srcDateISO, time24, sourceTz);
      if (utcDate.getTime() < minEpoch) return;

      const visitorParts = getPartsInTimezone(utcDate, safeVisitorTz);
      const visitorTime24 = pad2(visitorParts.hour) + ":" + pad2(visitorParts.minute);
      if ((regionId !== "india" || safeVisitorTz === sourceTz) && visitorTime24 < minLocalTime) return;

      const adminParts = getPartsInTimezone(utcDate, cfg.adminTimezone);
      const adminTime24 = pad2(adminParts.hour) + ":" + pad2(adminParts.minute);
      const adminFmt = formatSlotForTimezone(utcDate, cfg.adminTimezone);
      const visitorFmt = formatSlotForTimezone(utcDate, safeVisitorTz);

      const slotKey = buildSlotKey(adminFmt.dateISO, adminTime24);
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
        adminTime24,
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

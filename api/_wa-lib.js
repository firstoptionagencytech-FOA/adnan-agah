const DEFAULT_DB_URL = "https://adnanaga-9cc2c-default-rtdb.firebaseio.com";
const DEFAULT_EVOLUTION_URL = "https://bot.firstoptionagency.in/message/sendText/adnanagah";
const DEFAULT_BOOKING_URL = "https://adnan-rose.vercel.app/book-consultation";

// Prevents historical test leads in Firebase prior to rollout from receiving unexpected messages.
const DEFAULT_CUTOFF_MS = Date.parse("2026-12-07T13:15:00Z");

function getConfig() {
  const dbUrl = (process.env.FIREBASE_DB_URL || DEFAULT_DB_URL).replace(/\/+$/, "");
  const cutoffEnv = process.env.WA_AUTOMATION_SINCE_MS ? Number(process.env.WA_AUTOMATION_SINCE_MS) : NaN;
  return {
    dbUrl,
    dbSecret: (process.env.FIREBASE_DB_SECRET || "").trim(),
    evolutionUrl: (process.env.EVOLUTION_API_URL || DEFAULT_EVOLUTION_URL).trim(),
    evolutionKey: (process.env.EVOLUTION_API_KEY || "").trim(),
    adminEvolutionUrl: (process.env.ADMIN_EVOLUTION_API_URL || process.env.EVOLUTION_API_URL || DEFAULT_EVOLUTION_URL).trim(),
    adminEvolutionKey: (process.env.ADMIN_EVOLUTION_API_KEY || process.env.EVOLUTION_API_KEY || "").trim(),
    cronSecret: (process.env.CRON_SECRET || "").trim(),
    adminPhone: (process.env.ADMIN_WHATSAPP_NUMBER || "").trim(),
    bookingUrl: (process.env.BOOKING_PAGE_URL || DEFAULT_BOOKING_URL).trim(),
    defaultMeetUrl: (process.env.MEETING_URL || "").trim(),
    automationCutoffMs: Number.isFinite(cutoffEnv) ? cutoffEnv : DEFAULT_CUTOFF_MS
  };
}

/**
 * Normalizes phone numbers to international digits without '+' for Evolution API.
 * Assumes 10-digit [6-9]... numbers are Indian mobile (+91), 07... UK (+44), 05... UAE (+971).
 */
function formatWhatsAppNumber(raw, timezone) {
  if (!raw) return "";
  let cleaned = String(raw).trim();
  const hasPlus = cleaned.startsWith("+");
  let digits = cleaned.replace(/\D/g, "");
  if (!digits) return "";

  if (digits.startsWith("00") && digits.length > 10) {
    digits = digits.slice(2);
  }

  const tz = String(timezone || "");
  if (!hasPlus) {
    if (digits.length === 11 && digits.startsWith("07") && tz !== "Asia/Kolkata") {
      digits = "44" + digits.slice(1);
    } else if (digits.length === 10 && digits.startsWith("05")) {
      digits = "971" + digits.slice(1);
    } else if (digits.length === 10 && /^[6-9]/.test(digits)) {
      digits = "91" + digits;
    } else if (digits.length === 11 && /^0[6-9]/.test(digits)) {
      digits = "91" + digits.slice(1);
    } else if (digits.startsWith("0") && digits.length > 10) {
      digits = digits.replace(/^0+/, "");
    }
  }

  if (digits.length < 8 || digits.length > 15) return "";
  return digits;
}

function firstNameOf(lead) {
  const full = lead && lead.name ? String(lead.name).trim() : "";
  if (!full) return "there";
  return full.split(/\s+/)[0] || "there";
}

function resolveMeetUrl(lead, availabilityDefaultMeetUrl, config) {
  const candidate =
    (lead && lead.meetingUrl) ||
    availabilityDefaultMeetUrl ||
    (config && config.defaultMeetUrl) ||
    "";
  return String(candidate || "").trim();
}

function formatMeetLine(meetUrl) {
  return meetUrl
    ? `🎥 *Google Meet Link:* ${meetUrl}`
    : "📍 *Meeting Link:* Our team will share your Google Meet link shortly before the call.";
}

function buildMessages(lead, meetUrl, config) {
  const name = firstNameOf(lead);
  const bookingUrl = config.bookingUrl || DEFAULT_BOOKING_URL;
  const dateText = (lead && lead.dateLabel) || (lead && lead.dateISO) || "Scheduled date";
  const timeText = (lead && lead.timeSlot)
    ? `${lead.timeSlot}${lead.timezone ? ` (${lead.timezone})` : ""}`
    : "Scheduled time";
  const meetLine = buildMeetLine(meetUrl);

  return {
    welcome: [
      `Hi ${name}, welcome to *Adnan Aga — Brand Strategy & Design* ✨`,
      "",
      "We noticed you started setting up your brand consultation earlier — thank you for sharing your details.",
      "",
      "Whenever you're ready, lock in your 30-min strategy call slot directly here:",
      `👉 ${bookingUrl}`,
      "",
      "Warm regards,",
      "*Adnan Aga · Art Director & Brand Strategist*"
    ].join("\n"),

    drip2h: [
      `Hi ${name}, Adnan’s studio here 👋`,
      "",
      "We noticed you started setting up your *30-Min Brand Strategy Call* earlier — just checking in in case you got pulled away.",
      "",
      "A few consultation slots are still open this week. Pick a convenient time in 30 seconds:",
      `👉 ${bookingUrl}`
    ].join("\n"),

    drip24h: [
      `Hello ${name}, quick check-in before we finalize this week’s consultation calendar.`,
      "",
      "Are you still exploring brand strategy & visual identity support, or should we reconnect later this month?",
      "",
      "Whenever you’re ready, you can lock in your slot directly here:",
      `👉 ${bookingUrl}`
    ].join("\n"),

    bookedConfirm: [
      `Hello ${name}! Your *30-Min Brand Strategy Consultation* with *Adnan Aga* is officially confirmed. 🎉`,
      "",
      `📅 *Date:* ${dateText}`,
      `⏰ *Time:* ${timeText}`,
      meetLine,
      "",
      "*Quick prep note:* Please keep your current website, brand deck, or visual references handy — we’ll focus on clear direction and what your brand needs next.",
      "",
      "See you soon!",
      "*Adnan Aga · Strategy. Identity. Distinction.*"
    ].join("\n"),

    rem24h: [
      `Hi ${name}, friendly reminder for tomorrow ✨`,
      "",
      "Your *30-Min Brand Strategy Consultation* with *Adnan Aga* is coming up in *24 hours*:",
      `📅 *Date:* ${dateText}`,
      `⏰ *Time:* ${timeText}`,
      meetLine,
      "",
      "Looking forward to a sharp conversation about your brand!"
    ].join("\n"),

    rem5h: [
      `Hi ${name}, quick reminder — your *Brand Strategy Call* with *Adnan Aga* is in *5 hours*. ✨`,
      "",
      `⏰ *Time:* ${timeText}`,
      meetLine
    ].join("\n"),

    rem1h: [
      `⏰ Quick heads-up, ${name} — we’re starting in *1 hour* (${timeText}).`,
      "",
      meetLine
    ].join("\n"),

    rem5m: [
      `Hi ${name}, we’re going live in *5 minutes*! 👋`,
      "",
      "Adnan is joining shortly — please keep your call window ready.",
      meetLine
    ].join("\n")
  };
}

function buildMeetLine(meetUrl) {
  return formatMeetLine(meetUrl);
}

function buildAdminBookingAlert(lead, leadId) {
  const adminTime = lead.adminDateLabel && lead.adminTime
    ? `${lead.adminDateLabel} at ${lead.adminTime} (IST)`
    : (lead.dateLabel ? `${lead.dateLabel} at ${lead.timeSlot}` : "Scheduled");
  const visitorTime = lead.dateLabel && lead.timeSlot
    ? `${lead.dateLabel} at ${lead.timeSlot} (${lead.timezone || "Visitor TZ"})`
    : "-";
  return [
    "📅 *New Consultation Booked!*",
    "",
    `👤 *Name:* ${lead.name || "-"}`,
    `🏢 *Brand:* ${lead.company || "-"}`,
    `📞 *Phone:* ${lead.phone || "-"}`,
    `✉️ *Email:* ${lead.email || "-"}`,
    `🇮🇳 *Your Time:* ${adminTime}`,
    `🌍 *Client Time:* ${visitorTime}`,
    lead.website ? `🔗 *Website:* ${lead.website}` : null,
    `🆔 *Ref:* ${String(leadId || "").slice(-8).toUpperCase()}`
  ].filter(Boolean).join("\n");
}

function buildAdminLeadAlert(lead, leadId) {
  return [
    "👋 *New Partial Lead Captured*",
    "",
    `👤 *Name:* ${lead.name || "-"}`,
    `📞 *Phone:* ${lead.phone || "-"}`,
    `✉️ *Email:* ${lead.email || "-"}`,
    `🌍 *Timezone:* ${lead.timezone || "-"}`,
    `🆔 *Ref:* ${String(leadId || "").slice(-8).toUpperCase()}`
  ].join("\n");
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, Object.assign({}, options, { signal: controller.signal }));
    const raw = await res.text();
    let json = null;
    try {
      json = raw ? JSON.parse(raw) : null;
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json, raw };
  } finally {
    clearTimeout(timer);
  }
}

async function fbGet(path, config) {
  if (!config.dbSecret) throw new Error("Missing FIREBASE_DB_SECRET");
  const cleanPath = String(path).replace(/^\/+/, "");
  const url = `${config.dbUrl}/${cleanPath}.json?auth=${encodeURIComponent(config.dbSecret)}`;
  const res = await fetchJsonWithTimeout(url, { method: "GET" }, 10000);
  if (!res.ok) {
    throw new Error(`Firebase GET ${cleanPath} failed (${res.status})`);
  }
  return res.json;
}

async function fbPatch(path, body, config) {
  if (!config.dbSecret) throw new Error("Missing FIREBASE_DB_SECRET");
  const cleanPath = String(path).replace(/^\/+/, "");
  const url = `${config.dbUrl}/${cleanPath}.json?auth=${encodeURIComponent(config.dbSecret)}`;
  const res = await fetchJsonWithTimeout(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  }, 10000);
  if (!res.ok) {
    throw new Error(`Firebase PATCH ${cleanPath} failed (${res.status})`);
  }
  return res.json;
}

async function sendEvolutionText(number, text, config, evoOverride) {
  const apiUrl = (evoOverride && evoOverride.url) || config.evolutionUrl;
  const apiKey = (evoOverride && evoOverride.key) || config.evolutionKey;
  if (!apiKey) throw new Error("Missing EVOLUTION_API_KEY");
  const formatted = formatWhatsAppNumber(number);
  if (!formatted) {
    return { ok: false, skipped: true, reason: "invalid_phone" };
  }
  const res = await fetchJsonWithTimeout(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: apiKey
    },
    body: JSON.stringify({
      number: formatted,
      text
    })
  }, 12000);

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      reason: (res.json && res.json.message) || res.raw || `HTTP_${res.status}`
    };
  }
  return {
    ok: true,
    status: res.status,
    messageId: (res.json && res.json.key && res.json.key.id) || null
  };
}

/**
 * Computes which booked countdown reminders are already too late to fire
 * when a booking is created shortly before the slot starts.
 */
function computePreSkippedReminders(meetingMs, nowMs) {
  if (!Number.isFinite(meetingMs)) return {};
  const remaining = meetingMs - nowMs;
  const skips = {};
  if (remaining <= 23.75 * 3600000) skips.rem24h = "skipped";
  if (remaining <= 4.75 * 3600000) skips.rem5h = "skipped";
  if (remaining <= 50 * 60000) skips.rem1h = "skipped";
  if (remaining <= 3 * 60000) skips.rem5m = "skipped";
  return skips;
}

/**
 * Picks the next due Track B reminder key ("rem5m" | "rem1h" | "rem5h" | "rem24h") or null.
 */
function pickDueBookingReminder(meetingMs, sentMap, nowMs) {
  if (!Number.isFinite(meetingMs)) return null;
  const sent = sentMap || {};
  const remaining = meetingMs - nowMs;

  if (!sent.rem5m && remaining <= 6 * 60000 && remaining >= -2 * 60000) return "rem5m";
  if (!sent.rem1h && remaining <= 60 * 60000 && remaining > 10 * 60000) return "rem1h";
  if (!sent.rem5h && remaining <= 5 * 3600000 && remaining > 70 * 60000) return "rem5h";
  if (!sent.rem24h && remaining <= 24 * 3600000 && remaining > 5.5 * 3600000) return "rem24h";
  return null;
}

/**
 * Picks the next due Track A unbooked follow-up key ("welcome" | "drip2h" | "drip24h") or null.
 */
function pickDuePartialDrip(createdMs, sentMap, nowMs, updatedMs) {
  if (!Number.isFinite(createdMs) || createdMs <= 0) return null;
  const sent = sentMap || {};
  if (sent.supersededBy || sent.supersededAt) return null;
  const elapsedSinceCreate = nowMs - createdMs;
  const activityBase = Number.isFinite(updatedMs) && updatedMs > createdMs ? updatedMs : createdMs;
  const elapsedSinceActivity = nowMs - activityBase;

  if (!sent.welcome && elapsedSinceActivity >= 15 * 60000 && elapsedSinceCreate < 2 * 3600000) return "welcome";
  if (!sent.drip2h && elapsedSinceCreate >= 2 * 3600000 && elapsedSinceCreate < 24 * 3600000) return "drip2h";
  if (!sent.drip24h && elapsedSinceCreate >= 24 * 3600000 && elapsedSinceCreate <= 48 * 3600000) return "drip24h";
  return null;
}

function normalizeEmailKey(email) {
  const s = String(email || "").trim().toLowerCase();
  return s.includes("@") ? s : "";
}

/**
 * Indexes active booked/confirmed leads by normalized phone and email so one
 * contact never stays in both the unbooked recovery drip and booked flow.
 */
function buildBookedContactIndex(leadsMap, nowMs) {
  const phones = new Map();
  const emails = new Map();
  if (!leadsMap || typeof leadsMap !== "object") return { phones, emails };

  const cutoffOldMs = (nowMs || Date.now()) - 7 * 86400000;
  for (const [id, lead] of Object.entries(leadsMap)) {
    if (!lead || typeof lead !== "object") continue;
    if (lead.deletedAt || (lead.status !== "booked" && lead.status !== "confirmed")) continue;
    const meetingMs = lead.utcISO ? Date.parse(lead.utcISO) : NaN;
    if (Number.isFinite(meetingMs) && meetingMs < cutoffOldMs) continue;

    const pKey = formatWhatsAppNumber(lead.phone, lead.timezone);
    const eKey = normalizeEmailKey(lead.email);
    if (pKey && !phones.has(pKey)) phones.set(pKey, id);
    if (eKey && !emails.has(eKey)) emails.set(eKey, id);
  }
  return { phones, emails };
}

function findMatchingBookedLeadId(lead, bookedIndex) {
  if (!lead || !bookedIndex) return "";
  const pKey = formatWhatsAppNumber(lead.phone, lead.timezone);
  if (pKey && bookedIndex.phones.has(pKey)) return bookedIndex.phones.get(pKey);
  const eKey = normalizeEmailKey(lead.email);
  if (eKey && bookedIndex.emails.has(eKey)) return bookedIndex.emails.get(eKey);
  return "";
}

module.exports = {
  getConfig,
  formatWhatsAppNumber,
  normalizeEmailKey,
  resolveMeetUrl,
  buildMessages,
  buildAdminBookingAlert,
  buildAdminLeadAlert,
  fbGet,
  fbPatch,
  sendEvolutionText,
  computePreSkippedReminders,
  pickDueBookingReminder,
  pickDuePartialDrip,
  buildBookedContactIndex,
  findMatchingBookedLeadId
};

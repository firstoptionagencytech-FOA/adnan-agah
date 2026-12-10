const {
  getConfig,
  formatWhatsAppNumber,
  normalizeEmailKey,
  resolveMeetUrl,
  fbGet,
  fbPatch,
  computePreSkippedReminders
} = require("./_wa-lib");
const { getEmailConfig, isEmailConfigured } = require("./_email-lib");
const { dispatchEventChannels, dispatchAdminNotifications } = require("./_notify");

async function suppressMatchingPartialLeads(bookedLeadId, bookedLead, waConfig, emailEnabled, nowMs) {
  const pKey = formatWhatsAppNumber(bookedLead.phone, bookedLead.timezone);
  const eKey = normalizeEmailKey(bookedLead.email);
  if (!pKey && !eKey) return;

  const leadsMap = await fbGet("leads", waConfig).catch(() => null);
  if (!leadsMap || typeof leadsMap !== "object") return;

  const jobs = [];
  for (const [otherId, other] of Object.entries(leadsMap)) {
    if (!other || typeof other !== "object" || otherId === bookedLeadId) continue;
    if (other.deletedAt || other.status !== "partial") continue;

    const otherPhone = formatWhatsAppNumber(other.phone, other.timezone);
    const otherEmail = normalizeEmailKey(other.email);
    const matches = Boolean((pKey && otherPhone === pKey) || (eKey && otherEmail === eKey));
    if (!matches) continue;

    const waSent = other.waSent || {};
    const emailSent = other.emailSent || {};
    if (!waSent.supersededBy) {
      jobs.push(fbPatch(`leads/${otherId}/waSent`, { supersededBy: bookedLeadId, supersededAt: nowMs }, waConfig).catch(() => {}));
    }
    if (emailEnabled && !emailSent.supersededBy) {
      jobs.push(fbPatch(`leads/${otherId}/emailSent`, { supersededBy: bookedLeadId, supersededAt: nowMs }, waConfig).catch(() => {}));
    }
  }
  if (jobs.length) await Promise.all(jobs);
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  if (!body || typeof body !== "object") {
    return res.status(400).json({ ok: false, error: "Invalid JSON payload" });
  }

  const action = body.action === "booked" ? "booked" : (body.action === "welcome" ? "welcome" : "");
  const leadId = typeof body.leadId === "string" ? body.leadId.trim() : "";
  const draftToken = typeof body.draftToken === "string" ? body.draftToken.trim() : "";

  if (!action || !leadId || !draftToken || leadId.includes("/") || leadId.includes(".")) {
    return res.status(400).json({ ok: false, error: "Missing or invalid trigger parameters" });
  }

  // Immediate Step-1 welcome is deferred to the 15-minute grace window in wa-cron
  // so active visitors are never sent a "finish booking" nudge mid-checkout.
  if (action === "welcome") {
    return res.status(200).json({ ok: true, skipped: true, reason: "deferred_to_15m_grace_window" });
  }

  const waConfig = getConfig();
  const emailConfig = getEmailConfig();
  const emailEnabled = isEmailConfigured(emailConfig);
  const hasAnyChannel = Boolean(waConfig.evolutionKey || emailEnabled);
  if (!waConfig.dbSecret || !hasAnyChannel) {
    return res.status(200).json({ ok: false, skipped: true, reason: "automation_env_not_configured" });
  }

  try {
    const lead = await fbGet(`leads/${leadId}`, waConfig);
    if (!lead || lead.draftToken !== draftToken) {
      return res.status(403).json({ ok: false, error: "Invalid lead token" });
    }
    if (lead.deletedAt || lead.status === "deleted" || lead.status === "cancelled") {
      return res.status(200).json({ ok: true, skipped: true, reason: "lead_inactive" });
    }
    if (lead.status !== "booked" && lead.status !== "confirmed") {
      return res.status(200).json({ ok: true, skipped: true, reason: "lead_not_booked" });
    }

    const now = Date.now();
    const defaultMeet = await fbGet("availability/defaultMeetUrl", waConfig).catch(() => "");
    const meetUrl = resolveMeetUrl(lead, defaultMeet, waConfig);

    const meetingMs = Date.parse(lead.utcISO || "");
    const preSkips = computePreSkippedReminders(meetingMs, now);
    const waSent = lead.waSent || {};
    const emailSent = lead.emailSent || {};

    const extraWaPatch = {};
    const extraEmailPatch = {};
    for (const [k, v] of Object.entries(preSkips)) {
      if (!waSent[k]) extraWaPatch[k] = v;
      if (emailEnabled && !emailSent[k]) extraEmailPatch[k] = v;
    }

    const [result] = await Promise.all([
      dispatchEventChannels({
        leadId,
        lead,
        eventKey: "bookedConfirm",
        meetUrl,
        waConfig,
        emailConfig,
        extraWaPatch,
        extraEmailPatch,
        nowMs: now
      }),
      suppressMatchingPartialLeads(leadId, lead, waConfig, emailEnabled, now)
    ]);

    await dispatchAdminNotifications({
      leadId,
      lead,
      adminKey: "adminBooked",
      meetUrl,
      waConfig,
      emailConfig,
      nowMs: now
    });

    return res.status(200).json({
      ok: true,
      action,
      waSent: result.waSentOk,
      emailSent: result.emailSentOk
    });
  } catch (err) {
    console.error("wa-trigger error:", err && err.message ? err.message : err);
    return res.status(200).json({ ok: false, reason: "internal_error" });
  }
};

const {
  getConfig,
  resolveMeetUrl,
  fbGet,
  computePreSkippedReminders
} = require("./_wa-lib");
const { getEmailConfig, isEmailConfigured } = require("./_email-lib");
const { dispatchEventChannels, dispatchAdminNotifications } = require("./_notify");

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

  const waConfig = getConfig();
  const emailConfig = getEmailConfig();
  const hasAnyChannel = Boolean(waConfig.evolutionKey || isEmailConfigured(emailConfig));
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

    const now = Date.now();
    const defaultMeet = await fbGet("availability/defaultMeetUrl", waConfig).catch(() => "");
    const meetUrl = resolveMeetUrl(lead, defaultMeet, waConfig);

    if (action === "welcome") {
      if (lead.status !== "partial") {
        return res.status(200).json({ ok: true, skipped: true, reason: "already_progressed" });
      }
      const result = await dispatchEventChannels({
        leadId,
        lead,
        eventKey: "welcome",
        meetUrl,
        waConfig,
        emailConfig,
        nowMs: now
      });
      await dispatchAdminNotifications({
        leadId,
        lead,
        adminKey: "adminWelcome",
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
    }

    if (lead.status !== "booked" && lead.status !== "confirmed") {
      return res.status(200).json({ ok: true, skipped: true, reason: "lead_not_booked" });
    }

    const meetingMs = Date.parse(lead.utcISO || "");
    const preSkips = computePreSkippedReminders(meetingMs, now);
    const waSent = lead.waSent || {};
    const emailSent = lead.emailSent || {};

    const extraWaPatch = {};
    const extraEmailPatch = {};
    for (const [k, v] of Object.entries(preSkips)) {
      if (!waSent[k]) extraWaPatch[k] = v;
      if (isEmailConfigured(emailConfig) && !emailSent[k]) extraEmailPatch[k] = v;
    }

    const result = await dispatchEventChannels({
      leadId,
      lead,
      eventKey: "bookedConfirm",
      meetUrl,
      waConfig,
      emailConfig,
      extraWaPatch,
      extraEmailPatch,
      nowMs: now
    });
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

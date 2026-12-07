const {
  getConfig,
  formatWhatsAppNumber,
  resolveMeetUrl,
  buildMessages,
  buildAdminBookingAlert,
  buildAdminLeadAlert,
  fbGet,
  fbPatch,
  sendEvolutionText,
  computePreSkippedReminders
} = require("./_wa-lib");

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

  const config = getConfig();
  if (!config.dbSecret || !config.evolutionKey) {
    return res.status(200).json({ ok: false, skipped: true, reason: "automation_env_not_configured" });
  }

  try {
    const lead = await fbGet(`leads/${leadId}`, config);
    if (!lead || lead.draftToken !== draftToken) {
      return res.status(403).json({ ok: false, error: "Invalid lead token" });
    }
    if (lead.deletedAt || lead.status === "deleted" || lead.status === "cancelled") {
      return res.status(200).json({ ok: true, skipped: true, reason: "lead_inactive" });
    }

    const clientNumber = formatWhatsAppNumber(lead.phone, lead.timezone);
    if (!clientNumber) {
      return res.status(200).json({ ok: false, skipped: true, reason: "invalid_phone" });
    }

    const sent = lead.waSent || {};
    const now = Date.now();
    const defaultMeet = await fbGet("availability/defaultMeetUrl", config).catch(() => "");
    const meetUrl = resolveMeetUrl(lead, defaultMeet, config);
    const msgs = buildMessages(lead, meetUrl, config);
    const patch = {};

    if (action === "welcome") {
      if (lead.status !== "partial") {
        return res.status(200).json({ ok: true, skipped: true, reason: "already_progressed" });
      }
      if (!sent.welcome) {
        const waRes = await sendEvolutionText(clientNumber, msgs.welcome, config);
        if (waRes.ok) {
          patch.welcome = now;
          if (waRes.messageId) patch.welcomeMsgId = waRes.messageId;
        }
      }
      if (config.adminPhone && !sent.adminWelcome) {
        const adminRes = await sendEvolutionText(config.adminPhone, buildAdminLeadAlert(lead, leadId), config);
        if (adminRes.ok) patch.adminWelcome = now;
      }
    } else if (action === "booked") {
      if (lead.status !== "booked" && lead.status !== "confirmed") {
        return res.status(200).json({ ok: true, skipped: true, reason: "lead_not_booked" });
      }
      const meetingMs = Date.parse(lead.utcISO || "");
      const preSkips = computePreSkippedReminders(meetingMs, now);
      for (const [k, v] of Object.entries(preSkips)) {
        if (!sent[k]) patch[k] = v;
      }

      if (!sent.bookedConfirm) {
        const waRes = await sendEvolutionText(clientNumber, msgs.bookedConfirm, config);
        if (waRes.ok) {
          patch.bookedConfirm = now;
          if (waRes.messageId) patch.bookedConfirmMsgId = waRes.messageId;
        }
      }
      if (config.adminPhone && !sent.adminBooked) {
        const adminRes = await sendEvolutionText(config.adminPhone, buildAdminBookingAlert(lead, leadId), config);
        if (adminRes.ok) patch.adminBooked = now;
      }
    }

    if (Object.keys(patch).length > 0) {
      await fbPatch(`leads/${leadId}/waSent`, patch, config);
    }

    return res.status(200).json({ ok: true, action, updated: Object.keys(patch) });
  } catch (err) {
    console.error("wa-trigger error:", err && err.message ? err.message : err);
    return res.status(200).json({ ok: false, reason: "internal_error" });
  }
};

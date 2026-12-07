const crypto = require("crypto");
const {
  getConfig,
  formatWhatsAppNumber,
  resolveMeetUrl,
  buildMessages,
  fbGet,
  fbPatch,
  sendEvolutionText,
  pickDueBookingReminder,
  pickDuePartialDrip
} = require("./_wa-lib");

function isAuthorizedCron(req, secret) {
  if (!secret) return false;
  const queryKey = req.query && typeof req.query.key === "string" ? req.query.key : "";
  const headerKey = typeof req.headers["x-cron-secret"] === "string" ? req.headers["x-cron-secret"] : "";
  const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  const bearerKey = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  const candidate = queryKey || headerKey || bearerKey;
  if (!candidate) return false;

  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const config = getConfig();
  if (!config.cronSecret) {
    return res.status(503).json({ ok: false, error: "CRON_SECRET is not configured" });
  }
  if (!isAuthorizedCron(req, config.cronSecret)) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  if (!config.dbSecret || !config.evolutionKey) {
    return res.status(200).json({ ok: false, skipped: true, reason: "automation_env_not_configured" });
  }

  const now = Date.now();
  const summary = {
    ok: true,
    checkedAt: new Date(now).toISOString(),
    checkedLeads: 0,
    sentCount: 0,
    sent: [],
    errors: 0
  };

  try {
    const [leadsMap, defaultMeet] = await Promise.all([
      fbGet("leads", config),
      fbGet("availability/defaultMeetUrl", config).catch(() => "")
    ]);

    if (!leadsMap || typeof leadsMap !== "object") {
      return res.status(200).json(summary);
    }

    const entries = Object.entries(leadsMap);
    for (const [leadId, lead] of entries) {
      if (!lead || typeof lead !== "object") continue;
      if (lead.deletedAt || lead.status === "deleted" || lead.status === "cancelled" || lead.status === "completed") {
        continue;
      }

      const clientNumber = formatWhatsAppNumber(lead.phone, lead.timezone);
      if (!clientNumber) continue;

      summary.checkedLeads++;
      const sent = lead.waSent || {};
      const createdMs = Number(lead.createdAt || lead.updatedAt || 0);
      const updatedMs = Number(lead.updatedAt || lead.createdAt || 0);
      const hasPriorAutomation = Boolean(sent.welcome || sent.bookedConfirm);

      if (!hasPriorAutomation && updatedMs < config.automationCutoffMs && createdMs < config.automationCutoffMs) {
        continue;
      }

      const meetUrl = resolveMeetUrl(lead, defaultMeet, config);
      const msgs = buildMessages(lead, meetUrl, config);

      try {
        if (lead.status === "partial") {
          const dueKey = pickDuePartialDrip(createdMs, sent, now);
          if (dueKey && msgs[dueKey]) {
            const waRes = await sendEvolutionText(clientNumber, msgs[dueKey], config);
            if (waRes.ok) {
              const patch = { [dueKey]: now };
              if (waRes.messageId) patch[`${dueKey}MsgId`] = waRes.messageId;
              await fbPatch(`leads/${leadId}/waSent`, patch, config);
              summary.sentCount++;
              summary.sent.push({ leadId, track: "A", key: dueKey });
            } else {
              summary.errors++;
            }
          }
        } else if (lead.status === "booked" || lead.status === "confirmed") {
          const meetingMs = Date.parse(lead.utcISO || "");
          if (!Number.isFinite(meetingMs)) continue;

          // Fallback confirmation if instant trigger failed/offline right at booking
          if (!sent.bookedConfirm && meetingMs > now) {
            const confirmRes = await sendEvolutionText(clientNumber, msgs.bookedConfirm, config);
            if (confirmRes.ok) {
              const cPatch = { bookedConfirm: now };
              if (confirmRes.messageId) cPatch.bookedConfirmMsgId = confirmRes.messageId;
              await fbPatch(`leads/${leadId}/waSent`, cPatch, config);
              sent.bookedConfirm = now;
              summary.sentCount++;
              summary.sent.push({ leadId, track: "B", key: "bookedConfirm" });
            } else {
              summary.errors++;
            }
          }

          const dueRem = pickDueBookingReminder(meetingMs, sent, now);
          if (dueRem && msgs[dueRem]) {
            const remRes = await sendEvolutionText(clientNumber, msgs[dueRem], config);
            if (remRes.ok) {
              const patch = { [dueRem]: now };
              if (remRes.messageId) patch[`${dueRem}MsgId`] = remRes.messageId;
              await fbPatch(`leads/${leadId}/waSent`, patch, config);
              summary.sentCount++;
              summary.sent.push({ leadId, track: "B", key: dueRem });
            } else {
              summary.errors++;
            }
          }
        }
      } catch (leadErr) {
        summary.errors++;
        console.error(`wa-cron lead ${leadId} error:`, leadErr && leadErr.message ? leadErr.message : leadErr);
      }
    }

    return res.status(200).json(summary);
  } catch (err) {
    console.error("wa-cron fatal:", err && err.message ? err.message : err);
    return res.status(200).json({ ok: false, error: "cron_execution_error" });
  }
};

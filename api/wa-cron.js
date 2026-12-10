const crypto = require("crypto");
const {
  getConfig,
  formatWhatsAppNumber,
  normalizeEmailKey,
  resolveMeetUrl,
  fbGet,
  fbPatch,
  pickDueBookingReminder,
  pickDuePartialDrip,
  buildBookedContactIndex,
  findMatchingBookedLeadId
} = require("./_wa-lib");
const { getEmailConfig, isEmailConfigured } = require("./_email-lib");
const { dispatchEventChannels, dispatchAdminNotifications } = require("./_notify");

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

  const waConfig = getConfig();
  const emailConfig = getEmailConfig();
  const waEnabled = Boolean(waConfig.evolutionKey);
  const emailEnabled = isEmailConfigured(emailConfig);

  if (!waConfig.cronSecret) {
    return res.status(503).json({ ok: false, error: "CRON_SECRET is not configured" });
  }
  if (!isAuthorizedCron(req, waConfig.cronSecret)) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  if (!waConfig.dbSecret || (!waEnabled && !emailEnabled)) {
    return res.status(200).json({ ok: false, skipped: true, reason: "automation_env_not_configured" });
  }

  const now = Date.now();
  const summary = {
    ok: true,
    checkedAt: new Date(now).toISOString(),
    channels: { whatsapp: waEnabled, email: emailEnabled },
    checkedLeads: 0,
    suppressedPartials: 0,
    waSentCount: 0,
    emailSentCount: 0,
    sent: [],
    errors: 0
  };

  try {
    const [leadsMap, defaultMeet] = await Promise.all([
      fbGet("leads", waConfig),
      fbGet("availability/defaultMeetUrl", waConfig).catch(() => "")
    ]);

    if (!leadsMap || typeof leadsMap !== "object") {
      return res.status(200).json(summary);
    }

    const bookedIndex = buildBookedContactIndex(leadsMap, now);
    const activePartialEntries = [];

    // First pass: process all active booked/confirmed meetings (Track B) and collect partials
    for (const [leadId, lead] of Object.entries(leadsMap)) {
      if (!lead || typeof lead !== "object") continue;
      if (lead.deletedAt || lead.status === "deleted" || lead.status === "cancelled" || lead.status === "completed") {
        continue;
      }

      summary.checkedLeads++;
      const waSent = lead.waSent || {};
      const emailSent = lead.emailSent || {};
      const createdMs = Number(lead.createdAt || lead.updatedAt || 0);
      const updatedMs = Number(lead.updatedAt || lead.createdAt || 0);
      const hasPriorAutomation = Boolean(
        waSent.welcome || waSent.bookedConfirm || emailSent.welcome || emailSent.bookedConfirm
      );

      if (!hasPriorAutomation && updatedMs < waConfig.automationCutoffMs && createdMs < waConfig.automationCutoffMs) {
        continue;
      }

      if (lead.status === "partial") {
        activePartialEntries.push([leadId, lead]);
        continue;
      }

      if (lead.status === "booked" || lead.status === "confirmed") {
        const meetUrl = resolveMeetUrl(lead, defaultMeet, waConfig);
        const meetingMs = Date.parse(lead.utcISO || "");
        if (!Number.isFinite(meetingMs)) continue;

        try {
          if (meetingMs > now && ((waEnabled && !waSent.bookedConfirm) || (emailEnabled && !emailSent.bookedConfirm))) {
            const cRes = await dispatchEventChannels({
              leadId,
              lead,
              eventKey: "bookedConfirm",
              meetUrl,
              waConfig,
              emailConfig,
              nowMs: now
            });
            if (cRes.waSentOk) {
              summary.waSentCount++;
              waSent.bookedConfirm = now;
            }
            if (cRes.emailSentOk) {
              summary.emailSentCount++;
              emailSent.bookedConfirm = now;
            }
            if (cRes.waSentOk || cRes.emailSentOk) {
              summary.sent.push({ leadId, track: "B", key: "bookedConfirm", wa: cRes.waSentOk, email: cRes.emailSentOk });
              await dispatchAdminNotifications({
                leadId,
                lead,
                adminKey: "adminBooked",
                meetUrl,
                waConfig,
                emailConfig,
                nowMs: now
              });
            }
          }

          const waRem = waEnabled ? pickDueBookingReminder(meetingMs, waSent, now) : null;
          const emailRem = emailEnabled ? pickDueBookingReminder(meetingMs, emailSent, now) : null;
          const remKey = waRem || emailRem;
          if (remKey) {
            const rRes = await dispatchEventChannels({
              leadId,
              lead,
              eventKey: remKey,
              meetUrl,
              waConfig,
              emailConfig,
              nowMs: now
            });
            if (rRes.waSentOk) summary.waSentCount++;
            if (rRes.emailSentOk) summary.emailSentCount++;
            if (rRes.waSentOk || rRes.emailSentOk) {
              summary.sent.push({ leadId, track: "B", key: remKey, wa: rRes.waSentOk, email: rRes.emailSentOk });
            }
          }
        } catch (leadErr) {
          summary.errors++;
          console.error(`wa-cron booked lead ${leadId} error:`, leadErr && leadErr.message ? leadErr.message : leadErr);
        }
      }
    }

    // Second pass: strictly deduplicate partial leads (already-sent first, then newest activity)
    activePartialEntries.sort((a, b) => {
      const aHasSent = Boolean((a[1].waSent && a[1].waSent.welcome) || (a[1].emailSent && a[1].emailSent.welcome));
      const bHasSent = Boolean((b[1].waSent && b[1].waSent.welcome) || (b[1].emailSent && b[1].emailSent.welcome));
      if (aHasSent !== bHasSent) return aHasSent ? -1 : 1;
      const aTime = Number(a[1].updatedAt || a[1].createdAt || 0);
      const bTime = Number(b[1].updatedAt || b[1].createdAt || 0);
      return bTime - aTime;
    });

    const seenPartialPhones = new Set();
    const seenPartialEmails = new Set();

    for (const [leadId, lead] of activePartialEntries) {
      const waSent = lead.waSent || {};
      const emailSent = lead.emailSent || {};

      try {
        if (waSent.supersededBy || emailSent.supersededBy) continue;

        const bookedMatchId = findMatchingBookedLeadId(lead, bookedIndex);
        if (bookedMatchId) {
          await Promise.all([
            fbPatch(`leads/${leadId}/waSent`, { supersededBy: bookedMatchId, supersededAt: now }, waConfig),
            emailEnabled ? fbPatch(`leads/${leadId}/emailSent`, { supersededBy: bookedMatchId, supersededAt: now }, waConfig) : Promise.resolve()
          ]);
          summary.suppressedPartials++;
          continue;
        }

        const pKey = formatWhatsAppNumber(lead.phone, lead.timezone);
        const eKey = normalizeEmailKey(lead.email);
        const isDuplicatePartial = Boolean((pKey && seenPartialPhones.has(pKey)) || (eKey && seenPartialEmails.has(eKey)));
        if (isDuplicatePartial) {
          await Promise.all([
            fbPatch(`leads/${leadId}/waSent`, { supersededBy: "duplicate_partial", supersededAt: now }, waConfig),
            emailEnabled ? fbPatch(`leads/${leadId}/emailSent`, { supersededBy: "duplicate_partial", supersededAt: now }, waConfig) : Promise.resolve()
          ]);
          summary.suppressedPartials++;
          continue;
        }
        if (pKey) seenPartialPhones.add(pKey);
        if (eKey) seenPartialEmails.add(eKey);

        const createdMs = Number(lead.createdAt || lead.updatedAt || 0);
        const updatedMs = Number(lead.updatedAt || lead.createdAt || 0);
        const waDue = waEnabled ? pickDuePartialDrip(createdMs, waSent, now, updatedMs) : null;
        const emailDue = emailEnabled ? pickDuePartialDrip(createdMs, emailSent, now, updatedMs) : null;
        const eventKey = waDue || emailDue;
        if (eventKey) {
          const meetUrl = resolveMeetUrl(lead, defaultMeet, waConfig);
          const r = await dispatchEventChannels({
            leadId,
            lead,
            eventKey,
            meetUrl,
            waConfig,
            emailConfig,
            nowMs: now
          });
          if (r.waSentOk) summary.waSentCount++;
          if (r.emailSentOk) summary.emailSentCount++;
          if (r.waSentOk || r.emailSentOk) {
            summary.sent.push({ leadId, track: "A", key: eventKey, wa: r.waSentOk, email: r.emailSentOk });
            if (eventKey === "welcome") {
              await dispatchAdminNotifications({
                leadId,
                lead,
                adminKey: "adminWelcome",
                meetUrl,
                waConfig,
                emailConfig,
                nowMs: now
              });
            }
          }
        }
      } catch (leadErr) {
        summary.errors++;
        console.error(`wa-cron partial lead ${leadId} error:`, leadErr && leadErr.message ? leadErr.message : leadErr);
      }
    }

    return res.status(200).json(summary);
  } catch (err) {
    console.error("wa-cron fatal:", err && err.message ? err.message : err);
    return res.status(200).json({ ok: false, error: "cron_execution_error" });
  }
};

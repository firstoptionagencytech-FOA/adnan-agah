const {
  formatWhatsAppNumber,
  buildMessages,
  buildAdminBookingAlert,
  buildAdminLeadAlert,
  fbPatch,
  sendEvolutionText
} = require("./_wa-lib");
const {
  isEmailConfigured,
  isValidEmail,
  buildEmailTemplates,
  buildAdminEmail,
  sendGmailMessage
} = require("./_email-lib");

/**
 * Dispatches WhatsApp + Gmail in parallel for a client funnel event key
 * and writes non-blocking waSent / emailSent state independently to Firebase.
 */
async function dispatchEventChannels({
  leadId,
  lead,
  eventKey,
  meetUrl,
  waConfig,
  emailConfig,
  extraWaPatch,
  extraEmailPatch,
  nowMs
}) {
  const now = nowMs || Date.now();
  const waSent = lead.waSent || {};
  const emailSent = lead.emailSent || {};

  const clientPhone = formatWhatsAppNumber(lead.phone, lead.timezone);
  const clientEmail = isValidEmail(lead.email) ? String(lead.email).trim() : "";

  const waMsgs = buildMessages(lead, meetUrl, waConfig);
  const emailMsgs = buildEmailTemplates(lead, leadId, meetUrl, waConfig);

  const shouldSendWa = Boolean(clientPhone && !waSent[eventKey] && waMsgs[eventKey] && waConfig.evolutionKey);
  const shouldSendEmail = Boolean(clientEmail && !emailSent[eventKey] && emailMsgs[eventKey] && isEmailConfigured(emailConfig));

  const [waRes, emailRes] = await Promise.all([
    shouldSendWa
      ? sendEvolutionText(clientPhone, waMsgs[eventKey], waConfig).catch((e) => ({ ok: false, reason: e.message }))
      : Promise.resolve({ skipped: true }),
    shouldSendEmail
      ? sendGmailMessage(Object.assign({ to: clientEmail }, emailMsgs[eventKey]), emailConfig).catch((e) => {
        console.error(`Client email (${eventKey}) failed:`, e && e.message ? e.message : e);
        return { ok: false, reason: e && e.message ? e.message : "send_failed" };
      })
      : Promise.resolve({ skipped: true })
  ]);

  const waPatch = Object.assign({}, extraWaPatch || {});
  if (waRes && waRes.ok) {
    waPatch[eventKey] = now;
    if (waRes.messageId) waPatch[`${eventKey}MsgId`] = waRes.messageId;
  }

  const emailPatch = Object.assign({}, extraEmailPatch || {});
  if (emailRes && emailRes.ok) {
    emailPatch[eventKey] = now;
    if (emailRes.messageId) emailPatch[`${eventKey}MsgId`] = emailRes.messageId;
  }

  await Promise.all([
    Object.keys(waPatch).length ? fbPatch(`leads/${leadId}/waSent`, waPatch, waConfig) : Promise.resolve(),
    Object.keys(emailPatch).length ? fbPatch(`leads/${leadId}/emailSent`, emailPatch, waConfig) : Promise.resolve()
  ]);

  return {
    waSentOk: Boolean(waRes && waRes.ok),
    emailSentOk: Boolean(emailRes && emailRes.ok),
    waPatch,
    emailPatch
  };
}

/**
 * Dispatches instant Admin alerts via WhatsApp & Gmail independently.
 */
async function dispatchAdminNotifications({
  leadId,
  lead,
  adminKey, // "adminWelcome" | "adminBooked"
  meetUrl,
  waConfig,
  emailConfig,
  nowMs
}) {
  const now = nowMs || Date.now();
  const waSent = lead.waSent || {};
  const emailSent = lead.emailSent || {};

  const shouldAdminWa = Boolean(waConfig.adminPhone && waConfig.adminEvolutionKey && !waSent[adminKey]);
  const shouldAdminEmail = Boolean(isEmailConfigured(emailConfig) && isValidEmail(emailConfig.adminEmail) && !emailSent[adminKey]);

  if (!shouldAdminWa && !shouldAdminEmail) return;

  const waText = adminKey === "adminBooked"
    ? buildAdminBookingAlert(lead, leadId)
    : buildAdminLeadAlert(lead, leadId);
  const emailPayload = buildAdminEmail(lead, leadId, adminKey, meetUrl);

  const [waRes, emailRes] = await Promise.all([
    shouldAdminWa
      ? sendEvolutionText(waConfig.adminPhone, waText, waConfig, {
        url: waConfig.adminEvolutionUrl,
        key: waConfig.adminEvolutionKey
      }).catch(() => ({ ok: false }))
      : Promise.resolve({ skipped: true }),
    shouldAdminEmail
      ? sendGmailMessage(Object.assign({ to: emailConfig.adminEmail }, emailPayload), emailConfig).catch((e) => {
        console.error(`Admin email (${adminKey}) failed:`, e && e.message ? e.message : e);
        return { ok: false };
      })
      : Promise.resolve({ skipped: true })
  ]);

  await Promise.all([
    waRes && waRes.ok ? fbPatch(`leads/${leadId}/waSent`, { [adminKey]: now }, waConfig) : Promise.resolve(),
    emailRes && emailRes.ok ? fbPatch(`leads/${leadId}/emailSent`, { [adminKey]: now }, waConfig) : Promise.resolve()
  ]);
}

module.exports = {
  dispatchEventChannels,
  dispatchAdminNotifications
};

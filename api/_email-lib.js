const nodemailer = require("nodemailer");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
let cachedTransportKey = "";
let cachedTransporter = null;

function getEmailConfig() {
  const gmailUser = (process.env.GMAIL_USER || "").trim();
  const gmailAppPassword = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "").trim();
  const fromName = (process.env.EMAIL_FROM_NAME || "Adnan Aga · Brand Strategy & Design").trim();
  const adminEmail = (process.env.ADMIN_EMAIL || gmailUser).trim();
  const replyTo = (process.env.EMAIL_REPLY_TO || adminEmail || gmailUser).trim();
  return {
    gmailUser,
    gmailAppPassword,
    fromName,
    adminEmail,
    replyTo
  };
}

function isEmailConfigured(cfg) {
  return Boolean(cfg && cfg.gmailUser && cfg.gmailAppPassword);
}

function isValidEmail(addr) {
  return Boolean(addr && EMAIL_RE.test(String(addr).trim()));
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function firstNameOf(lead) {
  const full = lead && lead.name ? String(lead.name).trim() : "";
  if (!full) return "there";
  return full.split(/\s+/)[0] || "there";
}

function formatIcsUtc(ms) {
  const d = new Date(ms);
  const p = (n) => (n < 10 ? "0" + n : String(n));
  return (
    d.getUTCFullYear() +
    p(d.getUTCMonth() + 1) +
    p(d.getUTCDate()) +
    "T" +
    p(d.getUTCHours()) +
    p(d.getUTCMinutes()) +
    "00Z"
  );
}

function escapeIcsText(str) {
  return String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function buildIcsAttachment(lead, leadId, meetUrl) {
  const startMs = Date.parse((lead && lead.utcISO) || "");
  if (!Number.isFinite(startMs)) return null;
  const endMs = startMs + 30 * 60000;
  const uidSafe = String(leadId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, "");
  const locationLine = meetUrl ? meetUrl : "Video Call (Link shared prior to meeting)";
  const descriptionParts = [
    `30-Min Brand Strategy Consultation with Adnan Aga`,
    lead && lead.company ? `Company: ${lead.company}` : "",
    meetUrl ? `Join Google Meet: ${meetUrl}` : ""
  ].filter(Boolean).join("\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Adnan Aga//Brand Consultation//EN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:adnan-aga-${uidSafe}@agaadnan.com`,
    `DTSTAMP:${formatIcsUtc(Date.now())}`,
    `DTSTART:${formatIcsUtc(startMs)}`,
    `DTEND:${formatIcsUtc(endMs)}`,
    `SUMMARY:${escapeIcsText(`Brand Strategy Consultation — Adnan Aga (${firstNameOf(lead)})`)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts)}`,
    `LOCATION:${escapeIcsText(locationLine)}`,
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");

  return {
    filename: "adnan-aga-consultation.ics",
    content: ics,
    contentType: "text/calendar; charset=utf-8; method=REQUEST"
  };
}

function wrapExecutiveHtml({ preheader, eyebrow, heading, bodyHtml, detailsRows, ctaLabel, ctaUrl }) {
  const safePre = escapeHtml(preheader || "");
  const safeEyebrow = escapeHtml(eyebrow || "Adnan Aga · Brand Strategy & Design");
  const safeHeading = escapeHtml(heading || "");

  const detailsBlock = Array.isArray(detailsRows) && detailsRows.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background:#F5F2EB;border:1px solid #DCD6C8;border-radius:12px;">
        ${detailsRows.map((row) => `
          <tr>
            <td style="padding:10px 16px;border-bottom:1px solid #E5DFD2;font-family:'Hanken Grotesk',Arial,sans-serif;font-size:13px;color:#3A4B44;width:130px;font-weight:700;">${escapeHtml(row.label)}</td>
            <td style="padding:10px 16px;border-bottom:1px solid #E5DFD2;font-family:'Hanken Grotesk',Arial,sans-serif;font-size:14px;color:#182722;font-weight:600;">${row.html || escapeHtml(row.value)}</td>
          </tr>`).join("")}
      </table>`
    : "";

  const ctaBlock = ctaLabel && ctaUrl
    ? `<div style="margin:24px 0 8px;">
        <a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener" style="display:inline-block;background:#192B26;color:#DCE7A4;text-decoration:none;font-family:'Hanken Grotesk',Arial,sans-serif;font-weight:700;font-size:14px;padding:13px 24px;border-radius:999px;">${escapeHtml(ctaLabel)} &rarr;</a>
      </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background:#F5F2EB;color:#182722;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePre}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F5F2EB;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#FFFFFF;border:1px solid #DCD6C8;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:#192B26;padding:22px 26px;">
              <div style="font-family:'Hanken Grotesk',Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#DCE7A4;">${safeEyebrow}</div>
              <h1 style="margin:8px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.25;font-weight:700;color:#F5F2EB;">${safeHeading}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;font-family:'Hanken Grotesk',Arial,sans-serif;font-size:15px;line-height:1.6;color:#182722;">
              ${bodyHtml}
              ${detailsBlock}
              ${ctaBlock}
              <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #E5DFD2;font-size:13px;color:#3A4B44;">
                Warm regards,<br>
                <strong style="color:#182722;">Adnan Aga</strong><br>
                Independent Art Director &amp; Brand Strategist &middot; UK, Ireland &amp; UAE
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildEmailTemplates(lead, leadId, meetUrl, waConfig) {
  const name = firstNameOf(lead);
  const safeName = escapeHtml(name);
  const bookingUrl = (waConfig && waConfig.bookingUrl) || "https://adnan-rose.vercel.app/book-consultation";
  const dateText = (lead && lead.dateLabel) || (lead && lead.dateISO) || "Scheduled date";
  const timeText = (lead && lead.timeSlot)
    ? `${lead.timeSlot}${lead.timezone ? ` (${lead.timezone})` : ""}`
    : "Scheduled time";
  const meetValueText = meetUrl || "Our team will share your Google Meet link shortly before the call.";
  const meetRowHtml = meetUrl
    ? `<a href="${escapeHtml(meetUrl)}" target="_blank" rel="noopener" style="color:#192B26;text-decoration:underline;">${escapeHtml(meetUrl)}</a>`
    : escapeHtml(meetValueText);

  const ics = buildIcsAttachment(lead, leadId, meetUrl);
  const bookingDetailsRows = [
    { label: "Date", value: dateText },
    { label: "Time", value: timeText },
    { label: "Meeting Link", html: meetRowHtml }
  ];

  return {
    welcome: {
      subject: `Welcome ${name} — Adnan Aga Brand Strategy & Design`,
      text: [
        `Hello ${name},`,
        "",
        "Thank you for sharing your brand details with Adnan Aga — Brand Strategy & Design.",
        "We’ve received your information and look forward to exploring how we can build a distinctive, high-trust brand together.",
        "",
        `If you haven't picked your 30-min consultation slot yet, choose a time here: ${bookingUrl}`,
        "",
        "Warm regards,",
        "Adnan Aga"
      ].join("\n"),
      html: wrapExecutiveHtml({
        preheader: "Thank you for sharing your details — pick your 30-min consultation slot.",
        eyebrow: "Brand Strategy Consultation",
        heading: `Welcome, ${name}.`,
        bodyHtml: `<p style="margin:0 0 12px;">Hello ${safeName},</p>
          <p style="margin:0 0 12px;">Thank you for sharing your brand details with us. We’ve received your submission and look forward to understanding your goals personally.</p>
          <p style="margin:0;">If you haven’t selected a slot yet, you can lock in your 30-minute consultation directly below.</p>`,
        ctaLabel: "Pick Your Consultation Slot",
        ctaUrl: bookingUrl
      })
    },

    drip2h: {
      subject: `${name}, your 30-min brand consultation slot is waiting`,
      text: [
        `Hi ${name},`,
        "",
        "We noticed you started setting up your 30-Min Brand Strategy Call earlier — just checking in in case you got pulled away.",
        "",
        `Book your time slot here in 30 seconds: ${bookingUrl}`,
        "",
        "Best regards,",
        "Adnan Aga"
      ].join("\n"),
      html: wrapExecutiveHtml({
        preheader: "A few 30-min brand consultation slots are still open this week.",
        eyebrow: "Quick Follow-Up",
        heading: "Ready to lock in your call?",
        bodyHtml: `<p style="margin:0 0 12px;">Hi ${safeName},</p>
          <p style="margin:0 0 12px;">We noticed you started booking your <strong>30-Min Brand Strategy Consultation</strong> earlier and wanted to make sure you didn’t lose your spot.</p>
          <p style="margin:0;">A few consultation windows are still open this week — you can choose yours in 30 seconds below.</p>`,
        ctaLabel: "Complete Your Booking",
        ctaUrl: bookingUrl
      })
    },

    drip24h: {
      subject: `Quick check-in, ${name} — Brand Strategy Consultation`,
      text: [
        `Hello ${name},`,
        "",
        "Quick check-in before we close this week's consultation calendar.",
        "If you're still looking to elevate your brand strategy and visual identity, you can grab an upcoming 30-min slot below:",
        bookingUrl,
        "",
        "Warm regards,",
        "Adnan Aga"
      ].join("\n"),
      html: wrapExecutiveHtml({
        preheader: "Final check-in before this week's calendar closes.",
        eyebrow: "24-Hour Follow-Up",
        heading: "Should we keep a slot open for your brand?",
        bodyHtml: `<p style="margin:0 0 12px;">Hello ${safeName},</p>
          <p style="margin:0 0 12px;">Quick check-in before we finalize this week’s consultation schedule.</p>
          <p style="margin:0;">If you’d still like to explore positioning, visual identity, or packaging direction for your business, grab a 30-minute slot below.</p>`,
        ctaLabel: "View Available Times",
        ctaUrl: bookingUrl
      })
    },

    bookedConfirm: {
      subject: `Confirmed: Brand Strategy Call with Adnan Aga (${dateText})`,
      text: [
        `Hello ${name},`,
        "",
        "Your 30-Min Brand Strategy Consultation with Adnan Aga is confirmed.",
        `Date: ${dateText}`,
        `Time: ${timeText}`,
        `Meeting Link: ${meetValueText}`,
        "",
        "Tip: Keep your current website, deck, or visual references handy for our session.",
        "",
        "See you soon,",
        "Adnan Aga"
      ].join("\n"),
      html: wrapExecutiveHtml({
        preheader: `Confirmed for ${dateText} at ${timeText}.`,
        eyebrow: "Consultation Confirmed",
        heading: `You're booked, ${name}.`,
        bodyHtml: `<p style="margin:0 0 12px;">Hello ${safeName},</p>
          <p style="margin:0;">Your <strong>30-Min Brand Strategy Consultation</strong> with <strong>Adnan Aga</strong> is officially confirmed. We’ve also attached a calendar invite (.ics) for convenience.</p>`,
        detailsRows: bookingDetailsRows,
        ctaLabel: meetUrl ? "Join Google Meet" : undefined,
        ctaUrl: meetUrl || undefined
      }),
      attachments: ics ? [ics] : undefined
    },

    rem24h: {
      subject: `Reminder: Your Brand Strategy Call is in 24 hours (${dateText})`,
      text: [
        `Hi ${name},`,
        "",
        "Friendly reminder that your 30-Min Brand Strategy Consultation with Adnan Aga is in 24 hours.",
        `Date: ${dateText}`,
        `Time: ${timeText}`,
        `Meeting Link: ${meetValueText}`,
        "",
        "Looking forward to speaking with you!"
      ].join("\n"),
      html: wrapExecutiveHtml({
        preheader: `24-hour reminder for ${dateText} at ${timeText}.`,
        eyebrow: "24-Hour Reminder",
        heading: "See you tomorrow for your strategy call.",
        bodyHtml: `<p style="margin:0 0 12px;">Hi ${safeName},</p>
          <p style="margin:0;">Friendly reminder that your <strong>30-Min Brand Strategy Consultation</strong> with Adnan Aga is coming up in <strong>24 hours</strong>.</p>`,
        detailsRows: bookingDetailsRows,
        ctaLabel: meetUrl ? "Open Meeting Link" : undefined,
        ctaUrl: meetUrl || undefined
      })
    },

    rem5h: {
      subject: `In 5 Hours: Brand Strategy Call with Adnan Aga (${timeText})`,
      text: [
        `Hi ${name},`,
        "",
        `Your Brand Strategy Consultation with Adnan Aga starts in 5 hours (${timeText}).`,
        `Meeting Link: ${meetValueText}`,
        "",
        "See you shortly!"
      ].join("\n"),
      html: wrapExecutiveHtml({
        preheader: `Your strategy call starts in 5 hours (${timeText}).`,
        eyebrow: "5-Hour Reminder",
        heading: "Your brand consultation is in 5 hours.",
        bodyHtml: `<p style="margin:0 0 12px;">Hi ${safeName},</p>
          <p style="margin:0;">Quick heads-up — we’re just <strong>5 hours</strong> away from your consultation.</p>`,
        detailsRows: bookingDetailsRows,
        ctaLabel: meetUrl ? "Join Google Meet" : undefined,
        ctaUrl: meetUrl || undefined
      })
    },

    rem1h: {
      subject: `Starting in 1 Hour: Brand Strategy Call (${lead.timeSlot || ""})`,
      text: [
        `Hi ${name},`,
        "",
        `We're starting in 1 hour (${timeText}).`,
        `Meeting Link: ${meetValueText}`,
        "",
        "See you soon!"
      ].join("\n"),
      html: wrapExecutiveHtml({
        preheader: `Starting in 1 hour — ${timeText}.`,
        eyebrow: "1-Hour Reminder",
        heading: "Starting in 1 hour.",
        bodyHtml: `<p style="margin:0 0 12px;">Hi ${safeName},</p>
          <p style="margin:0;">Your consultation with <strong>Adnan Aga</strong> begins in <strong>1 hour</strong>.</p>`,
        detailsRows: bookingDetailsRows,
        ctaLabel: meetUrl ? "Join Meeting Room" : undefined,
        ctaUrl: meetUrl || undefined
      })
    },

    rem5m: {
      subject: `Live in 5 Minutes: Join Your Call with Adnan Aga`,
      text: [
        `Hi ${name},`,
        "",
        "We're going live in 5 minutes — Adnan is getting ready to join.",
        `Meeting Link: ${meetValueText}`
      ].join("\n"),
      html: wrapExecutiveHtml({
        preheader: "We are going live in 5 minutes.",
        eyebrow: "Starting Now",
        heading: "We're going live in 5 minutes.",
        bodyHtml: `<p style="margin:0 0 12px;">Hi ${safeName},</p>
          <p style="margin:0;">Adnan is joining shortly — please hop in using the meeting details below.</p>`,
        detailsRows: bookingDetailsRows,
        ctaLabel: meetUrl ? "Join Google Meet Now" : undefined,
        ctaUrl: meetUrl || undefined
      })
    }
  };
}

function buildAdminEmail(lead, leadId, kind, meetUrl) {
  const isBooked = kind === "adminBooked";
  const refCode = String(leadId || "").slice(-8).toUpperCase();
  const adminTime = lead.adminDateLabel && lead.adminTime
    ? `${lead.adminDateLabel} at ${lead.adminTime} (IST)`
    : "-";
  const visitorTime = lead.dateLabel && lead.timeSlot
    ? `${lead.dateLabel} at ${lead.timeSlot} (${lead.timezone || "Visitor TZ"})`
    : "-";

  const rows = [
    { label: "Name", value: lead.name || "-" },
    { label: "Phone", value: lead.phone || "-" },
    { label: "Email", value: lead.email || "-" },
    ...(isBooked ? [
      { label: "Company", value: lead.company || "-" },
      { label: "Website", value: lead.website || "-" },
      { label: "Your Time (IST)", value: adminTime },
      { label: "Client Time", value: visitorTime },
      { label: "Meeting Link", value: meetUrl || "Not configured yet" }
    ] : [
      { label: "Timezone", value: lead.timezone || "-" }
    ]),
    { label: "Reference", value: refCode || "-" }
  ];

  const subject = isBooked
    ? `New Booking: ${lead.company || lead.name || "Client"} (${adminTime})`
    : `New Partial Lead: ${lead.name || "Visitor"}`;

  const text = rows.map((r) => `${r.label}: ${r.value}`).join("\n");
  const ics = isBooked ? buildIcsAttachment(lead, leadId, meetUrl) : null;

  return {
    subject,
    text,
    html: wrapExecutiveHtml({
      preheader: subject,
      eyebrow: "Admin Studio Notification",
      heading: isBooked ? "New Brand Consultation Booked" : "New Partial Lead Captured",
      bodyHtml: `<p style="margin:0;">${isBooked ? "A client just confirmed a 30-minute consultation slot." : "A visitor completed Step 1 contact details."}</p>`,
      detailsRows: rows
    }),
    attachments: ics ? [ics] : undefined
  };
}

function getTransporter(emailConfig) {
  const cacheKey = `${emailConfig.gmailUser}:${emailConfig.gmailAppPassword.length}`;
  if (cachedTransporter && cachedTransportKey === cacheKey) {
    return cachedTransporter;
  }
  cachedTransportKey = cacheKey;
  cachedTransporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: emailConfig.gmailUser,
      pass: emailConfig.gmailAppPassword
    }
  });
  return cachedTransporter;
}

async function sendGmailMessage(message, emailConfig) {
  if (!isEmailConfigured(emailConfig)) {
    return { ok: false, skipped: true, reason: "email_env_not_configured" };
  }
  const to = String(message && message.to ? message.to : "").trim();
  if (!isValidEmail(to)) {
    return { ok: false, skipped: true, reason: "invalid_email" };
  }

  const transporter = getTransporter(emailConfig);
  const mailOptions = {
    from: `"${emailConfig.fromName.replace(/"/g, "")}" <${emailConfig.gmailUser}>`,
    to,
    subject: message.subject,
    text: message.text,
    html: message.html
  };
  if (isValidEmail(emailConfig.replyTo) && emailConfig.replyTo !== emailConfig.gmailUser) {
    mailOptions.replyTo = emailConfig.replyTo;
  }
  if (Array.isArray(message.attachments) && message.attachments.length) {
    mailOptions.attachments = message.attachments;
  }

  const info = await transporter.sendMail(mailOptions);
  return {
    ok: true,
    messageId: (info && info.messageId) || null
  };
}

module.exports = {
  getEmailConfig,
  isEmailConfigured,
  isValidEmail,
  escapeHtml,
  buildIcsAttachment,
  buildEmailTemplates,
  buildAdminEmail,
  sendGmailMessage
};

import { db, auth } from "./firebase-config.js";
import {
  DEFAULT_AVAILABILITY,
  PRESET_TIMEZONES,
  ALL_PRESET_SLOTS_24H,
  normalizeAvailability,
  format24hTo12h,
  convertAdminSlotToRegion,
  getPartsInTimezone,
  pad2
} from "./availability-utils.js";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  ref,
  onValue,
  update,
  set,
  remove
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const VIEW_INFO = {
  overview: { title: "Overview & Funnel", sub: "Live pipeline performance, bookings, and consultation metrics." },
  calendar: { title: "Meetings Calendar", sub: "All scheduled consultations arranged chronologically by date and time." },
  crm: { title: "Bookings & CRM", sub: "Inspect leads, send quick WhatsApp replies, and manage call statuses." },
  schedule: { title: "Edit Timings", sub: "Control your home timezone, active days, notice buffer, and custom call slots." },
  insights: { title: "Survey Answers", sub: "Breakdown of Business Assessment answers and client regions." }
};

const authChecking = document.getElementById("authChecking");
const authSection = document.getElementById("authSection");
const dashboardSection = document.getElementById("dashboardSection");
const loginForm = document.getElementById("loginForm");
const adminEmailInput = document.getElementById("adminEmail");
const rememberMeInput = document.getElementById("rememberMe");
const authError = document.getElementById("authError");
const loginBtn = document.getElementById("loginBtn");

const admSidebar = document.getElementById("admSidebar");
const sidebarScrim = document.getElementById("sidebarScrim");
const openSidebarBtn = document.getElementById("openSidebarBtn");
const closeSidebarBtn = document.getElementById("closeSidebarBtn");
const signOutBtn = document.getElementById("signOutBtn");
const copySiteLinkBtn = document.getElementById("copySiteLinkBtn");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const sbTzLabel = document.getElementById("sbTzLabel");
const navCalCount = document.getElementById("navCalCount");
const navCrmCount = document.getElementById("navCrmCount");

const viewTitle = document.getElementById("viewTitle");
const viewSub = document.getElementById("viewSub");
const navItems = Array.from(document.querySelectorAll(".sb-nav-item"));
const viewPanels = Array.from(document.querySelectorAll(".adm-view"));
const globalSearchInput = document.getElementById("globalSearchInput");

const kpiTotal = document.getElementById("kpiTotal");
const kpiWebsiteRate = document.getElementById("kpiWebsiteRate");
const kpiBooked = document.getElementById("kpiBooked");
const kpiConfirmedSub = document.getElementById("kpiConfirmedSub");
const kpiCompleted = document.getElementById("kpiCompleted");
const kpiCancelledSub = document.getElementById("kpiCancelledSub");
const kpiSlots = document.getElementById("kpiSlots");
const kpiBaseTzFoot = document.getElementById("kpiBaseTzFoot");

const pipelineFunnel = document.getElementById("pipelineFunnel");
const overviewSlotChart = document.getElementById("overviewSlotChart");
const recentLeadsTbody = document.getElementById("recentLeadsTbody");
const crmLeadsTbody = document.getElementById("crmLeadsTbody");
const crmMobileCards = document.getElementById("crmMobileCards");
const filterChips = Array.from(document.querySelectorAll(".filter-chip[data-filter]"));

const admHomeTzSelect = document.getElementById("admHomeTzSelect");
const admDefaultVisitorTzSelect = document.getElementById("admDefaultVisitorTzSelect");
const admLeadHoursSelect = document.getElementById("admLeadHoursSelect");
const admCustomSlotInput = document.getElementById("admCustomSlotInput");
const addCustomSlotBtn = document.getElementById("addCustomSlotBtn");
const schedSlotsLabel = document.getElementById("schedSlotsLabel");
const clearRegionSlotsBtn = document.getElementById("clearRegionSlotsBtn");
const schedDaysRow = document.getElementById("schedDaysRow");
const schedSlotsRow = document.getElementById("schedSlotsRow");
const saveSchedBtn = document.getElementById("saveSchedBtn");
const schedFeedback = document.getElementById("schedFeedback");

const calTzSub = document.getElementById("calTzSub");
const calModeBtns = Array.from(document.querySelectorAll("[data-cal-mode]"));
const calPrevMonthBtn = document.getElementById("calPrevMonthBtn");
const calNextMonthBtn = document.getElementById("calNextMonthBtn");
const calTodayBtn = document.getElementById("calTodayBtn");
const calMonthLabel = document.getElementById("calMonthLabel");
const calMonthGrid = document.getElementById("calMonthGrid");
const calAgendaTitle = document.getElementById("calAgendaTitle");
const calAgendaCount = document.getElementById("calAgendaCount");
const calAgendaList = document.getElementById("calAgendaList");

const insightsWebsiteChart = document.getElementById("insightsWebsiteChart");
const insightsTimezoneChart = document.getElementById("insightsTimezoneChart");
const companyDirectory = document.getElementById("companyDirectory");

/* Lead Inspector Drawer elements */
const leadDrawerScrim = document.getElementById("leadDrawerScrim");
const closeLeadDrawerBtn = document.getElementById("closeLeadDrawerBtn");
const drawerRefCode = document.getElementById("drawerRefCode");
const drawerLeadName = document.getElementById("drawerLeadName");
const drawerSlotAdmin = document.getElementById("drawerSlotAdmin");
const drawerSlotClient = document.getElementById("drawerSlotClient");
const drawerEmailPhone = document.getElementById("drawerEmailPhone");
const drawerCommSummary = document.getElementById("drawerCommSummary");
const drawerCommList = document.getElementById("drawerCommList");
const drawerWaLink = document.getElementById("drawerWaLink");
const drawerTelLink = document.getElementById("drawerTelLink");
const drawerMailLink = document.getElementById("drawerMailLink");
const drawerQ1 = document.getElementById("drawerQ1");
const drawerQ2 = document.getElementById("drawerQ2");
const drawerStatusBtns = Array.from(document.querySelectorAll("[data-set-status]"));
const leadNotesInput = document.getElementById("leadNotesInput");
const saveLeadNoteBtn = document.getElementById("saveLeadNoteBtn");
const noteSaveFeedback = document.getElementById("noteSaveFeedback");
const drawerActionErr = document.getElementById("drawerActionErr");
const drawerRestoreBtn = document.getElementById("drawerRestoreBtn");
const drawerDeleteBtn = document.getElementById("drawerDeleteBtn");
const trashFilterChip = document.getElementById("trashFilterChip");

const admConfirmScrim = document.getElementById("admConfirmScrim");
const admConfirmKicker = document.getElementById("admConfirmKicker");
const admConfirmTitle = document.getElementById("admConfirmTitle");
const admConfirmMsg = document.getElementById("admConfirmMsg");
const admConfirmCancelBtn = document.getElementById("admConfirmCancelBtn");
const admConfirmOkBtn = document.getElementById("admConfirmOkBtn");
const admToast = document.getElementById("admToast");
const admToastText = document.getElementById("admToastText");

let allLeads = [];
let bookedSlots = {};
let liveAvailability = normalizeAvailability(DEFAULT_AVAILABILITY);
let draftAvailability = normalizeAvailability(DEFAULT_AVAILABILITY);
let hasUnsavedScheduleDraft = false;
let activeFilter = "all";
let searchQuery = "";
let activeLeadId = null;
let calMode = "upcoming";
let calViewYear = new Date().getFullYear();
let calViewMonth = new Date().getMonth();
let calSelectedDateISO = "";
let unsubLeads = null;
let unsubSlots = null;
let unsubAvail = null;
let toastTimer = null;
let confirmResolver = null;

function showAdminToast(message, isError) {
  if (!admToast || !admToastText) return;
  admToastText.textContent = message || "Done!";
  admToast.classList.toggle("is-error", Boolean(isError));
  admToast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    admToast.hidden = true;
  }, isError ? 4500 : 3200);
}

function closeConfirmDialog(result) {
  if (admConfirmScrim) admConfirmScrim.hidden = true;
  const res = confirmResolver;
  confirmResolver = null;
  if (res) res(Boolean(result));
}

function openConfirmDialog(opts) {
  if (!admConfirmScrim) return Promise.resolve(true);
  if (confirmResolver) closeConfirmDialog(false);
  const cfg = opts || {};
  if (admConfirmKicker) admConfirmKicker.textContent = cfg.kicker || "Please Confirm";
  if (admConfirmTitle) admConfirmTitle.textContent = cfg.title || "Are you sure?";
  if (admConfirmMsg) admConfirmMsg.textContent = cfg.message || "";
  if (admConfirmOkBtn) {
    admConfirmOkBtn.textContent = cfg.confirmLabel || "Confirm";
    admConfirmOkBtn.className = "adm-btn " + (cfg.danger ? "adm-btn-danger" : "adm-btn-primary");
  }
  admConfirmScrim.hidden = false;
  if (admConfirmOkBtn) admConfirmOkBtn.focus();
  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

if (admConfirmCancelBtn) {
  admConfirmCancelBtn.addEventListener("click", () => closeConfirmDialog(false));
}
if (admConfirmOkBtn) {
  admConfirmOkBtn.addEventListener("click", () => closeConfirmDialog(true));
}
if (admConfirmScrim) {
  admConfirmScrim.addEventListener("click", (e) => {
    if (e.target === admConfirmScrim) closeConfirmDialog(false);
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && admConfirmScrim && !admConfirmScrim.hidden) {
    closeConfirmDialog(false);
  }
});

/* ---------------- NAVIGATION & SIDEBAR ---------------- */
function switchView(name) {
  const info = VIEW_INFO[name] || VIEW_INFO.overview;
  viewTitle.textContent = info.title;
  viewSub.textContent = info.sub;

  navItems.forEach((b) => b.classList.toggle("is-active", b.getAttribute("data-view") === name));
  viewPanels.forEach((p) => { p.hidden = p.getAttribute("data-view-panel") !== name; });
  closeMobileSidebar();
}

navItems.forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.getAttribute("data-view")));
});

Array.from(document.querySelectorAll("[data-jump-view]")).forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.getAttribute("data-jump-view")));
});

function openMobileSidebar() {
  admSidebar.classList.add("is-open");
  sidebarScrim.hidden = false;
}

function closeMobileSidebar() {
  admSidebar.classList.remove("is-open");
  sidebarScrim.hidden = true;
}

openSidebarBtn.addEventListener("click", openMobileSidebar);
closeSidebarBtn.addEventListener("click", closeMobileSidebar);
sidebarScrim.addEventListener("click", closeMobileSidebar);

copySiteLinkBtn.addEventListener("click", async () => {
  try {
    const url = new URL("index.html", window.location.href).href;
    await navigator.clipboard.writeText(url);
    copySiteLinkBtn.textContent = "Copied URL!";
    showAdminToast("Landing page booking link copied!", false);
    setTimeout(() => { copySiteLinkBtn.textContent = "Copy Site Booking Link"; }, 1800);
  } catch {
    copySiteLinkBtn.textContent = "Ready at index.html";
  }
});

/* ---------------- EXPORT CSV ---------------- */
exportCsvBtn.addEventListener("click", () => {
  const exportLeads = allLeads.filter((l) => l.status !== "deleted");
  if (!exportLeads.length) {
    showAdminToast("No active leads to export yet.", true);
    return;
  }
  const cols = ["Name", "Phone", "Email", "Company", "Website", "AdminDate", "AdminTime", "AdminTZ", "ClientDate", "ClientTime", "ClientTZ", "Status", "HighestStep", "Notes"];
  const esc = (v) => '"' + String(v || "").replace(/"/g, '""') + '"';
  const rows = [cols.join(",")].concat(
    exportLeads.map((l) => [
      l.name, l.phone, l.email, l.company, l.website,
      l.adminDateLabel || l.dateLabel || l.selectedAdminDateLabel,
      l.adminTime || l.timeSlot || l.selectedAdminTime,
      l.adminTimezone || l.selectedAdminTimezone,
      l.dateLabel || l.selectedDateLabel,
      l.timeSlot || l.selectedTimeSlot,
      l.timezone,
      l.status,
      l.highestStep || l.lastStep,
      l.notes
    ].map(esc).join(","))
  );
  const blob = new Blob([rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "adnan-aga-leads.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

/* ---------------- SCHEDULE EDITOR ---------------- */
PRESET_TIMEZONES.forEach((tz) => {
  const opt = document.createElement("option");
  opt.value = tz.id;
  opt.textContent = tz.label;
  admHomeTzSelect.appendChild(opt);
});

if (admDefaultVisitorTzSelect) {
  const autoOpt = document.createElement("option");
  autoOpt.value = "auto";
  autoOpt.textContent = "Auto-detect visitor's device";
  admDefaultVisitorTzSelect.appendChild(autoOpt);
  PRESET_TIMEZONES.forEach((tz) => {
    const opt = document.createElement("option");
    opt.value = tz.id;
    opt.textContent = tz.label;
    admDefaultVisitorTzSelect.appendChild(opt);
  });
  admDefaultVisitorTzSelect.addEventListener("change", () => {
    draftAvailability.defaultVisitorTimezone = admDefaultVisitorTzSelect.value || "auto";
    markScheduleDirty();
    renderScheduleEditor({ skipNormalize: true });
  });
}

function setScheduleFeedback(msg, isError) {
  if (!schedFeedback) return;
  schedFeedback.textContent = msg || "";
  schedFeedback.classList.toggle("is-error", Boolean(isError));
}

function markScheduleDirty() {
  hasUnsavedScheduleDraft = true;
  setScheduleFeedback("Unsaved changes — click Save Schedule to publish.", false);
}

admHomeTzSelect.addEventListener("change", () => {
  draftAvailability.adminTimezone = admHomeTzSelect.value;
  markScheduleDirty();
  renderScheduleEditor({ skipNormalize: true });
});

admLeadHoursSelect.addEventListener("change", () => {
  draftAvailability.minLeadHours = Number(admLeadHoursSelect.value) || 2;
  markScheduleDirty();
});

addCustomSlotBtn.addEventListener("click", () => {
  const val = (admCustomSlotInput.value || "").trim();
  if (!/^\d{2}:\d{2}$/.test(val)) {
    setScheduleFeedback("Please pick a valid HH:MM time first.", true);
    return;
  }
  if (!Array.isArray(draftAvailability.slots)) draftAvailability.slots = [];
  if (!draftAvailability.slots.includes(val)) {
    draftAvailability.slots.push(val);
    draftAvailability.slots.sort();
    markScheduleDirty();
    showAdminToast("Added " + format24hTo12h(val) + " — click Save Schedule to publish.", false);
  } else {
    showAdminToast(format24hTo12h(val) + " is already selected.", false);
  }
  renderScheduleEditor({ skipNormalize: hasUnsavedScheduleDraft });
});

if (clearRegionSlotsBtn) {
  clearRegionSlotsBtn.addEventListener("click", () => {
    draftAvailability.slots = [];
    markScheduleDirty();
    renderScheduleEditor({ skipNormalize: true });
    showAdminToast("Cleared! Tap the exact slots you want, then Save Schedule.", false);
  });
}

saveSchedBtn.addEventListener("click", async () => {
  if (!Array.isArray(draftAvailability.slots) || !draftAvailability.slots.length) {
    const errMsg = "Please select at least 1 time slot before saving.";
    setScheduleFeedback(errMsg, true);
    showAdminToast(errMsg, true);
    return;
  }
  const ok = await openConfirmDialog({
    kicker: "Publish Schedule",
    title: "Save & Publish Timings?",
    message: "Visitors worldwide will see only these " + draftAvailability.slots.length + " selected slots converted to their local timezone.",
    confirmLabel: "Yes, Save & Publish"
  });
  if (!ok) return;

  saveSchedBtn.disabled = true;
  setScheduleFeedback("Saving availability to Firebase...", false);
  try {
    const clean = normalizeAvailability(draftAvailability);
    await set(ref(db, "availability"), {
      adminTimezone: clean.adminTimezone,
      defaultVisitorTimezone: clean.defaultVisitorTimezone,
      activeDays: clean.activeDays,
      slots: clean.slots,
      minLeadHours: clean.minLeadHours
    });
    hasUnsavedScheduleDraft = false;
    setScheduleFeedback("Saved! Visitors worldwide now see these exact Indian timings converted to their selected region.", false);
    showAdminToast("Schedule saved & live on landing page!", false);
  } catch (err) {
    const uidHint = auth.currentUser ? " (UID: " + auth.currentUser.uid + ")" : "";
    const msg = "Save failed: " + (err.message || "Permission error") + uidHint + " — Publish database.rules.json in Firebase Realtime Database Rules.";
    setScheduleFeedback(msg, true);
    showAdminToast("Save failed: " + (err.message || "Permission denied"), true);
  } finally {
    saveSchedBtn.disabled = false;
  }
});

function renderScheduleEditor(opts) {
  if (!opts || !opts.skipNormalize) {
    draftAvailability = normalizeAvailability(draftAvailability);
  }
  const adminTz = draftAvailability.adminTimezone || DEFAULT_AVAILABILITY.adminTimezone;
  const defVisitorTz = draftAvailability.defaultVisitorTimezone || "auto";
  admHomeTzSelect.value = adminTz;
  if (admDefaultVisitorTzSelect) {
    admDefaultVisitorTzSelect.value = defVisitorTz;
  }
  admLeadHoursSelect.value = String(draftAvailability.minLeadHours);
  sbTzLabel.textContent = "Base: " + liveAvailability.adminTimezone;
  kpiBaseTzFoot.textContent = "Base: " + liveAvailability.adminTimezone;

  if (schedSlotsLabel) {
    const showDual = defVisitorTz !== "auto" && defVisitorTz !== adminTz;
    schedSlotsLabel.textContent = showDual
      ? "Active Call Slots (India Time → Default: " + defVisitorTz.split("/").pop().replace(/_/g, " ") + ")"
      : "Active Call Slots (India / " + adminTz.split("/").pop() + " Time)";
  }

  schedDaysRow.innerHTML = "";
  DAY_NAMES.forEach((lbl, dow) => {
    const active = draftAvailability.activeDays.includes(dow);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sched-chip" + (active ? " is-active" : "");
    btn.setAttribute("aria-pressed", active ? "true" : "false");
    btn.textContent = lbl;
    btn.addEventListener("click", () => {
      if (active && draftAvailability.activeDays.length === 1) return;
      draftAvailability.activeDays = active
        ? draftAvailability.activeDays.filter((d) => d !== dow)
        : draftAvailability.activeDays.concat(dow).sort((a, b) => a - b);
      markScheduleDirty();
      renderScheduleEditor({ skipNormalize: hasUnsavedScheduleDraft });
    });
    schedDaysRow.appendChild(btn);
  });

  const currentSlots = Array.isArray(draftAvailability.slots) ? draftAvailability.slots : [];
  const allChoices = Array.from(new Set(ALL_PRESET_SLOTS_24H.concat(currentSlots))).sort();
  const showDualChip = defVisitorTz !== "auto" && defVisitorTz !== adminTz;
  const defTzShort = defVisitorTz.split("/").pop().replace(/_/g, " ");
  schedSlotsRow.innerHTML = "";
  allChoices.forEach((time24) => {
    const active = currentSlots.includes(time24);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sched-chip" + (active ? " is-active" : "");
    btn.setAttribute("aria-pressed", active ? "true" : "false");
    const mainSpan = document.createElement("span");
    mainSpan.textContent = format24hTo12h(time24);
    btn.appendChild(mainSpan);
    if (showDualChip) {
      const conv = convertAdminSlotToRegion(time24, adminTz, defVisitorTz);
      const subSpan = document.createElement("span");
      subSpan.className = "sched-chip-sub";
      subSpan.textContent = conv.time12 + conv.dayShift + " " + defTzShort;
      btn.appendChild(subSpan);
    }
    btn.addEventListener("click", () => {
      draftAvailability.slots = active
        ? currentSlots.filter((s) => s !== time24)
        : currentSlots.concat(time24).sort();
      markScheduleDirty();
      renderScheduleEditor({ skipNormalize: true });
    });
    schedSlotsRow.appendChild(btn);
  });
}

/* ---------------- MEETINGS CALENDAR ---------------- */
const MONTHS_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function getTodayIsoInAdminTz() {
  const p = getPartsInTimezone(new Date(), liveAvailability.adminTimezone);
  return p.year + "-" + pad2(p.month) + "-" + pad2(p.day);
}

function parse12hToMinutes(timeStr) {
  const m = String(timeStr || "").trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return 0;
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const ampm = m[3].toUpperCase();
  if (ampm === "PM" && hh !== 12) hh += 12;
  if (ampm === "AM" && hh === 12) hh = 0;
  return hh * 60 + mm;
}

function formatReadableDateISO(iso) {
  const parts = String(iso || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return DAY_NAMES[dt.getUTCDay()] + ", " + parts[2] + " " + MONTHS_SHORT[parts[1] - 1] + " " + parts[0];
}

function getCalendarMeetings() {
  const allowed = new Set(["booked", "confirmed", "completed"]);
  const tz = liveAvailability.adminTimezone;
  return allLeads
    .filter((l) => allowed.has(l.status || "") && (l.adminDateISO || l.dateISO || l.utcISO))
    .map((l) => {
      let dateISO = l.adminDateISO || l.dateISO || "";
      if (!dateISO && l.utcISO) {
        const p = getPartsInTimezone(new Date(l.utcISO), tz);
        dateISO = p.year + "-" + pad2(p.month) + "-" + pad2(p.day);
      }
      const timeText = l.adminTime || l.timeSlot || "—";
      const sortMs = l.utcISO ? Date.parse(l.utcISO) : 0;
      const fallbackSort = sortMs || (Date.parse(dateISO + "T00:00:00Z") + parse12hToMinutes(timeText) * 60000);
      return {
        lead: l,
        dateISO,
        timeText,
        sortKey: Number.isFinite(fallbackSort) ? fallbackSort : 0
      };
    })
    .filter((m) => /^\d{4}-\d{2}-\d{2}$/.test(m.dateISO))
    .sort((a, b) => a.sortKey - b.sortKey);
}

function createCalendarMeetingCard(item) {
  const lead = item.lead;
  const card = document.createElement("button");
  card.type = "button";
  card.className = "cal-meeting-card";
  card.addEventListener("click", () => openLeadDrawer(lead.id));

  const timeBox = document.createElement("div");
  timeBox.className = "cal-time-box";
  const tMain = document.createElement("span");
  tMain.className = "cal-time-main";
  tMain.textContent = item.timeText;
  const tTz = document.createElement("span");
  tTz.className = "cal-time-tz";
  tTz.textContent = (lead.adminTimezone || liveAvailability.adminTimezone).split("/").pop().replace(/_/g, " ");
  timeBox.appendChild(tMain);
  timeBox.appendChild(tTz);

  const body = document.createElement("div");
  body.className = "cal-meeting-body";
  const top = document.createElement("div");
  top.className = "cal-meeting-top";
  const nameEl = document.createElement("span");
  nameEl.className = "cal-meeting-name";
  nameEl.textContent = formatLeadDisplayName(lead);
  const pill = document.createElement("span");
  pill.className = "status-pill";
  pill.setAttribute("data-status", lead.status || "booked");
  pill.textContent = formatStatusLabel(lead.status);
  top.appendChild(nameEl);
  top.appendChild(pill);

  const sub1 = document.createElement("span");
  sub1.className = "cal-meeting-sub";
  const infoParts = [lead.company, lead.phone, lead.email].filter((v) => v && String(v).trim());
  sub1.textContent = infoParts.join(" · ") || "No extra details";

  const sub2 = document.createElement("span");
  sub2.className = "cal-client-badge";
  const clientTzShort = (lead.timezone || "N/A").split("/").pop().replace(/_/g, " ");
  sub2.textContent = "Client (" + clientTzShort + "): " + (lead.dateLabel || "—") + " · " + (lead.timeSlot || "—");

  body.appendChild(top);
  body.appendChild(sub1);
  body.appendChild(sub2);

  const arrow = document.createElement("span");
  arrow.className = "cal-meeting-arrow";
  arrow.textContent = "Manage ->";

  card.appendChild(timeBox);
  card.appendChild(body);
  card.appendChild(arrow);
  return card;
}

function renderMeetingsCalendar() {
  if (!calMonthGrid || !calAgendaList) return;

  const todayISO = getTodayIsoInAdminTz();
  if (!calSelectedDateISO) {
    calSelectedDateISO = todayISO;
    const tp = todayISO.split("-").map(Number);
    calViewYear = tp[0];
    calViewMonth = tp[1] - 1;
  }

  if (calTzSub) {
    calTzSub.textContent = "Left badge: your India time (" + liveAvailability.adminTimezone + ") · Pill: client's region & local time.";
  }

  const meetings = getCalendarMeetings();
  if (navCalCount) {
    navCalCount.textContent = String(meetings.filter((m) => m.dateISO >= todayISO).length);
  }
  const byDate = {};
  meetings.forEach((m) => {
    if (!byDate[m.dateISO]) byDate[m.dateISO] = [];
    byDate[m.dateISO].push(m);
  });

  if (calMonthLabel) {
    calMonthLabel.textContent = MONTHS_FULL[calViewMonth] + " " + calViewYear;
  }

  calModeBtns.forEach((b) => {
    b.classList.toggle("is-active", b.getAttribute("data-cal-mode") === calMode);
  });

  const firstOfMonth = new Date(Date.UTC(calViewYear, calViewMonth, 1));
  const startDow = firstOfMonth.getUTCDay();
  const gridStartMs = firstOfMonth.getTime() - startDow * 86400000;

  calMonthGrid.innerHTML = "";
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStartMs + i * 86400000);
    const y = cellDate.getUTCFullYear();
    const m = cellDate.getUTCMonth();
    const d = cellDate.getUTCDate();
    const iso = y + "-" + pad2(m + 1) + "-" + pad2(d);
    const dayCalls = byDate[iso] || [];

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day-cell" +
      (m !== calViewMonth ? " is-outside" : "") +
      (iso === todayISO ? " is-today" : "") +
      (dayCalls.length ? " has-meetings" : "") +
      (iso === calSelectedDateISO ? " is-selected" : "");
    btn.setAttribute("aria-label", formatReadableDateISO(iso) + (dayCalls.length ? ", " + dayCalls.length + " meetings" : ""));

    const numSpan = document.createElement("span");
    numSpan.className = "cal-day-num";
    numSpan.textContent = String(d);
    btn.appendChild(numSpan);

    if (dayCalls.length) {
      const badge = document.createElement("span");
      badge.className = "cal-day-pill";
      badge.textContent = dayCalls.length === 1 ? "1 call" : dayCalls.length + " calls";
      btn.appendChild(badge);
    }

    btn.addEventListener("click", () => {
      calSelectedDateISO = iso;
      calViewYear = y;
      calViewMonth = m;
      calMode = "day";
      renderMeetingsCalendar();
    });

    calMonthGrid.appendChild(btn);
  }

  calAgendaList.innerHTML = "";
  if (calMode === "day") {
    const dayList = byDate[calSelectedDateISO] || [];
    if (calAgendaTitle) calAgendaTitle.textContent = formatReadableDateISO(calSelectedDateISO);
    if (calAgendaCount) calAgendaCount.textContent = dayList.length === 1 ? "1 meeting" : dayList.length + " meetings";

    if (!dayList.length) {
      const emptyWrap = document.createElement("div");
      emptyWrap.className = "empty-state";
      const p = document.createElement("p");
      p.style.margin = "0 0 8px";
      p.textContent = "No meetings scheduled for this date.";
      emptyWrap.appendChild(p);
      if (meetings.length) {
        const jumpBtn = document.createElement("button");
        jumpBtn.type = "button";
        jumpBtn.className = "adm-btn adm-btn-outline adm-btn-sm";
        jumpBtn.textContent = "Show All Upcoming Meetings (" + meetings.length + ")";
        jumpBtn.addEventListener("click", () => {
          calMode = "upcoming";
          renderMeetingsCalendar();
        });
        emptyWrap.appendChild(jumpBtn);
      }
      calAgendaList.appendChild(emptyWrap);
    } else {
      dayList.forEach((m) => calAgendaList.appendChild(createCalendarMeetingCard(m)));
    }
  } else {
    const upcoming = meetings.filter((m) => m.dateISO >= todayISO);
    const past = meetings.filter((m) => m.dateISO < todayISO).reverse();
    if (calAgendaTitle) calAgendaTitle.textContent = "All Scheduled Meetings";
    if (calAgendaCount) calAgendaCount.textContent = upcoming.length + " upcoming · " + past.length + " past";

    if (!meetings.length) {
      calAgendaList.innerHTML = '<p class="empty-state">No booked meetings yet.</p>';
      return;
    }

    const renderGrouped = (list, prefixLabel) => {
      let lastDate = "";
      list.forEach((m) => {
        if (m.dateISO !== lastDate) {
          lastDate = m.dateISO;
          const lbl = document.createElement("p");
          lbl.className = "cal-date-group-lbl";
          lbl.textContent = (prefixLabel ? prefixLabel + " · " : "") + formatReadableDateISO(m.dateISO) + (m.dateISO === todayISO ? " (Today)" : "");
          calAgendaList.appendChild(lbl);
        }
        calAgendaList.appendChild(createCalendarMeetingCard(m));
      });
    };

    if (upcoming.length) renderGrouped(upcoming, "");
    if (past.length) renderGrouped(past, "Past");
  }
}

calModeBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    calMode = btn.getAttribute("data-cal-mode") || "day";
    renderMeetingsCalendar();
  });
});

if (calPrevMonthBtn) {
  calPrevMonthBtn.addEventListener("click", () => {
    calViewMonth--;
    if (calViewMonth < 0) {
      calViewMonth = 11;
      calViewYear--;
    }
    renderMeetingsCalendar();
  });
}

if (calNextMonthBtn) {
  calNextMonthBtn.addEventListener("click", () => {
    calViewMonth++;
    if (calViewMonth > 11) {
      calViewMonth = 0;
      calViewYear++;
    }
    renderMeetingsCalendar();
  });
}

if (calTodayBtn) {
  calTodayBtn.addEventListener("click", () => {
    const todayISO = getTodayIsoInAdminTz();
    const tp = todayISO.split("-").map(Number);
    calSelectedDateISO = todayISO;
    calViewYear = tp[0];
    calViewMonth = tp[1] - 1;
    calMode = "day";
    renderMeetingsCalendar();
  });
}

/* ---------------- CHARTS & METRICS ---------------- */
function renderBarRows(container, rows, maxVal) {
  container.innerHTML = "";
  if (!rows.length) {
    container.innerHTML = '<p class="empty-state">No data recorded yet.</p>';
    return;
  }
  const safeMax = Math.max(1, maxVal);
  rows.forEach((r) => {
    const pct = Math.round((r.count / safeMax) * 100);
    const row = document.createElement("div");
    row.className = "bd-row";
    row.innerHTML =
      '<div class="bd-head"><span></span><span></span></div>' +
      '<div class="bd-track"><div class="bd-fill"></div></div>';
    row.querySelector(".bd-head span:first-child").textContent = r.label;
    row.querySelector(".bd-head span:last-child").textContent = r.count + " (" + pct + "%)";
    row.querySelector(".bd-fill").style.width = pct + "%";
    container.appendChild(row);
  });
}

function getFilteredLeads() {
  const q = searchQuery.trim().toLowerCase();
  return allLeads.filter((item) => {
    if (activeFilter === "deleted") {
      if (item.status !== "deleted") return false;
    } else if (activeFilter === "all") {
      if (item.status === "deleted") return false;
    } else if (item.status !== activeFilter) {
      return false;
    }
    if (!q) return true;
    const hay = [item.name, item.company, item.email, item.phone, item.website, item.dateLabel, item.adminDateLabel]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

function formatLeadDisplayName(lead) {
  if (lead.name && String(lead.name).trim()) return lead.name.trim();
  if (lead.email && String(lead.email).trim()) return lead.email.trim().split("@")[0];
  if (lead.phone && String(lead.phone).trim()) return lead.phone.trim();
  if (lead.company && String(lead.company).trim()) return lead.company.trim();
  return "Partial Visitor";
}

function formatStatusLabel(status) {
  if (status === "partial") return "Partial Lead";
  if (status === "deleted") return "Trash / Junk";
  return status || "booked";
}

async function softDeleteLead(lead) {
  if (!lead || !lead.id) return;
  const prev = lead.status && lead.status !== "deleted" ? lead.status : (lead.slotKey ? "booked" : "partial");
  await update(ref(db, "leads/" + lead.id), {
    status: "deleted",
    previousStatus: prev,
    deletedAt: Date.now(),
    updatedAt: Date.now()
  });
  if (lead.slotKey && lead.status !== "cancelled") {
    await set(ref(db, "bookedSlots/" + lead.slotKey), null);
  }
}

async function restoreLead(lead) {
  if (!lead || !lead.id) return;
  const restoredStatus = (lead.previousStatus && lead.previousStatus !== "deleted")
    ? lead.previousStatus
    : (lead.slotKey ? "booked" : "partial");
  await update(ref(db, "leads/" + lead.id), {
    status: restoredStatus,
    previousStatus: null,
    deletedAt: null,
    updatedAt: Date.now()
  });
  if ((restoredStatus === "booked" || restoredStatus === "confirmed") && lead.slotKey) {
    await set(ref(db, "bookedSlots/" + lead.slotKey), {
      booked: true,
      dateISO: lead.adminDateISO || lead.dateISO || "",
      timeSlot: lead.adminTime || lead.timeSlot || "",
      utcISO: lead.utcISO || "",
      bookedAt: Date.now()
    });
  }
}

function getLeadSlotDisplay(lead) {
  if (lead.status === "partial" || !lead.slotKey) {
    const stepNum = lead.highestStep || lead.lastStep || 1;
    const viewed = lead.selectedAdminDateLabel && lead.selectedAdminTime
      ? "Viewed: " + lead.selectedAdminDateLabel + " · " + lead.selectedAdminTime
      : "Not booked yet";
    return {
      main: viewed,
      sub: "Dropped at Step " + stepNum + " of 4"
    };
  }
  return {
    main: (lead.adminDateLabel || lead.dateLabel || "—") + " · " + (lead.adminTime || lead.timeSlot || "—"),
    sub: lead.adminTimezone || "Your time"
  };
}

const COMM_STEPS_PARTIAL = [
  { key: "welcome", label: "15m Welcome" },
  { key: "drip2h", label: "+2h Follow-up" },
  { key: "drip24h", label: "+24h Check-in" }
];

const COMM_STEPS_BOOKED = [
  { key: "bookedConfirm", label: "Booked Confirm" },
  { key: "rem24h", label: "24h Reminder" },
  { key: "rem5h", label: "5h Reminder" },
  { key: "rem1h", label: "1h Reminder" },
  { key: "rem5m", label: "5m Reminder" }
];

const ALL_COMM_KEYS = [
  { key: "welcome", label: "Welcome" },
  { key: "drip2h", label: "+2h Drip" },
  { key: "drip24h", label: "+24h Drip" },
  { key: "bookedConfirm", label: "Confirmed" },
  { key: "rem24h", label: "24h Rem" },
  { key: "rem5h", label: "5h Rem" },
  { key: "rem1h", label: "1h Rem" },
  { key: "rem5m", label: "5m Rem" }
];

function formatCommTime(val) {
  if (typeof val !== "number" || !Number.isFinite(val)) return "";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: (liveAvailability && liveAvailability.adminTimezone) || "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    }).format(new Date(val));
  } catch {
    return new Date(val).toLocaleTimeString();
  }
}

function getAutomationSummaryText(lead) {
  const wa = (lead && lead.waSent) || {};
  const em = (lead && lead.emailSent) || {};
  if (wa.supersededBy || em.supersededBy) {
    return "Paused · Client already booked";
  }

  let waCount = 0;
  let emCount = 0;
  let latestTs = 0;
  let latestLabel = "";

  ALL_COMM_KEYS.forEach((item) => {
    const wv = wa[item.key];
    const ev = em[item.key];
    if (typeof wv === "number") {
      waCount++;
      if (wv > latestTs) {
        latestTs = wv;
        latestLabel = item.label;
      }
    }
    if (typeof ev === "number") {
      emCount++;
      if (ev > latestTs) {
        latestTs = ev;
        latestLabel = item.label;
      }
    }
  });

  if (waCount === 0 && emCount === 0) {
    return lead.status === "partial" ? "Waiting · 15m grace window" : "No reminders logged";
  }
  const timeTxt = latestTs ? formatCommTime(latestTs) : "";
  return "WA ✓" + waCount + " · Mail ✓" + emCount + (latestLabel ? " · Last: " + latestLabel + " (" + timeTxt + ")" : "");
}

function makeCommBadge(prefix, rawVal) {
  const span = document.createElement("span");
  if (typeof rawVal === "number") {
    span.className = "comm-badge is-sent";
    span.textContent = prefix + " ✓ " + formatCommTime(rawVal);
  } else if (rawVal === "skipped") {
    span.className = "comm-badge is-skip";
    span.textContent = prefix + ": Skipped";
  } else {
    span.className = "comm-badge";
    span.textContent = prefix + ": Pending";
  }
  return span;
}

function renderDrawerCommTimeline(lead) {
  if (!drawerCommList || !drawerCommSummary) return;
  const wa = (lead && lead.waSent) || {};
  const em = (lead && lead.emailSent) || {};
  drawerCommSummary.textContent = getAutomationSummaryText(lead);
  drawerCommList.innerHTML = "";

  const isPartial = lead.status === "partial" || lead.previousStatus === "partial" && !lead.slotKey;
  let steps = isPartial ? COMM_STEPS_PARTIAL.slice() : COMM_STEPS_BOOKED.slice();
  if (!isPartial && (typeof wa.welcome === "number" || typeof em.welcome === "number")) {
    steps.unshift({ key: "welcome", label: "15m Welcome (pre-book)" });
  }

  steps.forEach((step) => {
    const row = document.createElement("div");
    row.className = "comm-track-row";
    const nameEl = document.createElement("span");
    nameEl.className = "comm-step-name";
    nameEl.textContent = step.label;
    const badges = document.createElement("div");
    badges.className = "comm-badges";
    badges.appendChild(makeCommBadge("WA", wa[step.key]));
    badges.appendChild(makeCommBadge("Mail", em[step.key]));
    row.appendChild(nameEl);
    row.appendChild(badges);
    drawerCommList.appendChild(row);
  });
}

function createLeadTableRow(lead, isFullTable) {
  const tr = document.createElement("tr");
  tr.addEventListener("click", () => openLeadDrawer(lead.id));

  const tdClient = document.createElement("td");
  tdClient.innerHTML = '<span class="td-strong"></span><span class="td-sub"></span>';
  tdClient.querySelector(".td-strong").textContent = formatLeadDisplayName(lead);
  const contactParts = [lead.phone, lead.email].filter((v) => v && String(v).trim());
  tdClient.querySelector(".td-sub").textContent = contactParts.join(" · ") || "No contact info yet";

  const tdBiz = document.createElement("td");
  tdBiz.innerHTML = '<span class="td-strong"></span><span class="td-sub"></span>';
  tdBiz.querySelector(".td-strong").textContent = lead.company || "—";
  tdBiz.querySelector(".td-sub").textContent = lead.website || "No website provided";

  const slotInfo = getLeadSlotDisplay(lead);
  const tdAdminTime = document.createElement("td");
  tdAdminTime.innerHTML = '<span class="td-strong"></span><span class="td-sub"></span>';
  tdAdminTime.querySelector(".td-strong").textContent = slotInfo.main;
  if (!isFullTable && lead.status !== "partial" && lead.slotKey && lead.timeSlot) {
    const tzShort = (lead.timezone || "").split("/").pop().replace(/_/g, " ") || "Client";
    tdAdminTime.querySelector(".td-sub").textContent = "India (" + (lead.adminTimezone || "IST").split("/").pop() + ") · Client: " + (lead.dateLabel || "") + " " + lead.timeSlot + " (" + tzShort + ")";
  } else {
    tdAdminTime.querySelector(".td-sub").textContent = slotInfo.sub;
  }

  tr.appendChild(tdClient);
  tr.appendChild(tdBiz);
  tr.appendChild(tdAdminTime);

  if (isFullTable) {
    const tdClientTime = document.createElement("td");
    tdClientTime.innerHTML = '<span class="td-strong"></span><span class="td-sub"></span>';
    if (lead.status === "partial" || !lead.slotKey) {
      tdClientTime.querySelector(".td-strong").textContent = lead.selectedDateLabel && lead.selectedTimeSlot
        ? lead.selectedDateLabel + " · " + lead.selectedTimeSlot
        : "—";
      tdClientTime.querySelector(".td-sub").textContent = lead.timezone || "Visitor timezone";
    } else {
      tdClientTime.querySelector(".td-strong").textContent = (lead.dateLabel || "—") + " · " + (lead.timeSlot || "—");
      tdClientTime.querySelector(".td-sub").textContent = lead.timezone || "Visitor timezone";
    }
    tr.appendChild(tdClientTime);
  }

  const tdStatus = document.createElement("td");
  const pill = document.createElement("span");
  pill.className = "status-pill";
  pill.setAttribute("data-status", lead.status || "booked");
  pill.textContent = formatStatusLabel(lead.status);
  tdStatus.appendChild(pill);
  const commChip = document.createElement("span");
  commChip.className = "comm-summary-line";
  commChip.textContent = getAutomationSummaryText(lead);
  tdStatus.appendChild(commChip);
  tr.appendChild(tdStatus);

  const tdAct = document.createElement("td");
  const actWrap = document.createElement("div");
  actWrap.className = "crm-row-actions";
  const inspectBtn = document.createElement("button");
  inspectBtn.type = "button";
  inspectBtn.className = "adm-btn adm-btn-outline adm-btn-sm";
  inspectBtn.textContent = isFullTable ? "Manage ->" : "Inspect";
  inspectBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openLeadDrawer(lead.id);
  });
  actWrap.appendChild(inspectBtn);

  if (isFullTable) {
    const quickBtn = document.createElement("button");
    quickBtn.type = "button";
    if (lead.status === "deleted") {
      quickBtn.className = "adm-btn adm-btn-outline adm-btn-sm";
      quickBtn.textContent = "Restore";
      quickBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const ok = await openConfirmDialog({
          kicker: "Restore Lead",
          title: "Restore " + formatLeadDisplayName(lead) + "?",
          message: "This moves the lead out of Trash / Junk back into your active pipeline.",
          confirmLabel: "Yes, Restore"
        });
        if (!ok) return;
        quickBtn.disabled = true;
        try {
          await restoreLead(lead);
          showAdminToast("Restored " + formatLeadDisplayName(lead) + " to pipeline.", false);
        } catch (err) {
          showAdminToast("Restore failed: " + (err.message || "Permission denied"), true);
          quickBtn.disabled = false;
        }
      });
    } else {
      quickBtn.className = "adm-btn adm-btn-outline adm-btn-sm adm-btn-trash";
      quickBtn.textContent = "Trash";
      quickBtn.title = "Move testing / junk lead to Trash";
      quickBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const ok = await openConfirmDialog({
          kicker: "Soft Delete",
          title: "Move " + formatLeadDisplayName(lead) + " to Trash?",
          message: "Moves this lead to Trash / Junk and frees any booked time slot. You can restore it anytime.",
          confirmLabel: "Yes, Move to Trash",
          danger: true
        });
        if (!ok) return;
        quickBtn.disabled = true;
        try {
          await softDeleteLead(lead);
          showAdminToast("Moved " + formatLeadDisplayName(lead) + " to Trash / Junk.", false);
        } catch (err) {
          showAdminToast("Move to Trash failed: " + (err.message || "Permission denied"), true);
          quickBtn.disabled = false;
        }
      });
    }
    actWrap.appendChild(quickBtn);
  }

  tdAct.appendChild(actWrap);
  tr.appendChild(tdAct);

  return tr;
}

function renderDashboard() {
  const activeLeads = allLeads.filter((l) => l.status !== "deleted");
  const deletedCount = allLeads.length - activeLeads.length;
  const total = activeLeads.length;
  const partialCount = activeLeads.filter((l) => l.status === "partial").length;
  const contactedCount = activeLeads.filter((l) => l.status === "contacted").length;
  const bookedOnly = activeLeads.filter((l) => l.status === "booked").length;
  const confirmed = activeLeads.filter((l) => l.status === "confirmed").length;
  const completed = activeLeads.filter((l) => l.status === "completed").length;
  const cancelled = activeLeads.filter((l) => l.status === "cancelled").length;
  const withSite = activeLeads.filter((l) => l.website && String(l.website).trim()).length;
  const lockedCount = Object.values(bookedSlots).filter((v) => v && v.booked === true).length;

  navCrmCount.textContent = String(total);
  if (trashFilterChip) {
    trashFilterChip.textContent = deletedCount ? "Trash / Junk (" + deletedCount + ")" : "Trash / Junk";
  }
  kpiTotal.textContent = String(total);
  kpiWebsiteRate.textContent = partialCount + " partial unbooked · " + (total ? Math.round((withSite / total) * 100) : 0) + "% with URL";
  kpiBooked.textContent = String(bookedOnly + confirmed);
  kpiConfirmedSub.textContent = confirmed + " confirmed · " + bookedOnly + " pending";
  kpiCompleted.textContent = String(completed);
  kpiCancelledSub.textContent = cancelled + " cancelled · " + contactedCount + " contacted";
  kpiSlots.textContent = String(lockedCount);

  renderBarRows(pipelineFunnel, total ? [
    { label: "Partial / Unbooked (Follow Up)", count: partialCount },
    { label: "Contacted (Follow Up Sent)", count: contactedCount },
    { label: "Booked (Pending Confirm)", count: bookedOnly },
    { label: "Confirmed Meetings", count: confirmed },
    { label: "Completed Calls", count: completed },
    { label: "Cancelled / Freed", count: cancelled }
  ] : [], total);

  const slotCounts = {};
  const tzCounts = {};
  let bookedSlotSamples = 0;
  activeLeads.forEach((l) => {
    const t = l.adminTime || l.timeSlot;
    if (t) {
      slotCounts[t] = (slotCounts[t] || 0) + 1;
      bookedSlotSamples++;
    }
    const tz = l.timezone || "Not recorded";
    tzCounts[tz] = (tzCounts[tz] || 0) + 1;
  });

  const slotRows = Object.keys(slotCounts)
    .sort((a, b) => slotCounts[b] - slotCounts[a])
    .slice(0, 6)
    .map((k) => ({ label: k + " (" + liveAvailability.adminTimezone.split("/").pop() + ")", count: slotCounts[k] }));
  renderBarRows(overviewSlotChart, slotRows, Math.max(1, bookedSlotSamples));

  renderBarRows(insightsWebsiteChart, total ? [
    { label: "Provided Website / Social Handle", count: withSite },
    { label: "No URL Provided (New Venture)", count: total - withSite }
  ] : [], total);

  const tzRows = Object.keys(tzCounts)
    .sort((a, b) => tzCounts[b] - tzCounts[a])
    .map((k) => ({ label: k, count: tzCounts[k] }));
  renderBarRows(insightsTimezoneChart, tzRows, total);

  /* Recent Leads (Overview) */
  recentLeadsTbody.innerHTML = "";
  const recent = activeLeads.slice(0, 5);
  if (!recent.length) {
    recentLeadsTbody.innerHTML = '<tr><td colspan="5" class="empty-state">No consultations yet.</td></tr>';
  } else {
    recent.forEach((l) => recentLeadsTbody.appendChild(createLeadTableRow(l, false)));
  }

  /* Full CRM Leads (Table + Mobile Cards) */
  const filtered = getFilteredLeads();
  crmLeadsTbody.innerHTML = "";
  crmMobileCards.innerHTML = "";
  if (!filtered.length) {
    crmLeadsTbody.innerHTML = '<tr><td colspan="6" class="empty-state">No consultations match this filter.</td></tr>';
    crmMobileCards.innerHTML = '<p class="empty-state">No consultations match this filter.</p>';
  } else {
    filtered.forEach((l) => {
      crmLeadsTbody.appendChild(createLeadTableRow(l, true));

      const mCard = document.createElement("article");
      mCard.className = "crm-m-card";
      mCard.innerHTML =
        '<div class="kpi-top"><strong class="td-strong"></strong><span class="status-pill"></span></div>' +
        '<span class="td-sub"></span><span class="td-strong"></span><span class="comm-summary-line"></span>' +
        '<div class="crm-row-actions"><button type="button" class="adm-btn adm-btn-outline adm-btn-sm">Inspect &amp; Manage &rarr;</button><button type="button" class="adm-btn adm-btn-outline adm-btn-sm"></button></div>';
      mCard.querySelector(".kpi-top .td-strong").textContent = formatLeadDisplayName(l);
      const sp = mCard.querySelector(".status-pill");
      sp.setAttribute("data-status", l.status || "booked");
      sp.textContent = formatStatusLabel(l.status);
      const mSubParts = [l.company, l.phone, l.email, l.website].filter((v) => v && String(v).trim());
      mCard.querySelector(".td-sub").textContent = mSubParts.join(" · ") || "Partial contact";
      const slotDisplay = getLeadSlotDisplay(l).main;
      const clientSub = (l.status !== "partial" && l.slotKey && l.timeSlot)
        ? " · Client: " + (l.dateLabel || "") + " " + l.timeSlot + " (" + ((l.timezone || "N/A").split("/").pop().replace(/_/g, " ")) + ")"
        : "";
      mCard.querySelectorAll(".td-strong")[1].textContent = slotDisplay + clientSub;
      mCard.querySelector(".comm-summary-line").textContent = getAutomationSummaryText(l);
      const mBtns = mCard.querySelectorAll(".crm-row-actions button");
      mBtns[0].addEventListener("click", () => openLeadDrawer(l.id));
      if (l.status === "deleted") {
        mBtns[1].textContent = "Restore";
        mBtns[1].addEventListener("click", async () => {
          const ok = await openConfirmDialog({
            kicker: "Restore Lead",
            title: "Restore " + formatLeadDisplayName(l) + "?",
            message: "This moves the lead back into your active pipeline.",
            confirmLabel: "Yes, Restore"
          });
          if (!ok) return;
          try {
            await restoreLead(l);
            showAdminToast("Restored " + formatLeadDisplayName(l) + ".", false);
          } catch (err) {
            showAdminToast("Restore failed: " + (err.message || "Permission denied"), true);
          }
        });
      } else {
        mBtns[1].textContent = "Trash";
        mBtns[1].classList.add("adm-btn-trash");
        mBtns[1].addEventListener("click", async () => {
          const ok = await openConfirmDialog({
            kicker: "Soft Delete",
            title: "Move " + formatLeadDisplayName(l) + " to Trash?",
            message: "Moves this lead to Trash / Junk and frees any booked time slot.",
            confirmLabel: "Yes, Move to Trash",
            danger: true
          });
          if (!ok) return;
          try {
            await softDeleteLead(l);
            showAdminToast("Moved " + formatLeadDisplayName(l) + " to Trash / Junk.", false);
          } catch (err) {
            showAdminToast("Move to Trash failed: " + (err.message || "Permission denied"), true);
          }
        });
      }
      crmMobileCards.appendChild(mCard);
    });
  }

  /* Survey Directory (Q1 + Q2 cards) */
  const companyLeads = activeLeads.filter((l) => (l.company && l.company.trim()) || (l.website && l.website.trim()));
  companyDirectory.innerHTML = "";
  if (!companyLeads.length) {
    companyDirectory.innerHTML = '<p class="empty-state">No company submissions yet.</p>';
  } else {
    companyLeads.forEach((l) => {
      const card = document.createElement("div");
      card.className = "dir-card";
      const h = document.createElement("h3");
      h.textContent = l.company || "Unnamed Venture";
      const who = document.createElement("span");
      who.textContent = (l.name || "Visitor") + " · " + (l.timezone || "");
      card.appendChild(h);
      card.appendChild(who);
      if (l.website && l.website.trim()) {
        if (/^https?:\/\//i.test(l.website.trim())) {
          const a = document.createElement("a");
          a.href = l.website.trim();
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = l.website.trim();
          card.appendChild(a);
        } else {
          const s = document.createElement("span");
          s.textContent = l.website.trim();
          card.appendChild(s);
        }
      } else {
        const s = document.createElement("span");
        s.textContent = "No website/social provided";
        card.appendChild(s);
      }
      companyDirectory.appendChild(card);
    });
  }

  renderMeetingsCalendar();

  if (activeLeadId) {
    populateLeadDrawer(activeLeadId);
  }
}

/* ---------------- LEAD INSPECTOR DRAWER ---------------- */
function openLeadDrawer(id) {
  activeLeadId = id;
  noteSaveFeedback.textContent = "";
  if (drawerActionErr) drawerActionErr.textContent = "";
  populateLeadDrawer(id);
  leadDrawerScrim.hidden = false;
}

function closeLeadDrawer() {
  activeLeadId = null;
  leadDrawerScrim.hidden = true;
}

function setQuickLinkState(anchor, hrefVal) {
  if (!anchor) return;
  if (hrefVal) {
    anchor.href = hrefVal;
    anchor.classList.remove("is-disabled");
    anchor.removeAttribute("aria-disabled");
  } else {
    anchor.removeAttribute("href");
    anchor.classList.add("is-disabled");
    anchor.setAttribute("aria-disabled", "true");
  }
}

function populateLeadDrawer(id) {
  const lead = allLeads.find((x) => x.id === id);
  if (!lead) {
    closeLeadDrawer();
    return;
  }

  const displayName = formatLeadDisplayName(lead);
  const tagNote = lead.status === "deleted"
    ? " · TRASH / JUNK"
    : (lead.status === "partial" ? " · PARTIAL LEAD" : "");
  drawerRefCode.textContent = "REF #" + id.slice(-6).toUpperCase() + tagNote;
  drawerLeadName.textContent = displayName;

  if (lead.status === "partial" || !lead.slotKey) {
    const stepNum = lead.highestStep || lead.lastStep || 1;
    drawerSlotAdmin.textContent = "Not booked yet (Dropped at Step " + stepNum + " of 4)";
    drawerSlotClient.textContent = lead.selectedDateLabel && lead.selectedTimeSlot
      ? "Last viewed slot: " + lead.selectedDateLabel + " at " + lead.selectedTimeSlot + " (" + (lead.timezone || "N/A") + ")"
      : "Visitor timezone: " + (lead.timezone || "Not recorded");
  } else {
    drawerSlotAdmin.textContent = (lead.adminDateLabel || lead.dateLabel || "—") + " at " + (lead.adminTime || lead.timeSlot || "—") + " (" + (lead.adminTimezone || liveAvailability.adminTimezone) + ")";
    drawerSlotClient.textContent = "Client local: " + (lead.dateLabel || "—") + " at " + (lead.timeSlot || "—") + " (" + (lead.timezone || "N/A") + ")";
  }

  drawerEmailPhone.textContent = (lead.phone || "No phone") + " · " + (lead.email || "No email");
  renderDrawerCommTimeline(lead);

  const cleanPhone = String(lead.phone || "").replace(/[^+\d]/g, "");
  const waGreeting = lead.status === "partial"
    ? "Hi " + displayName + ", thanks for starting a brand consultation inquiry with Adnan Aga. Would you like to pick a time to speak?"
    : "Hi " + displayName + ", confirming your upcoming brand consultation with Adnan Aga.";
  setQuickLinkState(drawerWaLink, cleanPhone ? "https://wa.me/" + cleanPhone.replace(/^\+/, "") + "?text=" + encodeURIComponent(waGreeting) : "");
  setQuickLinkState(drawerTelLink, cleanPhone ? "tel:" + cleanPhone : "");
  setQuickLinkState(drawerMailLink, lead.email ? "mailto:" + lead.email : "");

  drawerQ1.textContent = lead.company || "Not specified";
  drawerQ2.textContent = lead.website || "Not provided";
  leadNotesInput.value = lead.notes || "";

  drawerStatusBtns.forEach((b) => {
    b.classList.toggle("is-active", b.getAttribute("data-set-status") === (lead.status || "booked"));
  });

  if (drawerRestoreBtn) {
    drawerRestoreBtn.hidden = lead.status !== "deleted";
  }
  if (drawerDeleteBtn) {
    drawerDeleteBtn.textContent = lead.status === "deleted"
      ? "Delete Forever (Permanent)"
      : "Move to Trash (Soft Delete)";
  }
}

closeLeadDrawerBtn.addEventListener("click", closeLeadDrawer);
leadDrawerScrim.addEventListener("click", (e) => {
  if (e.target === leadDrawerScrim) closeLeadDrawer();
});

drawerStatusBtns.forEach((btn) => {
  btn.addEventListener("click", async () => {
    if (!activeLeadId) return;
    const lead = allLeads.find((x) => x.id === activeLeadId);
    if (!lead) return;
    if (drawerActionErr) drawerActionErr.textContent = "";
    const nextStatus = btn.getAttribute("data-set-status");
    if (nextStatus === "cancelled") {
      const ok = await openConfirmDialog({
        kicker: "Cancel Meeting",
        title: "Cancel " + formatLeadDisplayName(lead) + "'s call?",
        message: "This marks the consultation as Cancelled and frees the booked slot so others can book it.",
        confirmLabel: "Yes, Cancel & Free Slot",
        danger: true
      });
      if (!ok) return;
    }
    try {
      await update(ref(db, "leads/" + lead.id), { status: nextStatus, updatedAt: Date.now() });
      if (nextStatus === "cancelled" && lead.slotKey) {
        await set(ref(db, "bookedSlots/" + lead.slotKey), null);
      } else if ((nextStatus === "booked" || nextStatus === "confirmed") && lead.slotKey) {
        await set(ref(db, "bookedSlots/" + lead.slotKey), {
          booked: true,
          dateISO: lead.adminDateISO || lead.dateISO || "",
          timeSlot: lead.adminTime || lead.timeSlot || "",
          utcISO: lead.utcISO || "",
          bookedAt: Date.now()
        });
      }
      showAdminToast("Status updated to " + formatStatusLabel(nextStatus) + ".", false);
    } catch (err) {
      if (drawerActionErr) drawerActionErr.textContent = "Status update failed: " + (err.message || "Permission denied");
      showAdminToast("Status update failed: " + (err.message || "Permission denied"), true);
    }
  });
});

saveLeadNoteBtn.addEventListener("click", async () => {
  if (!activeLeadId) return;
  noteSaveFeedback.textContent = "Saving...";
  if (drawerActionErr) drawerActionErr.textContent = "";
  try {
    await update(ref(db, "leads/" + activeLeadId), { notes: leadNotesInput.value.trim(), updatedAt: Date.now() });
    noteSaveFeedback.textContent = "Saved!";
    showAdminToast("Private note saved!", false);
  } catch (err) {
    noteSaveFeedback.textContent = "";
    if (drawerActionErr) drawerActionErr.textContent = "Note save failed: " + (err.message || "Permission denied");
    showAdminToast("Note save failed: " + (err.message || "Permission denied"), true);
  }
});

if (drawerRestoreBtn) {
  drawerRestoreBtn.addEventListener("click", async () => {
    if (!activeLeadId) return;
    const lead = allLeads.find((x) => x.id === activeLeadId);
    if (!lead) return;
    if (drawerActionErr) drawerActionErr.textContent = "";
    const ok = await openConfirmDialog({
      kicker: "Restore Lead",
      title: "Restore " + formatLeadDisplayName(lead) + "?",
      message: "Moves this lead back to your active pipeline and re-locks its slot if it was booked.",
      confirmLabel: "Yes, Restore"
    });
    if (!ok) return;
    try {
      await restoreLead(lead);
      showAdminToast("Restored " + formatLeadDisplayName(lead) + " to pipeline.", false);
    } catch (err) {
      if (drawerActionErr) drawerActionErr.textContent = "Restore failed: " + (err.message || "Permission denied");
      showAdminToast("Restore failed: " + (err.message || "Permission denied"), true);
    }
  });
}

drawerDeleteBtn.addEventListener("click", async () => {
  if (!activeLeadId) return;
  const lead = allLeads.find((x) => x.id === activeLeadId);
  if (!lead) return;
  if (drawerActionErr) drawerActionErr.textContent = "";
  try {
    if (lead.status === "deleted") {
      const ok = await openConfirmDialog({
        kicker: "Permanent Delete",
        title: "Delete " + formatLeadDisplayName(lead) + " forever?",
        message: "This permanently removes the record from Firebase and cannot be undone.",
        confirmLabel: "Delete Forever",
        danger: true
      });
      if (!ok) return;
      await remove(ref(db, "leads/" + lead.id));
      if (lead.slotKey && lead.status !== "cancelled") {
        await set(ref(db, "bookedSlots/" + lead.slotKey), null);
      }
      showAdminToast("Lead permanently deleted.", false);
    } else {
      const ok = await openConfirmDialog({
        kicker: "Soft Delete",
        title: "Move " + formatLeadDisplayName(lead) + " to Trash?",
        message: "Moves this lead to Trash / Junk and frees any booked slot. You can restore it later.",
        confirmLabel: "Yes, Move to Trash",
        danger: true
      });
      if (!ok) return;
      await softDeleteLead(lead);
      showAdminToast("Moved " + formatLeadDisplayName(lead) + " to Trash / Junk.", false);
    }
    closeLeadDrawer();
  } catch (err) {
    if (drawerActionErr) drawerActionErr.textContent = "Action failed: " + (err.message || "Permission denied");
    showAdminToast("Action failed: " + (err.message || "Permission denied"), true);
  }
});

/* ---------------- FIREBASE AUTH & SUBSCRIPTIONS ---------------- */
function detachListeners() {
  if (unsubLeads) { unsubLeads(); unsubLeads = null; }
  if (unsubSlots) { unsubSlots(); unsubSlots = null; }
  if (unsubAvail) { unsubAvail(); unsubAvail = null; }
}

async function attachAdminData(user) {
  detachListeners();
  renderScheduleEditor();

  try {
    if (user && typeof user.getIdToken === "function") {
      await user.getIdToken();
    }
  } catch {
    // Proceed with existing session token
  }

  unsubLeads = onValue(ref(db, "leads"), (snap) => {
    const val = snap.val() || {};
    allLeads = Object.keys(val)
      .map((id) => Object.assign({ id }, val[id]))
      .sort((a, b) => ((b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)));
    if (authChecking) authChecking.hidden = true;
    authSection.hidden = true;
    dashboardSection.hidden = false;
    renderDashboard();
  }, (err) => {
    detachListeners();
    if (authChecking) authChecking.hidden = true;
    dashboardSection.hidden = true;
    authSection.hidden = false;
    authError.textContent = "Access denied for " + (auth.currentUser?.email || "this account") + " (" + (err.code || "permission_denied") + "). Publish database.rules.json or sign in with your admin account.";
  });

  unsubSlots = onValue(ref(db, "bookedSlots"), (snap) => {
    bookedSlots = snap.val() || {};
    renderDashboard();
  }, () => {});

  unsubAvail = onValue(ref(db, "availability"), (snap) => {
    if (snap.exists() && snap.val()) {
      liveAvailability = normalizeAvailability(snap.val());
      if (!hasUnsavedScheduleDraft) {
        draftAvailability = normalizeAvailability(snap.val());
      }
      renderScheduleEditor();
      renderDashboard();
    }
  }, () => {});
}

const LAST_EMAIL_KEY = "adnan_admin_last_email";
try {
  const savedEmail = localStorage.getItem(LAST_EMAIL_KEY);
  if (savedEmail && adminEmailInput && !adminEmailInput.value) {
    adminEmailInput.value = savedEmail;
  }
} catch {}

setPersistence(auth, browserLocalPersistence).catch(() => {});

onAuthStateChanged(auth, (user) => {
  if (user) {
    authError.textContent = "";
    attachAdminData(user);
  } else {
    detachListeners();
    if (authChecking) authChecking.hidden = true;
    dashboardSection.hidden = true;
    authSection.hidden = false;
  }
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.textContent = "";
  const email = adminEmailInput ? adminEmailInput.value.trim() : "";
  const pass = document.getElementById("adminPass").value;
  if (!email || !pass) {
    authError.textContent = "Please enter both admin email and password.";
    return;
  }
  loginBtn.disabled = true;
  try {
    const keepSignedIn = rememberMeInput ? rememberMeInput.checked : true;
    await setPersistence(auth, keepSignedIn ? browserLocalPersistence : browserSessionPersistence);
    await signInWithEmailAndPassword(auth, email, pass);
    try {
      if (keepSignedIn) localStorage.setItem(LAST_EMAIL_KEY, email);
      else localStorage.removeItem(LAST_EMAIL_KEY);
    } catch {}
  } catch (err) {
    authError.textContent = err.message || "Sign-in failed.";
  } finally {
    loginBtn.disabled = false;
  }
});

signOutBtn.addEventListener("click", async () => {
  const ok = await openConfirmDialog({
    kicker: "Session",
    title: "Sign out of Studio Console?",
    message: "You will need to enter your admin password next time you open the console.",
    confirmLabel: "Sign Out",
    danger: true
  });
  if (ok) signOut(auth);
});

globalSearchInput.addEventListener("input", () => {
  searchQuery = globalSearchInput.value;
  const crmPanel = document.querySelector('[data-view-panel="crm"]');
  if (searchQuery.trim() && crmPanel && crmPanel.hidden) {
    switchView("crm");
  }
  renderDashboard();
});

filterChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    activeFilter = chip.getAttribute("data-filter") || "all";
    filterChips.forEach((c) => c.classList.toggle("is-active", c === chip));
    renderDashboard();
  });
});

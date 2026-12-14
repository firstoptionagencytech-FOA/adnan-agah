import { db, initAnalytics } from "./firebase-config.js";
import {
  DEFAULT_AVAILABILITY,
  PRESET_TIMEZONES,
  getBrowserTimezone,
  buildBookableSchedule,
  pad2
} from "./availability-utils.js";
import {
  ref,
  onValue,
  push,
  set,
  update,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

initAnalytics();

(function () {
  "use strict";

  var PROJECTS = [
    {
      title: "Discretion",
      sub: "Official Key Art · Seen on Netflix",
      img: "assets/film-discretion.webp",
      alt: "Official film poster key art for Discretion, seen on Netflix",
      desc: "Theatrical and streaming key art direction crafted for international release on Netflix."
    },
    {
      title: "Language Arts",
      sub: "Official Key Art · Seen on Prime Video",
      img: "assets/ka-language-arts.webp",
      alt: "Official film poster key art for Language Arts, seen on Prime Video",
      desc: "Intimate literary one-sheet and bespoke title treatment for Kairos Productions, streaming on Prime Video."
    },
    {
      title: "Cordillera International Film Festival",
      sub: "Official Festival Poster · Reno, USA",
      img: "assets/ka-cordillera-1.webp",
      alt: "Cordillera International Film Festival Reno Nevada hot air balloon poster",
      desc: "Official festival poster selected in Reno, USA — poster contest winner two years running."
    },
    {
      title: "The Bunker (Wide Key Art)",
      sub: "Theatrical Key Art · Hanson Productions, Los Angeles",
      img: "assets/ka-bunker-wide.webp",
      alt: "The Bunker widescreen theatrical key art",
      desc: "Sci-fi thriller widescreen key art and lighting direction created for Hanson Productions in Los Angeles."
    },
    {
      title: "Ash & Dust (Wide Key Art)",
      sub: "Theatrical Key Art · Dystopian Films",
      img: "assets/ka-ash-dust-wide.webp",
      alt: "Ash and Dust widescreen theatrical key art",
      desc: "Ensemble widescreen key art and custom weathered typography for An Adrian Langley Film."
    },
    {
      title: "The Auteur Theory (Wide Key Art)",
      sub: "Theatrical Key Art · Reimagined",
      img: "assets/ka-auteur-wide.webp",
      alt: "The Auteur Theory wide key art",
      desc: "Editorial comedy key art and illustrated cast arrangement for Black Sand Pictures."
    },
    {
      title: "Llegara Remix",
      sub: "Album & Vinyl Cover · Kabir Sehgal & Emilio Solla",
      img: "assets/ka-llegara-vinyl.webp",
      alt: "Llegara Remix vinyl record sleeve featuring golden spire artwork",
      desc: "Custom fragmented wordmark and golden spire sleeve design for Grammy-winning producers."
    },
    {
      title: "30th Tribute",
      sub: "Concert Key Art · Branche Ta Grange",
      img: "assets/ka-tribute.webp",
      alt: "30th Tribute concert key art for Branche Ta Grange",
      desc: "Illustrated anniversary concert key art crafted from pencil sketch to final theatrical release."
    },
    {
      title: "Disclosure",
      sub: "Official Key Art · Seen on Netflix",
      img: "assets/ka-disclosure.webp",
      alt: "Official film poster key art for Disclosure, seen on Netflix",
      desc: "Bold character-driven streaming key art created for global release on Netflix."
    },
    {
      title: "Before El Finâ",
      sub: "Key Art · Bearleft / Cornelsen Films",
      img: "assets/film-before-el-fina.webp",
      alt: "Before El Fina official film poster",
      desc: "Atmospheric theatrical poster direction for Bearleft Films and Cornelsen Films."
    },
    {
      title: "The Yesterday",
      sub: "Key Art · Philosopher Fox Films",
      img: "assets/ka-yesterday.webp",
      alt: "The Yesterday movie poster",
      desc: "Independent drama key art crafted for Philosopher Fox Films."
    },
    {
      title: "Infidelity",
      sub: "Key Art · Golden Eye Productions",
      img: "assets/ka-infidelity.webp",
      alt: "Infidelity movie poster",
      desc: "Feature film poster direction created for Golden Eye Productions."
    },
    {
      title: "Praxis Assist — United Kingdom",
      sub: "Brand Identity · Compliance & Advisory",
      img: "assets/praxis-cards.webp",
      alt: "Praxis Assist monogrammed business cards in sunlight",
      desc: "Making professionalism and trust visible through a refined brand identity — reception signage, tactile cards and office collateral."
    },
    {
      title: "Danat Al Bahrain — Identity Design",
      sub: "Identity Design · Bahrain & UAE",
      img: "assets/danat-hero.webp",
      alt: "Danat Al Bahrain navy leather folders, pearl shell crest and gold-edged stationery",
      desc: "Expressing heritage and elegance through a distinctive visual language — bespoke crest, gold-foil stationery, leather hospitality folders and packaging."
    },
    {
      title: "The Ticket Fairy — International",
      sub: "Campaign System · Global",
      img: "assets/ticket-fairy.webp",
      alt: "Three live event campaign posters created for The Ticket Fairy",
      desc: "Creating a consistent campaign system in a market where every second of attention matters."
    }
  ];

  var workModal = document.getElementById("workModal");
  var consultModal = document.getElementById("consultModal");
  var mobileDrawer = document.getElementById("mobileDrawer");

  var closeWorkModalBtn = document.getElementById("closeWorkModal");
  var workModalTitle = document.getElementById("workModalTitle");
  var workModalSub = document.getElementById("workModalSub");
  var workModalImg = document.getElementById("workModalImg");
  var workModalDesc = document.getElementById("workModalDesc");
  var workCount = document.getElementById("workCount");
  var workThumbs = document.getElementById("workThumbs");
  var workPrevBtn = document.getElementById("workPrevBtn");
  var workNextBtn = document.getElementById("workNextBtn");
  var workToConsultBtn = document.getElementById("workToConsultBtn");

  var activeWorkIdx = 0;
  var lastFocusedEl = null;

  if (workThumbs) {
    PROJECTS.forEach(function (proj, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "work-thumb" + (idx === 0 ? " is-active" : "");
      btn.setAttribute("aria-label", "Show " + proj.title);
      var img = document.createElement("img");
      img.src = proj.img;
      img.alt = "";
      img.loading = "lazy";
      btn.appendChild(img);
      btn.addEventListener("click", function () {
        renderWorkModal(idx);
      });
      workThumbs.appendChild(btn);
    });
  }

  function renderWorkModal(idx) {
    var total = PROJECTS.length;
    activeWorkIdx = ((idx % total) + total) % total;
    var item = PROJECTS[activeWorkIdx];

    if (workModalTitle) workModalTitle.textContent = item.title;
    if (workModalSub) workModalSub.textContent = item.sub;
    if (workModalImg) {
      workModalImg.src = item.img;
      workModalImg.alt = item.alt;
    }
    if (workModalDesc) workModalDesc.textContent = item.desc;
    if (workCount) workCount.textContent = (activeWorkIdx + 1) + " / " + total;

    if (workThumbs) {
      Array.prototype.slice.call(workThumbs.querySelectorAll(".work-thumb")).forEach(function (t, i) {
        t.classList.toggle("is-active", i === activeWorkIdx);
      });
    }
  }

  function syncModalBodyState() {
    var open = Boolean(
      (workModal && !workModal.hidden) ||
      (mobileDrawer && !mobileDrawer.hidden) ||
      (consultModal && !consultModal.hidden)
    );
    document.body.classList.toggle("modal-open", open);
  }

  function openWorkModal(idx) {
    if (!workModal) return;
    lastFocusedEl = document.activeElement;
    renderWorkModal(idx);
    workModal.hidden = false;
    syncModalBodyState();
    var activeProject = PROJECTS[activeWorkIdx];
    if (activeProject) {
      trackMetaPixel("trackCustom", "PortfolioView", {
        project_title: activeProject.title,
        project_index: activeWorkIdx
      });
    }
    if (closeWorkModalBtn) closeWorkModalBtn.focus();
  }

  function closeWorkModal() {
    if (!workModal) return;
    workModal.hidden = true;
    syncModalBodyState();
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") lastFocusedEl.focus();
  }

  Array.prototype.slice.call(document.querySelectorAll("[data-work]")).forEach(function (btn) {
    btn.addEventListener("click", function () {
      var idx = parseInt(btn.getAttribute("data-work"), 10);
      openWorkModal(isNaN(idx) ? 0 : idx);
    });
  });

  if (closeWorkModalBtn) closeWorkModalBtn.addEventListener("click", closeWorkModal);
  if (workPrevBtn) workPrevBtn.addEventListener("click", function () { renderWorkModal(activeWorkIdx - 1); });
  if (workNextBtn) workNextBtn.addEventListener("click", function () { renderWorkModal(activeWorkIdx + 1); });

  if (workModal) {
    workModal.addEventListener("click", function (e) {
      if (e.target === workModal) closeWorkModal();
    });
  }

  if (workToConsultBtn) {
    workToConsultBtn.addEventListener("click", function () {
      workModal.hidden = true;
      openConsultModal("work_case_study");
    });
  }

  /* ---------- Mobile Drawer ---------- */
  var menuToggleBtn = document.getElementById("menuToggleBtn");
  var closeDrawerBtn = document.getElementById("closeDrawerBtn");
  var drawerConsultBtn = document.getElementById("drawerConsultBtn");

  function openDrawer() {
    if (!mobileDrawer) return;
    lastFocusedEl = document.activeElement;
    mobileDrawer.hidden = false;
    syncModalBodyState();
    if (menuToggleBtn) menuToggleBtn.setAttribute("aria-expanded", "true");
    if (closeDrawerBtn) closeDrawerBtn.focus();
  }

  function closeDrawer() {
    if (!mobileDrawer) return;
    mobileDrawer.hidden = true;
    syncModalBodyState();
    if (menuToggleBtn) menuToggleBtn.setAttribute("aria-expanded", "false");
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") lastFocusedEl.focus();
  }

  if (menuToggleBtn) menuToggleBtn.addEventListener("click", openDrawer);
  if (closeDrawerBtn) closeDrawerBtn.addEventListener("click", closeDrawer);
  if (mobileDrawer) {
    mobileDrawer.addEventListener("click", function (e) {
      if (e.target === mobileDrawer) closeDrawer();
    });
  }

  Array.prototype.slice.call(document.querySelectorAll("[data-close-drawer]")).forEach(function (link) {
    link.addEventListener("click", function () {
      if (mobileDrawer) mobileDrawer.hidden = true;
      syncModalBodyState();
      if (menuToggleBtn) menuToggleBtn.setAttribute("aria-expanded", "false");
    });
  });

  if (drawerConsultBtn) {
    drawerConsultBtn.addEventListener("click", function () {
      mobileDrawer.hidden = true;
      if (menuToggleBtn) menuToggleBtn.setAttribute("aria-expanded", "false");
      openConsultModal("mobile_drawer");
    });
  }

  /* ---------- Meta Pixel Funnel & Virtual URL Tracking (Single-Page Popup -> /thank-you) ---------- */
  var BASE_PAGE_TITLE = document.title || "Adnan Aga — Brand Strategy & Design";
  var FUNNEL_ROUTES = {
    1: { path: "/book-consultation", title: "Book Consultation — Step 1 · Adnan Aga" },
    2: { path: "/book-consultation-details", title: "Book Consultation — Step 2 · Adnan Aga" },
    3: { path: "/book-consultation-schedule", title: "Book Consultation — Step 3 · Adnan Aga" },
    4: { path: "/thank-you", title: "Thank You — Consultation Booked · Adnan Aga" }
  };
  var FUNNEL_PATH_TO_STEP = {
    "/book-consultation": 1,
    "/book-consultation-details": 2,
    "/book-consultation-schedule": 3,
    "/thank-you": 4
  };
  var initialPathname = (window.location && window.location.pathname) ? window.location.pathname : "/";
  var normalizedInitialPath = initialPathname.length > 1 ? initialPathname.replace(/\/+$/, "") : initialPathname;
  var homeBasePath = Object.prototype.hasOwnProperty.call(FUNNEL_PATH_TO_STEP, normalizedInitialPath)
    ? "/"
    : (initialPathname || "/");

  function getUtmAttribution() {
    var out = {};
    try {
      var sp = new URLSearchParams(window.location.search || "");
      ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (k) {
        var val = sp.get(k);
        if (val) out[k] = val;
      });
    } catch {}
    return out;
  }

  function inferCtaSource(triggerOrSource) {
    if (typeof triggerOrSource === "string" && triggerOrSource) return triggerOrSource;
    var el = triggerOrSource && triggerOrSource.currentTarget ? triggerOrSource.currentTarget : triggerOrSource;
    if (!el || typeof el.closest !== "function") return "landing_cta";
    if (el.id === "navConsultBtn") return "navbar";
    if (el.id === "drawerConsultBtn") return "mobile_drawer";
    if (el.id === "workToConsultBtn") return "work_case_study";
    if (el.closest(".cta-sticky")) return "sticky_bar";
    if (el.closest("#top")) return "hero";
    var sec = el.closest("section[id]");
    if (sec && sec.id) return "section_" + sec.id;
    if (el.closest("footer")) return "footer";
    return "landing_cta";
  }

  function syncFunnelUrl(stepOrZero, options) {
    var useReplace = Boolean(options && options.replace);
    var route = stepOrZero >= 1 ? FUNNEL_ROUTES[stepOrZero] : null;
    var search = (window.location && window.location.search) ? window.location.search : "";
    var hash = (!route && window.location && window.location.hash) ? window.location.hash : "";
    var targetPath = route ? route.path : homeBasePath;
    var targetTitle = route ? route.title : BASE_PAGE_TITLE;
    var targetFull = targetPath + search + hash;

    try {
      document.title = targetTitle;
      if (window.location && window.location.protocol !== "file:" && window.history && typeof window.history.pushState === "function") {
        var currentFull = (window.location.pathname || "/") + search + (route ? "" : hash);
        if (currentFull !== targetFull) {
          window.history[useReplace ? "replaceState" : "pushState"]({ aaConsultStep: stepOrZero }, "", targetFull);
        }
      }
    } catch {}
  }

  function trackMetaPixel(method, eventName, params, eventId) {
    var cleanParams = params ? Object.assign({}, params) : null;
    try {
      if (!window.__aaPixelLog) window.__aaPixelLog = [];
      window.__aaPixelLog.push({
        method: method,
        eventName: eventName,
        path: (window.location && window.location.pathname) ? window.location.pathname : "/",
        eventID: eventId || null,
        params: cleanParams,
        ts: Date.now()
      });
      if (window.__aaPixelLog.length > 50) window.__aaPixelLog.shift();
    } catch {}

    try {
      if (typeof window.fbq !== "function") return;
      var opts = eventId ? { eventID: eventId } : undefined;
      if (opts && cleanParams) window.fbq(method, eventName, cleanParams, opts);
      else if (opts) window.fbq(method, eventName, {}, opts);
      else if (cleanParams) window.fbq(method, eventName, cleanParams);
      else window.fbq(method, eventName);
    } catch {}
  }

  var sentWaTriggers = {};
  function triggerWhatsAppAutomation(action, leadId, draftToken) {
    if (!action || !leadId || !draftToken) return;
    if (window.location && window.location.protocol === "file:") return;
    var dedupeKey = action + ":" + leadId;
    if (sentWaTriggers[dedupeKey]) return;
    sentWaTriggers[dedupeKey] = true;
    try {
      fetch("/api/wa-trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: action,
          leadId: leadId,
          draftToken: draftToken
        }),
        keepalive: true
      }).catch(function () {});
    } catch {}
  }

  /* ---------- 4-Step Consultation, Brand Assessment & Live Firebase Meeting Booking ---------- */
  var navConsultBtn = document.getElementById("navConsultBtn");
  var closeConsultBtn = document.getElementById("closeConsultBtn");
  var form = document.getElementById("consultForm");
  var confirmBox = document.getElementById("consultConfirm");
  var confirmSummary = document.getElementById("confirmSummary");
  var mailtoLink = document.getElementById("mailtoLink");
  var doneCloseBtn = document.getElementById("doneCloseBtn");
  var downloadIcsBtn = document.getElementById("downloadIcsBtn");
  var scrollBody = document.getElementById("consultScrollBody");
  var confirmBookingBtn = document.getElementById("confirmBookingBtn");
  var slotAvailabilityLabel = document.getElementById("slotAvailabilityLabel");

  var stepLabel = document.getElementById("consultStepLabel");
  var modalTitle = document.getElementById("consultTitle");
  var progressBar = document.getElementById("consultProgressBar");
  var progressSegs = Array.prototype.slice.call(document.querySelectorAll(".prog-seg"));
  var stepEls = Array.prototype.slice.call(document.querySelectorAll(".consult-step"));

  var toStep2Btn = document.getElementById("toStep2Btn");
  var backToStep1Btn = document.getElementById("backToStep1Btn");
  var toStep3Btn = document.getElementById("toStep3Btn");
  var backToStep2Btn = document.getElementById("backToStep2Btn");

  var availabilityConfig = DEFAULT_AVAILABILITY;
  var scheduleDays = [];
  var bookedMap = {};
  var detectedTz = getBrowserTimezone();

  var STEP_META = {
    1: { label: "Step 1 of 4 · Contact Details", title: "Start your brand conversation" },
    2: { label: "Step 2 of 4 · Brand Assessment", title: "Tell us about your business" },
    3: { label: "Step 3 of 4 · Book a Meeting", title: "Choose your consultation slot" },
    4: { label: "Step 4 of 4 · Thank You", title: "You're booked — see you soon" }
  };

  var state = {
    step: 1,
    visitorTz: detectedTz,
    userPickedTz: false,
    selectedDayISO: "",
    selectedSlotKey: "",
    lastBooking: null
  };
  var submittingSlotKey = "";

  /* ---------- Progressive Auto-Save Lead Capture (Before Booking Button) ---------- */
  var DRAFT_STORAGE_KEY = "adnan_aga_consult_draft_v1";
  var DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

  var cNameInput = document.getElementById("cName");
  var cPhoneInput = document.getElementById("cPhone");
  var cEmailInput = document.getElementById("cEmail");
  var cCompanyInput = document.getElementById("cCompany");
  var cWebsiteInput = document.getElementById("cWebsite");

  var draftState = {
    leadId: "",
    draftToken: "",
    createdLocally: false,
    highestStep: 1,
    lastSyncedHash: "",
    timerId: null,
    syncChain: Promise.resolve()
  };

  function generateDraftToken() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return window.crypto.randomUUID();
      }
      if (window.crypto && typeof window.crypto.getRandomValues === "function") {
        var bytes = new Uint8Array(16);
        window.crypto.getRandomValues(bytes);
        return Array.prototype.map.call(bytes, function (b) {
          return ("0" + b.toString(16)).slice(-2);
        }).join("");
      }
    } catch {}
    return "dt_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }

  function getFormInputs() {
    return {
      name: cNameInput ? cNameInput.value.trim() : "",
      phone: cPhoneInput ? cPhoneInput.value.trim() : "",
      email: cEmailInput ? cEmailInput.value.trim() : "",
      company: cCompanyInput ? cCompanyInput.value.trim() : "",
      website: cWebsiteInput ? cWebsiteInput.value.trim() : ""
    };
  }

  function hasAnyLeadInput(fields) {
    return Boolean(fields.name || fields.phone || fields.email || fields.company || fields.website);
  }

  function ensureDraftIdentity() {
    if (!draftState.leadId) {
      draftState.leadId = push(ref(db, "leads")).key;
      draftState.createdLocally = false;
    }
    if (!draftState.draftToken || draftState.draftToken.length < 16) {
      draftState.draftToken = generateDraftToken();
    }
  }

  function saveLocalDraft() {
    try {
      var fields = getFormInputs();
      if (!hasAnyLeadInput(fields) && !draftState.leadId) return;
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
        leadId: draftState.leadId,
        draftToken: draftState.draftToken,
        createdLocally: draftState.createdLocally,
        highestStep: Math.max(draftState.highestStep, state.step),
        step: state.step <= 3 ? state.step : 1,
        visitorTz: state.visitorTz,
        userPickedTz: state.userPickedTz,
        selectedDayISO: state.selectedDayISO,
        selectedSlotKey: state.selectedSlotKey,
        fields: fields,
        savedAt: Date.now()
      }));
    } catch {}
  }

  function clearLocalDraft() {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {}
  }

  function restoreLocalDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (!saved || !saved.savedAt || (Date.now() - saved.savedAt) > DRAFT_TTL_MS) {
        clearLocalDraft();
        return;
      }
      if (saved.leadId && saved.draftToken) {
        draftState.leadId = String(saved.leadId);
        draftState.draftToken = String(saved.draftToken);
        draftState.createdLocally = Boolean(saved.createdLocally);
      }
      if (typeof saved.highestStep === "number") {
        draftState.highestStep = Math.max(1, Math.min(3, saved.highestStep));
      }
      if (saved.visitorTz) {
        state.visitorTz = saved.visitorTz;
        if (saved.userPickedTz) state.userPickedTz = true;
      }
      if (saved.selectedDayISO) state.selectedDayISO = saved.selectedDayISO;
      if (saved.selectedSlotKey) state.selectedSlotKey = saved.selectedSlotKey;

      var f = saved.fields || {};
      if (cNameInput && f.name) cNameInput.value = f.name;
      if (cPhoneInput && f.phone) cPhoneInput.value = f.phone;
      if (cEmailInput && f.email) cEmailInput.value = f.email;
      if (cCompanyInput && f.company) cCompanyInput.value = f.company;
      if (cWebsiteInput && f.website) cWebsiteInput.value = f.website;
    } catch {
      clearLocalDraft();
    }
  }

  function buildDraftPayload() {
    var fields = getFormInputs();
    var chosenSlot = state.selectedSlotKey ? findSlotByKey(state.selectedSlotKey) : null;
    draftState.highestStep = Math.max(draftState.highestStep, state.step <= 3 ? state.step : 3);
    var payload = {
      draftToken: draftState.draftToken,
      name: fields.name.slice(0, 200),
      phone: fields.phone.slice(0, 60),
      email: fields.email.slice(0, 200),
      company: fields.company.slice(0, 200),
      website: fields.website.slice(0, 500),
      timezone: state.visitorTz || detectedTz,
      status: "partial",
      lastStep: state.step <= 3 ? state.step : 3,
      highestStep: draftState.highestStep,
      source: "consultation_modal"
    };
    if (chosenSlot) {
      payload.selectedSlotKey = chosenSlot.slotKey;
      payload.selectedDateISO = chosenSlot.visitorDateISO;
      payload.selectedDateLabel = chosenSlot.visitorDateLabel;
      payload.selectedTimeSlot = chosenSlot.visitorTime;
      payload.selectedAdminDateISO = chosenSlot.adminDateISO;
      payload.selectedAdminDateLabel = chosenSlot.adminDateLabel;
      payload.selectedAdminTime = chosenSlot.adminTime;
      payload.selectedAdminTimezone = chosenSlot.adminTimezone;
    }
    return { fields: fields, payload: payload };
  }

  function flushDraftSave() {
    if (draftState.timerId) {
      clearTimeout(draftState.timerId);
      draftState.timerId = null;
    }
    if (state.step === 4) return draftState.syncChain;

    var fields = getFormInputs();
    if (!hasAnyLeadInput(fields)) return draftState.syncChain;

    ensureDraftIdentity();
    var built = buildDraftPayload();
    var hash = JSON.stringify(built.payload);
    saveLocalDraft();
    if (hash === draftState.lastSyncedHash) return draftState.syncChain;
    draftState.lastSyncedHash = hash;

    draftState.syncChain = draftState.syncChain.then(async function () {
      var targetId = draftState.leadId;
      var writeBody = Object.assign({}, built.payload, {
        draftToken: draftState.draftToken,
        updatedAt: serverTimestamp()
      });
      if (!draftState.createdLocally) {
        writeBody.createdAt = serverTimestamp();
      }
      try {
        await update(ref(db, "leads/" + targetId), writeBody);
        draftState.createdLocally = true;
        saveLocalDraft();
      } catch (err) {
        var code = err && err.code ? String(err.code) : "";
        if (code.indexOf("PERMISSION_DENIED") !== -1 || code.indexOf("permission") !== -1) {
          draftState.leadId = push(ref(db, "leads")).key;
          draftState.draftToken = generateDraftToken();
          draftState.createdLocally = false;
          saveLocalDraft();
          var retryBody = Object.assign({}, built.payload, {
            draftToken: draftState.draftToken,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
          await update(ref(db, "leads/" + draftState.leadId), retryBody);
          draftState.createdLocally = true;
          saveLocalDraft();
        } else {
          draftState.lastSyncedHash = "";
        }
      }
    }).catch(function () {
      draftState.lastSyncedHash = "";
    });

    return draftState.syncChain;
  }

  function scheduleDraftSave(delayMs) {
    saveLocalDraft();
    if (draftState.timerId) clearTimeout(draftState.timerId);
    draftState.timerId = setTimeout(function () {
      draftState.timerId = null;
      flushDraftSave();
    }, typeof delayMs === "number" ? delayMs : 450);
  }

  restoreLocalDraft();

  [cNameInput, cPhoneInput, cEmailInput, cCompanyInput, cWebsiteInput].forEach(function (inp) {
    if (!inp) return;
    inp.addEventListener("input", function () {
      scheduleDraftSave(450);
    });
    inp.addEventListener("blur", function () {
      flushDraftSave();
    });
    inp.addEventListener("change", function () {
      flushDraftSave();
    });
  });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") flushDraftSave();
  });
  window.addEventListener("pagehide", function () {
    flushDraftSave();
  });

  var visitorTzSelect = document.getElementById("visitorTzSelect");
  var dateStrip = document.getElementById("dateStrip");
  var timeGrid = document.getElementById("timeGrid");
  var selectedDayTitle = document.getElementById("selectedDayTitle");
  var dayScrollLeftBtn = document.getElementById("dayScrollLeftBtn");
  var dayScrollRightBtn = document.getElementById("dayScrollRightBtn");

  if (dayScrollLeftBtn && dateStrip) {
    dayScrollLeftBtn.addEventListener("click", function () {
      dateStrip.scrollBy({ left: -170, behavior: "smooth" });
    });
  }
  if (dayScrollRightBtn && dateStrip) {
    dayScrollRightBtn.addEventListener("click", function () {
      dateStrip.scrollBy({ left: 170, behavior: "smooth" });
    });
  }

  /* Populate global timezone picker cleanly (auto-detected + presets) */
  if (visitorTzSelect) {
    var seenTz = {};
    var optsList = [{ id: detectedTz, label: "Auto (" + detectedTz.replace(/_/g, " ") + ")" }];
    PRESET_TIMEZONES.forEach(function (t) {
      optsList.push(t);
    });
    optsList.forEach(function (item) {
      if (seenTz[item.id]) return;
      seenTz[item.id] = true;
      var opt = document.createElement("option");
      opt.value = item.id;
      opt.textContent = item.label;
      visitorTzSelect.appendChild(opt);
    });
    if (!seenTz[state.visitorTz]) state.visitorTz = detectedTz;
    visitorTzSelect.value = state.visitorTz;
    visitorTzSelect.addEventListener("change", function () {
      state.visitorTz = visitorTzSelect.value || detectedTz;
      state.userPickedTz = true;
      setError("bookingErr", "");
      renderCalendarUI();
      scheduleDraftSave(250);
    });
  }

  function findSlotByKey(slotKey) {
    for (var i = 0; i < scheduleDays.length; i++) {
      var found = scheduleDays[i].slots.find(function (s) { return s.slotKey === slotKey; });
      if (found) return found;
    }
    return null;
  }

  function renderCalendarUI() {
    scheduleDays = buildBookableSchedule(availabilityConfig, bookedMap, state.visitorTz, 10);

    if (!scheduleDays.length) {
      if (dateStrip) dateStrip.innerHTML = "";
      if (timeGrid) timeGrid.innerHTML = '<p class="empty-note">No upcoming consultation slots configured right now.</p>';
      return;
    }

    var activeDay = scheduleDays.find(function (d) { return d.dateISO === state.selectedDayISO; }) ||
      scheduleDays.find(function (d) { return d.openCount > 0; }) ||
      scheduleDays[0];
    state.selectedDayISO = activeDay.dateISO;
    if (selectedDayTitle) selectedDayTitle.textContent = activeDay.dateLabel;

    var selectedInDay = activeDay.slots.find(function (s) { return s.slotKey === state.selectedSlotKey && !s.isBooked; });
    if (!selectedInDay) {
      selectedInDay = activeDay.slots.find(function (s) { return !s.isBooked; }) || null;
      state.selectedSlotKey = selectedInDay ? selectedInDay.slotKey : "";
    }

    if (dateStrip) {
      dateStrip.innerHTML = "";
      scheduleDays.forEach(function (d) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "date-card" + (d.dateISO === state.selectedDayISO ? " is-selected" : "");
        btn.setAttribute("aria-pressed", d.dateISO === state.selectedDayISO ? "true" : "false");
        btn.disabled = d.openCount === 0;
        btn.innerHTML =
          '<span class="date-card-dow">' + d.dow + "</span>" +
          '<span class="date-card-day">' + d.dayShort + "</span>" +
          '<span class="date-card-open">' + (d.openCount === 0 ? "Full" : d.openCount + " open") + "</span>";
        btn.addEventListener("click", function () {
          if (d.openCount === 0) return;
          state.selectedDayISO = d.dateISO;
          setError("bookingErr", "");
          renderCalendarUI();
          scheduleDraftSave(250);
        });
        dateStrip.appendChild(btn);
      });
    }

    if (timeGrid) {
      timeGrid.innerHTML = "";
      if (slotAvailabilityLabel) {
        var tzShort = String(state.visitorTz || detectedTz).split("/").pop().replace(/_/g, " ");
        slotAvailabilityLabel.textContent = activeDay.openCount === 0
          ? "No slots open"
          : activeDay.openCount + " of " + activeDay.slots.length + " open · " + tzShort;
      }
      activeDay.slots.forEach(function (slot) {
        var selected = !slot.isBooked && slot.slotKey === state.selectedSlotKey;
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "time-slot" + (slot.isBooked ? " is-booked" : "") + (selected ? " is-selected" : "");
        btn.setAttribute("aria-pressed", selected ? "true" : "false");
        btn.disabled = slot.isBooked;
        btn.innerHTML =
          '<span class="time-slot-main">' + slot.visitorTime + "</span>" +
          '<span class="time-slot-tag">' + (slot.isBooked ? "Booked" : "Available") + "</span>";
        btn.addEventListener("click", function () {
          if (slot.isBooked) return;
          var changed = state.selectedSlotKey !== slot.slotKey;
          state.selectedSlotKey = slot.slotKey;
          setError("bookingErr", "");
          renderCalendarUI();
          scheduleDraftSave(250);
          if (changed && funnelTracker.sentSlotKey !== slot.slotKey) {
            funnelTracker.sentSlotKey = slot.slotKey;
            trackMetaPixel("trackCustom", "ConsultSlotSelected", {
              slot_date: slot.visitorDateISO,
              slot_time: slot.visitorTime,
              visitor_timezone: slot.visitorTimezone
            }, "slot_" + (funnelTracker.attemptId || "s") + "_" + slot.slotKey);
          }
        });
        timeGrid.appendChild(btn);
      });
    }
  }

  /* Subscribe live to admin Availability settings AND bookedSlots lock state */
  try {
    onValue(ref(db, "availability"), function (snap) {
      if (snap.exists() && snap.val()) {
        availabilityConfig = snap.val();
        var defTz = availabilityConfig.defaultVisitorTimezone;
        if (!state.userPickedTz) {
          var targetTz = (defTz && defTz !== "auto") ? defTz : detectedTz;
          if (seenTz && !seenTz[targetTz] && visitorTzSelect) {
            seenTz[targetTz] = true;
            var extraOpt = document.createElement("option");
            extraOpt.value = targetTz;
            extraOpt.textContent = targetTz.replace(/_/g, " ");
            visitorTzSelect.appendChild(extraOpt);
          }
          state.visitorTz = targetTz;
          if (visitorTzSelect) visitorTzSelect.value = targetTz;
        }
      }
      if (!submittingSlotKey) renderCalendarUI();
    }, function () {
      if (!submittingSlotKey) renderCalendarUI();
    });

    onValue(ref(db, "bookedSlots"), function (snap) {
      bookedMap = snap.val() || {};
      if (submittingSlotKey && state.selectedSlotKey === submittingSlotKey) {
        return;
      }
      var chosen = state.selectedSlotKey ? bookedMap[state.selectedSlotKey] : null;
      var wasTaken = Boolean(chosen && chosen.booked === true);
      renderCalendarUI();
      if (wasTaken && state.step === 3 && !submittingSlotKey) {
        setError("bookingErr", "Another visitor just reserved that slot — selected the next available time.");
      }
    }, function () {
      if (!submittingSlotKey) renderCalendarUI();
    });
  } catch {
    renderCalendarUI();
  }
  renderCalendarUI();

  var funnelTracker = {
    attemptId: "",
    ctaSource: "landing_cta",
    sentPopupOpen: false,
    sentStep2: false,
    sentLead: false,
    sentStep3: false,
    sentSlotKey: "",
    sentBookingIds: {}
  };

  function resetFunnelTracker(ctaSource) {
    funnelTracker.attemptId = generateDraftToken().slice(0, 12);
    funnelTracker.ctaSource = ctaSource || "landing_cta";
    funnelTracker.sentPopupOpen = false;
    funnelTracker.sentStep2 = false;
    funnelTracker.sentLead = false;
    funnelTracker.sentStep3 = false;
    funnelTracker.sentSlotKey = "";
  }

  function fireFunnelStepEvents(stepNum) {
    if (!funnelTracker.attemptId) resetFunnelTracker(funnelTracker.ctaSource);
    var utms = getUtmAttribution();
    if (!funnelTracker.sentPopupOpen && stepNum <= 3) {
      funnelTracker.sentPopupOpen = true;
      trackMetaPixel("track", "PageView", null, "pv_open_" + funnelTracker.attemptId);
      trackMetaPixel("track", "ViewContent", Object.assign({
        content_name: "Brand Consultation Popup",
        content_category: "Consultation Funnel",
        cta_source: funnelTracker.ctaSource
      }, utms), "vc_" + funnelTracker.attemptId);
      trackMetaPixel("trackCustom", "ConsultPopupOpen", Object.assign({
        step: stepNum,
        cta_source: funnelTracker.ctaSource
      }, utms), "pop_" + funnelTracker.attemptId);
    }
    if (stepNum === 2 && !funnelTracker.sentStep2) {
      funnelTracker.sentStep2 = true;
      if (!funnelTracker.sentLead) {
        funnelTracker.sentLead = true;
        trackMetaPixel("track", "Lead", Object.assign({
          content_name: "Consultation Contact Form",
          content_category: "Brand Strategy Consultation",
          currency: "USD",
          value: 0,
          cta_source: funnelTracker.ctaSource
        }, utms), "lead_" + funnelTracker.attemptId);
      }
      trackMetaPixel("trackCustom", "ConsultStep2", Object.assign({
        step: 2,
        step_name: "Brand Assessment",
        cta_source: funnelTracker.ctaSource
      }, utms), "step2_" + funnelTracker.attemptId);
    }
    if (stepNum === 3 && !funnelTracker.sentStep3) {
      funnelTracker.sentStep3 = true;
      trackMetaPixel("track", "InitiateCheckout", Object.assign({
        content_name: "Consultation Calendar",
        content_category: "Consultation Funnel",
        cta_source: funnelTracker.ctaSource,
        visitor_timezone: state.visitorTz
      }, utms), "ic_" + funnelTracker.attemptId);
      trackMetaPixel("trackCustom", "ConsultStep3", Object.assign({
        step: 3,
        step_name: "Calendar Slot Selection",
        cta_source: funnelTracker.ctaSource,
        visitor_timezone: state.visitorTz
      }, utms), "step3_" + funnelTracker.attemptId);
    }
  }

  function setStep(n, urlOptions) {
    state.step = n;
    if (n === 3 || n === 4) setError("bookingErr", "");
    var meta = STEP_META[n] || STEP_META[1];
    if (stepLabel) stepLabel.textContent = meta.label;
    if (modalTitle) modalTitle.textContent = meta.title;
    if (progressBar) progressBar.setAttribute("aria-valuenow", String(n));

    progressSegs.forEach(function (seg) {
      var idx = Number(seg.getAttribute("data-prog"));
      seg.classList.toggle("is-active", idx === n);
      seg.classList.toggle("is-done", idx < n);
    });

    if (n <= 3) {
      if (form) form.hidden = false;
      if (confirmBox) confirmBox.hidden = true;
      stepEls.forEach(function (el) {
        el.hidden = Number(el.getAttribute("data-step")) !== n;
      });
    } else {
      if (form) form.hidden = true;
      if (confirmBox) confirmBox.hidden = false;
    }

    if (scrollBody) scrollBody.scrollTop = 0;

    if ((consultModal && !consultModal.hidden) || n === 4) {
      syncFunnelUrl(n, urlOptions);
      if (n <= 3) fireFunnelStepEvents(n);
    }
  }

  function openConsultModal(triggerOrSource, urlOptions) {
    if (!consultModal) return;
    var wasOpen = !consultModal.hidden;
    var source = inferCtaSource(triggerOrSource);
    if (!lastFocusedEl || ((workModal && workModal.hidden) && (mobileDrawer && mobileDrawer.hidden))) {
      lastFocusedEl = document.activeElement;
    }
    if (state.step === 4) {
      if (form) form.reset();
      state.selectedSlotKey = "";
      draftState.leadId = "";
      draftState.draftToken = "";
      draftState.createdLocally = false;
      draftState.highestStep = 1;
      draftState.lastSyncedHash = "";
      resetFunnelTracker(source);
      setStep(1, urlOptions);
    } else if (!wasOpen) {
      if (!funnelTracker.attemptId) resetFunnelTracker(source);
      else funnelTracker.ctaSource = source;
    }
    consultModal.hidden = false;
    syncModalBodyState();
    if (!wasOpen) {
      syncFunnelUrl(state.step, urlOptions);
      fireFunnelStepEvents(state.step);
    }
    var firstInput = document.getElementById("cName");
    if (firstInput && state.step === 1) firstInput.focus();
  }

  function closeConsultModal(skipHistory) {
    if (!consultModal) return;
    flushDraftSave();
    consultModal.hidden = true;
    syncModalBodyState();
    if (!skipHistory) syncFunnelUrl(0, { replace: false });
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") lastFocusedEl.focus();
  }

  Array.prototype.slice.call(document.querySelectorAll("[data-open-consult]")).forEach(function (btn) {
    btn.addEventListener("click", openConsultModal);
  });

  if (navConsultBtn) navConsultBtn.addEventListener("click", openConsultModal);
  if (closeConsultBtn) closeConsultBtn.addEventListener("click", function () { closeConsultModal(false); });
  if (doneCloseBtn) doneCloseBtn.addEventListener("click", function () { closeConsultModal(false); });
  if (consultModal) {
    consultModal.addEventListener("click", function (e) {
      if (e.target === consultModal) closeConsultModal(false);
    });
  }

  window.addEventListener("popstate", function () {
    var rawPath = (window.location && window.location.pathname) ? window.location.pathname : "/";
    var normPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, "") : rawPath;
    var stepForPath = FUNNEL_PATH_TO_STEP[normPath] || 0;
    if (!stepForPath) {
      if (consultModal && !consultModal.hidden) closeConsultModal(true);
      else document.title = BASE_PAGE_TITLE;
      return;
    }
    if (stepForPath === 4) {
      if (state.step === 4 && state.lastBooking) {
        if (consultModal) {
          consultModal.hidden = false;
          syncModalBodyState();
        }
        setStep(4, { replace: true });
      } else {
        syncFunnelUrl(0, { replace: true });
      }
      return;
    }
    if (consultModal && consultModal.hidden) {
      openConsultModal("browser_history", { replace: true });
    }
    var safeStep = 1;
    if (stepForPath === 2 && validateStep1()) safeStep = 2;
    else if (stepForPath === 3) {
      if (validateStep1() && validateStep2()) safeStep = 3;
      else if (validateStep1()) safeStep = 2;
    }
    setStep(safeStep, { replace: true });
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (consultModal && !consultModal.hidden) closeConsultModal();
      else if (workModal && !workModal.hidden) closeWorkModal();
      else if (mobileDrawer && !mobileDrawer.hidden) closeDrawer();
    } else if (workModal && !workModal.hidden) {
      if (e.key === "ArrowLeft") renderWorkModal(activeWorkIdx - 1);
      else if (e.key === "ArrowRight") renderWorkModal(activeWorkIdx + 1);
    }
  });

  function setError(id, msg) {
    var el = document.getElementById(id);
    if (el) el.textContent = msg;
  }

  function validateStep1() {
    var name = document.getElementById("cName").value.trim();
    var phone = document.getElementById("cPhone").value.trim();
    var email = document.getElementById("cEmail").value.trim();
    var valid = true;

    setError("cNameErr", "");
    setError("cPhoneErr", "");
    setError("cEmailErr", "");

    if (!name) { setError("cNameErr", "Please enter your full name."); valid = false; }
    if (phone.replace(/\D/g, "").length < 7) { setError("cPhoneErr", "Please enter a valid phone or WhatsApp number."); valid = false; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setError("cEmailErr", "Please enter a valid email address."); valid = false; }
    return valid;
  }

  function validateStep2() {
    var companyEl = document.getElementById("cCompany");
    var company = companyEl ? companyEl.value.trim() : "";
    setError("cCompanyErr", "");
    if (!company) {
      setError("cCompanyErr", "Please enter your company or brand name.");
      return false;
    }
    return true;
  }

  if (toStep2Btn) {
    toStep2Btn.addEventListener("click", function () {
      if (validateStep1()) {
        setStep(2);
        flushDraftSave();
        var compEl = document.getElementById("cCompany");
        if (compEl) compEl.focus();
      }
    });
  }
  if (backToStep1Btn) {
    backToStep1Btn.addEventListener("click", function () {
      setStep(1);
      flushDraftSave();
    });
  }
  if (toStep3Btn) {
    toStep3Btn.addEventListener("click", function () {
      if (validateStep2()) {
        renderCalendarUI();
        setStep(3);
        flushDraftSave();
      }
    });
  }
  if (backToStep2Btn) {
    backToStep2Btn.addEventListener("click", function () {
      setStep(2);
      flushDraftSave();
    });
  }

  if (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!validateStep1()) { setStep(1); return; }
      if (!validateStep2()) { setStep(2); return; }

      setError("bookingErr", "");
      var chosenSlot = findSlotByKey(state.selectedSlotKey);
      if (!chosenSlot || chosenSlot.isBooked) {
        setError("bookingErr", "Please choose an available consultation time.");
        return;
      }

      var name = document.getElementById("cName").value.trim();
      var phone = document.getElementById("cPhone").value.trim();
      var email = document.getElementById("cEmail").value.trim();
      var company = document.getElementById("cCompany").value.trim();
      var website = document.getElementById("cWebsite") ? document.getElementById("cWebsite").value.trim() : "";

      if (confirmBookingBtn) {
        confirmBookingBtn.setAttribute("aria-busy", "true");
        confirmBookingBtn.querySelector(".cta-label").textContent = "Reserving slot...";
      }

      var bookingRefId = "";
      var bookingDraftToken = "";
      submittingSlotKey = chosenSlot.slotKey;
      try {
        /* 1. Atomically reserve the canonical UTC-mapped slot in /bookedSlots */
        var slotRef = ref(db, "bookedSlots/" + chosenSlot.slotKey);
        var txRes = await runTransaction(slotRef, function (current) {
          if (current && current.booked === true) {
            return;
          }
          return {
            booked: true,
            dateISO: chosenSlot.adminDateISO,
            timeSlot: chosenSlot.adminTime,
            utcISO: chosenSlot.utcISO,
            bookedAt: serverTimestamp()
          };
        });

        if (!txRes.committed) {
          submittingSlotKey = "";
          setError("bookingErr", "That slot was just reserved by someone else. Please pick another time.");
          renderCalendarUI();
          return;
        }

        /* 2. Finalize the auto-saved draft (or create new) in /leads with both visitor & admin times */
        if (draftState.timerId) {
          clearTimeout(draftState.timerId);
          draftState.timerId = null;
        }
        await draftState.syncChain.catch(function () {});
        ensureDraftIdentity();

        var finalLeadPayload = {
          draftToken: draftState.draftToken,
          name: name.slice(0, 200),
          phone: phone.slice(0, 60),
          email: email.slice(0, 200),
          company: company.slice(0, 200),
          website: website.slice(0, 500),
          dateISO: chosenSlot.visitorDateISO,
          dateLabel: chosenSlot.visitorDateLabel,
          timeSlot: chosenSlot.visitorTime,
          timezone: chosenSlot.visitorTimezone,
          adminDateISO: chosenSlot.adminDateISO,
          adminDateLabel: chosenSlot.adminDateLabel,
          adminTime: chosenSlot.adminTime,
          adminTimezone: chosenSlot.adminTimezone,
          utcISO: chosenSlot.utcISO,
          slotKey: chosenSlot.slotKey,
          lastStep: 4,
          highestStep: 4,
          source: "consultation_modal",
          status: "booked",
          updatedAt: serverTimestamp()
        };

        bookingRefId = draftState.leadId;
        bookingDraftToken = draftState.draftToken;
        try {
          try {
            var writeObj = Object.assign({}, finalLeadPayload);
            if (!draftState.createdLocally) {
              writeObj.createdAt = serverTimestamp();
            }
            await update(ref(db, "leads/" + bookingRefId), writeObj);
          } catch (firstLeadErr) {
            var errCode = firstLeadErr && firstLeadErr.code ? String(firstLeadErr.code) : "";
            if (errCode.indexOf("PERMISSION_DENIED") !== -1 || errCode.indexOf("permission") !== -1) {
              var freshLeadRef = push(ref(db, "leads"));
              bookingRefId = freshLeadRef.key;
              bookingDraftToken = generateDraftToken();
              await set(freshLeadRef, Object.assign({}, finalLeadPayload, {
                draftToken: bookingDraftToken,
                createdAt: serverTimestamp()
              }));
            } else {
              throw firstLeadErr;
            }
          }
        } catch (leadErr) {
          await set(slotRef, null).catch(function () {});
          throw leadErr;
        }

        clearLocalDraft();
        draftState.leadId = "";
        draftState.draftToken = "";
        draftState.createdLocally = false;
        draftState.highestStep = 1;
        draftState.lastSyncedHash = "";
      } catch (err) {
        submittingSlotKey = "";
        var code = err && err.code ? String(err.code) : "";
        if (code.indexOf("PERMISSION_DENIED") !== -1 || code.indexOf("permission") !== -1) {
          setError("bookingErr", "Database permissions are not configured yet. Please publish the Firebase Rules provided.");
        } else {
          setError("bookingErr", "Could not complete booking right now. Please check your connection and try again.");
        }
        return;
      } finally {
        if (confirmBookingBtn) {
          confirmBookingBtn.removeAttribute("aria-busy");
          confirmBookingBtn.querySelector(".cta-label").textContent = "Confirm Booking";
        }
      }

      var firstName = name.split(/\s+/)[0] || name;
      var tyHeading = document.getElementById("tyHeading");
      if (tyHeading) tyHeading.textContent = "Thank you, " + firstName + " — your call is booked.";

      var slotLine = chosenSlot.visitorDateLabel + " at " + chosenSlot.visitorTime + " (" + chosenSlot.visitorTimezone + ")";
      var summaryLines = [
        "Booking Reference: " + (bookingRefId ? bookingRefId.slice(-8).toUpperCase() : "CONFIRMED"),
        "Meeting Slot: " + slotLine,
        "Contact: " + name + " · " + phone + " · " + email,
        "Q1 Company / Brand: " + company,
        "Q2 Website / Social: " + (website || "Not provided")
      ];

      var bodyText =
        "Hi Adnan,\n\nI've just booked a 30-min brand consultation:\n\n" +
        summaryLines.join("\n") +
        "\n\nLooking forward to speaking with you.\n";

      var subject = encodeURIComponent("Booked Brand Consultation — " + company + " (" + chosenSlot.visitorDateLabel + ", " + chosenSlot.visitorTime + ")");
      if (mailtoLink) mailtoLink.href = "mailto:adnan@agaadnan.com?subject=" + subject + "&body=" + encodeURIComponent(bodyText);
      if (confirmSummary) confirmSummary.textContent = summaryLines.join("\n");

      state.lastBooking = {
        name: name,
        utcMs: chosenSlot.utcMs,
        body: summaryLines.join("\\n")
      };

      setStep(4);
      submittingSlotKey = "";
      renderCalendarUI();
      triggerWhatsAppAutomation("booked", bookingRefId, bookingDraftToken);
      var bookingDedupeId = bookingRefId || ("bk_" + (funnelTracker.attemptId || "s") + "_" + Date.now());
      if (!funnelTracker.sentBookingIds[bookingDedupeId]) {
        funnelTracker.sentBookingIds[bookingDedupeId] = true;
        var utms = getUtmAttribution();
        var bookingRefShort = bookingRefId ? bookingRefId.slice(-8).toUpperCase() : "CONFIRMED";
        trackMetaPixel("track", "PageView", null, "pv_ty_" + bookingDedupeId);
        if (!funnelTracker.sentLead) {
          funnelTracker.sentLead = true;
          trackMetaPixel("track", "Lead", Object.assign({
            content_name: "Consultation Contact Form",
            content_category: "Brand Strategy Consultation",
            currency: "USD",
            value: 0,
            cta_source: funnelTracker.ctaSource,
            booking_ref: bookingRefShort,
            visitor_timezone: chosenSlot.visitorTimezone
          }, utms), "lead_" + bookingDedupeId);
        }
        trackMetaPixel("track", "Schedule", Object.assign({
          content_name: "30-Min Brand Consultation",
          content_category: "Brand Strategy Consultation",
          slot_date: chosenSlot.visitorDateISO,
          slot_time: chosenSlot.visitorTime,
          visitor_timezone: chosenSlot.visitorTimezone,
          cta_source: funnelTracker.ctaSource,
          booking_ref: bookingRefShort
        }, utms), "schedule_" + bookingDedupeId);
      }
      playBookingSuccessChime();
      launchCelebrationConfetti();
    });
  }

  function playBookingSuccessChime() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      var notes = [523.25, 659.25, 783.99, 1046.5]; /* C5 - E5 - G5 - C6 celebratory chime */
      var now = ctx.currentTime;
      notes.forEach(function (freq, idx) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = idx === notes.length - 1 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.085);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.085 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.085);
        osc.stop(now + idx * 0.085 + 0.45);
      });
    } catch {}
  }

  function launchCelebrationConfetti() {
    try {
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      var canvas = document.getElementById("tyConfettiCanvas");
      if (!canvas) return;
      var rect = canvas.getBoundingClientRect();
      var w = Math.max(300, Math.round(rect.width) || 400);
      var h = Math.max(260, Math.round(rect.height) || 420);
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext("2d");
      if (!ctx) return;

      var colors = ["#DCE7A4", "#647345", "#192B26", "#E5C158", "#F5F2EB"];
      var parts = [];
      for (var i = 0; i < 46; i++) {
        var angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
        var speed = 3 + Math.random() * 5.2;
        parts.push({
          x: w * 0.5 + (Math.random() - 0.5) * 32,
          y: 52,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 4 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.25,
          color: colors[i % colors.length],
          alpha: 1
        });
      }

      var frame = 0;
      function tick() {
        frame++;
        ctx.clearRect(0, 0, w, h);
        var alive = false;
        parts.forEach(function (p) {
          p.vy += 0.16;
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.vr;
          if (frame > 55) p.alpha -= 0.035;
          if (p.alpha > 0.02 && p.y < h + 20) {
            alive = true;
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.alpha);
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
            ctx.restore();
          }
        });
        if (alive && frame < 110) {
          requestAnimationFrame(tick);
        } else {
          ctx.clearRect(0, 0, w, h);
        }
      }
      requestAnimationFrame(tick);
    } catch {}
  }

  if (downloadIcsBtn) {
    downloadIcsBtn.addEventListener("click", function () {
      if (!state.lastBooking || !state.lastBooking.utcMs) return;
      var start = new Date(state.lastBooking.utcMs);
      var end = new Date(state.lastBooking.utcMs + 30 * 60000);

      function fmtIcsUtc(d) {
        return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + "T" +
          pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + "00Z";
      }

      var ics = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Adnan Aga//Brand Consultation//EN",
        "BEGIN:VEVENT",
        "DTSTART:" + fmtIcsUtc(start),
        "DTEND:" + fmtIcsUtc(end),
        "SUMMARY:Brand Strategy Consultation with Adnan Aga (" + (state.lastBooking.name || "") + ")",
        "DESCRIPTION:" + state.lastBooking.body,
        "ORGANIZER;CN=Adnan Aga:mailto:adnan@agaadnan.com",
        "END:VEVENT",
        "END:VCALENDAR"
      ].join("\r\n");

      var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "adnan-aga-consultation.ics";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  }

  /* ---------- Sticky CTA Scroll Visibility ---------- */
  var heroEl = document.getElementById("top");
  function syncScrollState() {
    if (!heroEl) return;
    var rect = heroEl.getBoundingClientRect();
    document.body.classList.toggle("is-past-hero", rect.bottom < 120);
  }
  window.addEventListener("scroll", syncScrollState, { passive: true });
  window.addEventListener("resize", syncScrollState, { passive: true });
  syncScrollState();

  /* Sync initial deep link cleanly: open popup for /book-consultation*, normalize stray /thank-you */
  if (normalizedInitialPath === "/thank-you") {
    syncFunnelUrl(0, { replace: true });
  } else if (FUNNEL_PATH_TO_STEP[normalizedInitialPath]) {
    openConsultModal("direct_url", { replace: true });
  }
})();

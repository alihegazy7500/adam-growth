/**
 * Public Family Edition Controller — Adam Growth
 * File: app/js/main.js
 * Created & Supervised by Dr. Ali Hegazy
 *
 * Features:
 *  - One-Time Medical Disclaimer Gate (`disclaimer_accepted_v1`)
 *  - Quick Check Mode (No Profile Required) with instant WHO/CDC & 7-line Egyptian plotting
 *    and 1-click "Save as Child Profile"
 *  - Calm Parent Mode (default) vs. Pediatrician Details Toggle (Z-score & ΔZ)
 *  - Unlimited Child Profiles, Partial Measurements & Sanity Check Gate
 *  - Interactive Zoom/Pan/Fullscreen Charts + PNG Share + A4 PDF Report + JSON Smart Merge
 *  - 100% Offline PWA Service Worker + Bilingual AR (RTL) / EN (LTR)
 */

import {
  getActiveChildren,
  getAllMeasurements,
  getMeasurements,
  getMeta,
  initDB,
  requestPersistentStorage,
  saveChild,
  saveMeasurement,
  setMeta,
  softDeleteChild,
  softDeleteMeasurement,
} from "./storage_service.js";
import {
  computeAges,
  computeMidParentalHeight,
  formatAge,
} from "./age_and_target_engine.js";
import {
  loadReferenceTables,
  TRANSITION_AGE_MONTHS,
  WHO_HCFA_MAX_MONTHS,
} from "./lms_calculator.js";
import { getLocalTodayIso, runSanityChecks } from "./sanity_check_gate.js";
import { analyzeChildSeries } from "./trajectory_alert_engine.js";
import {
  CHART_TYPES,
  CHART_VIEW_MODES,
  exportChartAsPNG,
  loadEgyptianOverlay,
  renderGrowthChart,
  resetZoom,
  setChartViewMode,
  setZoomWindow,
  zoomIn,
  zoomOut,
} from "./chart_renderer.js";
import {
  LAST_BACKUP_META_KEY,
  applyImport,
  exportBackupJSON,
  exportPDFReport,
  getPreReplaceSnapshot,
  previewImportDiff,
  restorePreReplaceSnapshot,
  shareOrDownloadFile,
} from "./backup_export_engine.js";
import { renderGuideView } from "./guide_content_ar.js";
import {
  LANG_META_KEY,
  applyStaticTranslations,
  getLanguage,
  pickLangField,
  setLanguage,
  t,
} from "./i18n.js";

const ACTIVE_CHILD_META_KEY = "active_child_id";
const REMINDER_DISMISS_META_KEY = "backup_reminder_dismissed_at";
const DISCLAIMER_META_KEY = "disclaimer_accepted_v1";
const CLINICAL_DETAILS_META_KEY = "clinical_details_mode";
const BACKUP_REMINDER_DAYS = 30;
const CHILD_REQUIRED_TABS = new Set(["overview", "charts"]);

const _state = {
  initialized: false,
  tablesReady: false,
  lang: "ar",
  showClinicalDetails: false,
  activeTab: "quick",
  children: [],
  activeChildId: null,
  activeChild: null,
  measurements: [],
  analysis: null,

  // Quick Check state
  qcAnalysis: null,
  qcInput: null,
  qcChartType: CHART_TYPES.WFA,
  qcViewMode: CHART_VIEW_MODES.WHO_CDC,
  qcChartController: null,
  savingFromQuickCheck: false,

  // Measurement form & sanity state
  pendingSanityCandidate: null,
  pendingSanityResult: null,
  hcManuallyRevealed: false,
  postureTouchedByUser: false,

  // Main Charts panel state
  activeChartType: CHART_TYPES.WFA,
  activeZoomRange: "auto",
  chartStandardView: CHART_VIEW_MODES.WHO_CDC,
  chartZoomScale: 1,
  isChartFullscreen: false,
  chartController: null,

  // Import preview state
  pendingImportText: null,
  pendingImportPreview: null,
  selectedImportMode: "smart_merge",
};

const _listeners = new Set();

export function getAppState() {
  return { ..._state };
}

export function subscribeAppState(fn) {
  if (typeof fn === "function") _listeners.add(fn);
  return () => _listeners.delete(fn);
}

function notifyStateChange() {
  const snapshot = getAppState();
  for (const fn of _listeners) {
    try { fn(snapshot); } catch (err) { console.error("[AG] subscriber err:", err); }
  }
}

// ---------------------------------------------------------------------------
// DOM & Formatting Helpers
// ---------------------------------------------------------------------------

function $(id) {
  return document.getElementById(id);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function roundTo(val, decimals = 2) {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

function formatDateTimeShort(isoStr) {
  if (!isoStr) return "—";
  try {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return isoStr;
    return dt.toLocaleString(_state.lang === "en" ? "en-US" : "ar-EG", {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return String(isoStr).slice(0, 16).replace("T", " ");
  }
}

function setBanner(message, isError = false) {
  const el = $("app-status-banner");
  if (!el) return;
  if (!message) {
    el.classList.add("hidden");
    el.textContent = "";
    el.classList.remove("is-error");
    return;
  }
  el.textContent = message;
  el.classList.toggle("is-error", Boolean(isError));
  el.classList.remove("hidden");
}

export function showToast(message, type = "info", durationMs = 3200) {
  const container = $("toast-container");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type === "success" ? "is-success" : type === "error" ? "is-error" : ""}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), durationMs);
}

function openModal(modalId) { $(modalId)?.classList.remove("hidden"); }
function closeModal(modalId) { $(modalId)?.classList.add("hidden"); }

function askConfirmation(title, message, confirmLabel = null) {
  return new Promise((resolve) => {
    const titleEl = $("confirm-modal-title");
    const msgEl = $("confirm-modal-message");
    const okBtn = $("btn-confirm-ok");
    const cancelBtn = $("btn-confirm-cancel");
    if (!titleEl || !msgEl || !okBtn || !cancelBtn) { resolve(false); return; }

    titleEl.textContent = title;
    msgEl.textContent = message;
    okBtn.textContent = confirmLabel || t("btn_confirm_ok");
    openModal("confirm-modal");

    const cleanup = (result) => {
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      closeModal("confirm-modal");
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
  });
}

// ---------------------------------------------------------------------------
// Language Switcher & Pediatrician Details Mode Toggle
// ---------------------------------------------------------------------------

function syncDoctorDetailsCheckboxes() {
  const c1 = $("toggle-doctor-details-qc");
  const c2 = $("toggle-doctor-details-ov");
  if (c1) c1.checked = _state.showClinicalDetails;
  if (c2) c2.checked = _state.showClinicalDetails;
}

async function setClinicalDetailsMode(enabled, persist = true) {
  _state.showClinicalDetails = Boolean(enabled);
  syncDoctorDetailsCheckboxes();
  if (persist) {
    try { await setMeta(CLINICAL_DETAILS_META_KEY, _state.showClinicalDetails); } catch {}
  }
  renderSummaryOverviewSlot();
  renderMeasurementsList();
  if (_state.qcAnalysis) {
    renderQuickCheckResults();
    await renderQuickCheckChart();
  }
  if (_state.activeTab === "charts" && _state.activeChild && _state.tablesReady) {
    await renderChartsPanel();
  }
}

export async function applyAppLanguage(nextLang, persist = true) {
  const normalized = setLanguage(nextLang);
  _state.lang = normalized;

  if (persist) {
    try { await setMeta(LANG_META_KEY, normalized); } catch {}
  }

  applyStaticTranslations(document);
  renderGuideView($("guide-panel-slot"), _state.lang);

  renderChildSwitcher();
  renderChildHeaderCard();
  renderSummaryOverviewSlot();
  renderAlertsPanel();
  renderMeasurementsList();
  syncChartControlButtons();

  if (_state.qcAnalysis) {
    renderQuickCheckResults();
    await renderQuickCheckChart();
  }
  if (_state.activeTab === "charts" && _state.activeChild && _state.tablesReady) {
    await renderChartsPanel();
  }
  if (_state.pendingImportPreview) {
    renderImportPreviewDetails(_state.pendingImportPreview);
  }
  await refreshBackupPanelStatus();
  await evaluateBackupReminder();
  notifyStateChange();
}

// ---------------------------------------------------------------------------
// Tab Navigation & Workspace Visibility
// ---------------------------------------------------------------------------

function syncWorkspaceVisibility() {
  const hasChild = Boolean(_state.activeChild);
  const needsChild = CHILD_REQUIRED_TABS.has(_state.activeTab);

  $("child-profile-card")?.classList.toggle("hidden", !hasChild || !needsChild);
  $("empty-state-section")?.classList.toggle("hidden", hasChild || !needsChild);

  $("overview-child-content")?.classList.toggle("hidden", !hasChild);
  $("charts-child-content")?.classList.toggle("hidden", !hasChild);
}

export function switchTab(tabName) {
  const validTabs = ["quick", "overview", "charts", "backup", "guide"];
  const target = validTabs.includes(tabName) ? tabName : "quick";
  _state.activeTab = target;

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-tab") === target);
  });

  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.classList.toggle("is-active", panel.getAttribute("data-panel") === target);
  });

  syncWorkspaceVisibility();

  if (target === "charts" && _state.activeChild && _state.tablesReady) {
    renderChartsPanel();
  } else if (target === "quick" && _state.qcAnalysis && _state.tablesReady) {
    renderQuickCheckChart();
  } else if (target === "backup") {
    refreshBackupPanelStatus();
  }

  notifyStateChange();
}

// ---------------------------------------------------------------------------
// Quick Check Mode (No Profile Required + Instant Chart + 1-Click Save)
// ---------------------------------------------------------------------------

function updateQuickCheckHcVisibility() {
  const dob = $("qc-dob")?.value;
  const dateVal = $("qc-date")?.value || getLocalTodayIso();
  const gaRaw = $("qc-ga")?.value;
  const hcGroup = $("qc-hc-group");
  if (!hcGroup || !dob) return;

  const age = computeAges(dob, dateVal, gaRaw === "" ? null : Number(gaRaw));
  if (!age.is_valid) return;
  const hasHc = ($("qc-hc")?.value || "").trim() !== "";
  hcGroup.classList.toggle("hidden", age.effective_months > WHO_HCFA_MAX_MONTHS && !hasHc);
}

function classifyMetricForParent(metricKey, metricObj) {
  if (!metricObj || metricObj.out_of_range || metricObj.percentile === null) {
    return { sev: "info", text: t("qc_status_out") };
  }
  const p = metricObj.percentile;
  if (metricKey === "bmifa" || metricKey === "wfl") {
    if (p >= 95) return { sev: "alert", text: t("qc_status_alert_high") };
    if (p >= 85) return { sev: "watch", text: t("qc_status_watch_high") };
    if (p < 3) return { sev: "alert", text: t("qc_status_alert_low") };
    if (p < 10) return { sev: "watch", text: t("qc_status_watch_low") };
    return { sev: "normal", text: t("qc_status_normal") };
  }
  if (metricKey === "hcfa") {
    if (p < 3) return { sev: "alert", text: t("qc_status_alert_low") };
    if (p > 97) return { sev: "alert", text: t("qc_status_alert_high") };
    return { sev: "normal", text: t("qc_status_normal") };
  }
  if (p < 3) return { sev: "alert", text: t("qc_status_alert_low") };
  if (p < 10) return { sev: "watch", text: t("qc_status_watch_low") };
  return { sev: "normal", text: t("qc_status_normal") };
}

function buildQuickCheckCardHtml(label, metricKey, metricObj, unit) {
  const status = classifyMetricForParent(metricKey, metricObj);
  const pctText =
    metricObj.percentile !== null && metricObj.percentile !== undefined
      ? `${roundTo(metricObj.percentile, 1)}th`
      : t("out_of_range");
  const zText =
    metricObj.z_score !== null && metricObj.z_score !== undefined
      ? `${metricObj.z_score > 0 ? "+" : ""}${roundTo(metricObj.z_score, 2)}`
      : "—";

  const statLine = _state.showClinicalDetails
    ? `${escapeHtml(t("percentile_word"))} <strong dir="ltr">${escapeHtml(pctText)}</strong> • <span dir="ltr">Z: ${escapeHtml(zText)}</span>`
    : `${escapeHtml(t("percentile_word"))} <strong dir="ltr">${escapeHtml(pctText)}</strong>`;

  return `
    <article class="qc-result-card sev-${escapeHtml(status.sev)}">
      <div class="qc-result-top">
        <span class="kpi-label">${escapeHtml(label)}</span>
        <span class="pill pill-${escapeHtml(status.sev)}">${escapeHtml(t(`sev_${status.sev}`))}</span>
      </div>
      <div class="qc-result-val" dir="ltr">${escapeHtml(metricObj.value)} <small>${escapeHtml(unit)}</small></div>
      <div class="kpi-stats" style="margin-top:3px;">${statLine}</div>
      <p class="qc-result-status">${escapeHtml(status.text)}</p>
    </article>
  `;
}

function renderQuickCheckResults() {
  const sec = $("qc-results-section");
  const grid = $("qc-cards-grid");
  const ageSum = $("qc-age-summary");
  if (!sec || !grid || !_state.qcAnalysis || !_state.qcAnalysis.latest_point) return;

  const pt = _state.qcAnalysis.latest_point;
  const chrono = formatAge(pt.age_months_chronological, pt.age?.chronological_days, _state.lang);
  const corr = formatAge(pt.age_months_effective, pt.age?.corrected_days, _state.lang);
  const ageDisplay = pt.corrected_age_applied ? t("age_corrected_inline", { chrono, corr }) : chrono;
  if (ageSum) {
    ageSum.textContent = t("qc_age_summary", { age: ageDisplay, std: pt.reference_standard || "WHO/CDC" });
  }

  const cards = [];
  if (pt.metrics?.wfa) cards.push(buildQuickCheckCardHtml(t("kpi_wfa"), "wfa", pt.metrics.wfa, "kg"));
  if (pt.metrics?.hfa) cards.push(buildQuickCheckCardHtml(t("kpi_hfa"), "hfa", pt.metrics.hfa, "cm"));
  else if (pt.metrics?.lfa) cards.push(buildQuickCheckCardHtml(t("kpi_lfa"), "lfa", pt.metrics.lfa, "cm"));
  if (pt.metrics?.bmifa) cards.push(buildQuickCheckCardHtml(t("kpi_bmi"), "bmifa", pt.metrics.bmifa, "kg/m²"));
  else if (pt.metrics?.wfl) cards.push(buildQuickCheckCardHtml(t("kpi_wfl"), "wfl", pt.metrics.wfl, "kg"));
  if (pt.metrics?.hcfa) cards.push(buildQuickCheckCardHtml(t("kpi_hc"), "hcfa", pt.metrics.hcfa, "cm"));

  grid.innerHTML = cards.join("");
  sec.classList.remove("hidden");

  // Highlight available chart tabs cleanly
  document.querySelectorAll("#qc-chart-type-selector [data-qc-chart]").forEach((btn) => {
    const cType = btn.getAttribute("data-qc-chart");
    btn.classList.toggle("is-active", cType === _state.qcChartType);
  });
  document.querySelectorAll("#qc-view-mode-selector [data-qc-view]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-qc-view") === _state.qcViewMode);
  });
}

async function renderQuickCheckChart() {
  const host = $("qc-chart-host");
  if (!host || !_state.qcAnalysis || !_state.tablesReady) return;
  try {
    if (_state.qcViewMode === CHART_VIEW_MODES.EGYPT) {
      await loadEgyptianOverlay();
    }
    _state.qcChartController = renderGrowthChart(host, {
      chartType: _state.qcChartType,
      analysis: _state.qcAnalysis,
      chartStandardView: _state.qcViewMode,
      zoomRange: "auto",
      lang: _state.lang,
      showClinicalDetails: _state.showClinicalDetails,
    });
  } catch (err) {
    host.innerHTML = `<div class="form-alert form-alert-error">${escapeHtml(t("chart_render_err", { msg: err?.message || "" }))}</div>`;
  }
}

async function handleQuickCheckSubmit(event) {
  event.preventDefault();
  const errBox = $("qc-error-box");
  if (errBox) { errBox.classList.add("hidden"); errBox.textContent = ""; }

  if (!_state.tablesReady) {
    showToast(t("banner_loading"), "info");
    return;
  }

  const today = getLocalTodayIso();
  const sex = $("qc-sex").value === "female" ? "female" : "male";
  const dob = $("qc-dob").value.trim();
  const date = $("qc-date").value.trim() || today;
  const gaRaw = $("qc-ga").value.trim();
  const wRaw = $("qc-weight").value.trim();
  const hRaw = $("qc-height").value.trim();
  const hcRaw = $("qc-hc").value.trim();

  if (!dob || dob > today) {
    if (errBox) { errBox.textContent = t("qc_err_dob"); errBox.classList.remove("hidden"); }
    return;
  }
  if (date < dob || date > today) {
    if (errBox) { errBox.textContent = t("qc_err_date"); errBox.classList.remove("hidden"); }
    return;
  }
  const weight_kg = wRaw === "" ? null : Number(wRaw);
  const length_height_cm = hRaw === "" ? null : Number(hRaw);
  const head_circumference_cm = hcRaw === "" ? null : Number(hcRaw);
  if (
    (!Number.isFinite(weight_kg) || weight_kg <= 0) &&
    (!Number.isFinite(length_height_cm) || length_height_cm <= 0) &&
    (!Number.isFinite(head_circumference_cm) || head_circumference_cm <= 0)
  ) {
    if (errBox) { errBox.textContent = t("qc_err_metric"); errBox.classList.remove("hidden"); }
    return;
  }

  const ga = gaRaw === "" ? null : Number(gaRaw);
  const agePreview = computeAges(dob, date, ga);
  const posture = agePreview.is_valid && agePreview.effective_months < TRANSITION_AGE_MONTHS ? "recumbent" : "standing";

  const tempChild = {
    id: "quick-check-temp",
    name: _state.lang === "en" ? "Quick Check" : "فحص سريع",
    sex,
    birth_date: dob,
    gestational_age_weeks: Number.isFinite(ga) && ga >= 22 && ga <= 45 ? ga : null,
    father_height_cm: null,
    mother_height_cm: null,
    notes: "",
  };
  const tempMeas = {
    id: "qc-m1",
    child_id: "quick-check-temp",
    date,
    weight_kg: Number.isFinite(weight_kg) && weight_kg > 0 ? weight_kg : null,
    length_height_cm: Number.isFinite(length_height_cm) && length_height_cm > 0 ? length_height_cm : null,
    height_posture: Number.isFinite(length_height_cm) && length_height_cm > 0 ? posture : null,
    head_circumference_cm: Number.isFinite(head_circumference_cm) && head_circumference_cm > 0 ? head_circumference_cm : null,
    context_note: "",
    deleted: false,
  };

  _state.qcInput = { child: tempChild, measurement: tempMeas };
  _state.qcAnalysis = analyzeChildSeries(tempChild, [tempMeas]);

  // Pick the most relevant first chart automatically
  if (tempMeas.weight_kg !== null) _state.qcChartType = CHART_TYPES.WFA;
  else if (tempMeas.length_height_cm !== null) _state.qcChartType = CHART_TYPES.HEIGHT;
  else _state.qcChartType = CHART_TYPES.HCFA;

  renderQuickCheckResults();
  await renderQuickCheckChart();
  $("qc-results-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function handleQuickCheckReset() {
  $("qc-form")?.reset();
  if ($("qc-date")) $("qc-date").value = getLocalTodayIso();
  $("qc-error-box")?.classList.add("hidden");
  $("qc-results-section")?.classList.add("hidden");
  _state.qcAnalysis = null;
  _state.qcInput = null;
}

function openSaveQuickCheckAsProfile() {
  if (!_state.qcInput) return;
  _state.savingFromQuickCheck = true;
  const { child } = _state.qcInput;

  openChildModal(null);
  if ($("child-modal-title")) $("child-modal-title").textContent = t("qc_save_modal_title");
  $("qc-save-hint")?.classList.remove("hidden");
  $("child-sex").value = child.sex;
  $("child-birth-date").value = child.birth_date;
  $("child-ga").value = child.gestational_age_weeks ?? "";
  $("child-name")?.focus();
}

async function handleShareQuickCheckPNG() {
  const host = $("qc-chart-host");
  if (!host || !_state.qcChartController) return;
  try {
    const png = await exportChartAsPNG(host, {
      scale: 2,
      lang: _state.lang,
      childName: _state.lang === "en" ? "Child" : "الطفل",
    });
    const res = await shareOrDownloadFile(png.blob, png.filename, "image/png", {
      title: "Adam Growth — Growth Chart",
      text: "Growth chart from Adam Growth (Created by Dr. Ali Hegazy)",
    });
    if (res.success) showToast(t("toast_png_ready"), "success");
  } catch (err) {
    showToast(err?.message || "PNG export failed", "error");
  }
}

// ---------------------------------------------------------------------------
// Child Switcher & Header Card
// ---------------------------------------------------------------------------

export function renderChildSwitcher() {
  const select = $("child-switcher");
  if (!select) return;
  select.innerHTML = "";
  if (_state.children.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = t("select_child_empty");
    select.appendChild(opt);
    select.disabled = true;
    return;
  }
  select.disabled = false;
  for (const child of _state.children) {
    const opt = document.createElement("option");
    opt.value = child.id;
    const sexTag = child.sex === "female" ? t("sex_female_short") : t("sex_male_short");
    opt.textContent = `${child.name} (${sexTag})`;
    if (child.id === _state.activeChildId) opt.selected = true;
    select.appendChild(opt);
  }
}

function renderChildHeaderCard() {
  const child = _state.activeChild;
  syncWorkspaceVisibility();
  if (!child) { updateAlertBadges(0); return; }

  const avatar = $("child-avatar");
  if (avatar) {
    avatar.textContent = child.name.trim().charAt(0) || "A";
    avatar.classList.toggle("is-female", child.sex === "female");
  }
  if ($("active-child-name")) $("active-child-name").textContent = child.name;

  const sexBadge = $("active-child-sex-badge");
  if (sexBadge) {
    sexBadge.textContent = child.sex === "female" ? t("sex_female") : t("sex_male");
    sexBadge.className = `pill ${child.sex === "female" ? "pill-female" : "pill-male"}`;
  }

  const todayIso = getLocalTodayIso();
  const currentAge = computeAges(child.birth_date, todayIso, child.gestational_age_weeks);
  $("active-child-preterm-badge")?.classList.toggle("hidden", !currentAge.corrected_age_applied);

  const metaEl = $("active-child-meta");
  if (metaEl) {
    const parts = [t("meta_dob", { dob: child.birth_date })];
    if (currentAge.is_valid) {
      const chronoStr = formatAge(currentAge.chronological_months, currentAge.chronological_days, _state.lang);
      if (currentAge.corrected_age_applied) {
        const corrStr = formatAge(currentAge.corrected_months, currentAge.corrected_days, _state.lang);
        parts.push(t("meta_age_corrected", { chrono: chronoStr, corr: corrStr }));
      } else {
        parts.push(t("meta_age_now", { age: chronoStr }));
      }
    }
    if (child.gestational_age_weeks) parts.push(t("meta_ga", { ga: child.gestational_age_weeks }));
    metaEl.textContent = parts.join("  •  ");
  }

  const mph = computeMidParentalHeight(child.sex, child.father_height_cm, child.mother_height_cm);
  const mphStrip = $("child-mph-strip");
  const mphVal = $("child-mph-value");
  if (mphStrip && mphVal) {
    if (mph) {
      mphVal.textContent = `${mph.target_cm} cm (${mph.min_cm} – ${mph.max_cm} cm)`;
      mphStrip.classList.remove("hidden");
    } else {
      mphStrip.classList.add("hidden");
    }
  }
}

function updateAlertBadges(count) {
  const navBadge = $("nav-alerts-badge");
  const botBadge = $("bottom-alerts-badge");
  const hasAlerts = Number(count) > 0;
  if (navBadge) { navBadge.textContent = String(count); navBadge.classList.toggle("hidden", !hasAlerts); }
  if (botBadge) { botBadge.textContent = String(count); botBadge.classList.toggle("hidden", !hasAlerts); }
}

// ---------------------------------------------------------------------------
// KPI Summary Cards, Velocity & Calm Observations (Tab 2)
// ---------------------------------------------------------------------------

function buildTrendHtml(trendObj) {
  if (!trendObj) return `<span class="kpi-trend muted-text">${escapeHtml(t("trend_first"))}</span>`;
  if (trendObj.standard_switched) {
    return `<span class="kpi-trend trend-stable">${escapeHtml(t("trend_switch_24m"))}</span>`;
  }
  const arrow = trendObj.direction === "up" ? "↗" : trendObj.direction === "down" ? "↘" : "→";
  const label = t(`trend_${trendObj.direction}`);
  if (!_state.showClinicalDetails) {
    return `<span class="kpi-trend trend-${trendObj.direction}">${arrow} ${escapeHtml(label)}</span>`;
  }
  const dzSign = trendObj.delta_z > 0 ? "+" : "";
  return `<span class="kpi-trend trend-${trendObj.direction}">${arrow} ${escapeHtml(label)} (<span dir="ltr">ΔZ ${dzSign}${trendObj.delta_z}</span>)</span>`;
}

function buildKpiCardHtml(label, metricObj, unit, trendObj, dateStr) {
  if (!metricObj || metricObj.value === null || metricObj.value === undefined) {
    return `
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(label)}</div>
        <div class="kpi-value muted-text">—</div>
        <div class="kpi-stats">${escapeHtml(t("kpi_not_recorded"))}</div>
      </div>
    `;
  }

  const pct =
    metricObj.percentile !== null && metricObj.percentile !== undefined
      ? `${roundTo(metricObj.percentile, 1)}th`
      : t("out_of_range");
  const z =
    metricObj.z_score !== null && metricObj.z_score !== undefined
      ? `${metricObj.z_score > 0 ? "+" : ""}${roundTo(metricObj.z_score, 2)}`
      : "—";

  const statHtml = _state.showClinicalDetails
    ? `<div class="kpi-stats" dir="ltr">P: ${escapeHtml(pct)} • Z: ${escapeHtml(z)}</div>`
    : `<div class="kpi-stats">${escapeHtml(t("percentile_word"))} <strong dir="ltr">${escapeHtml(pct)}</strong></div>`;

  return `
    <div class="kpi-card">
      <div class="kpi-top">
        <span class="kpi-label">${escapeHtml(label)}</span>
        <span class="field-hint" dir="ltr">${escapeHtml(dateStr || "")}</span>
      </div>
      <div class="kpi-value" dir="ltr">${escapeHtml(metricObj.value)} <small>${escapeHtml(unit)}</small></div>
      ${statHtml}
      ${buildTrendHtml(trendObj)}
    </div>
  `;
}

function renderSummaryOverviewSlot() {
  const slot = $("summary-alerts-slot");
  if (!slot) return;
  const analysis = _state.analysis;
  if (!analysis || !analysis.latest_point) { slot.innerHTML = ""; return; }

  const latestWPoint = analysis.latest_weight_point;
  const latestHPoint = analysis.latest_height_point;
  const latestPropPoint = analysis.latest_proportion_point;
  const latestHcPoint = analysis.latest_hc_point;

  const wMetric = latestWPoint?.metrics?.wfa || null;
  const hMetric = latestHPoint ? latestHPoint.metrics?.hfa || latestHPoint.metrics?.lfa : null;
  const hLabel = latestHPoint?.metrics?.hfa ? t("kpi_hfa") : t("kpi_lfa");
  const pMetric = latestPropPoint ? latestPropPoint.metrics?.bmifa || latestPropPoint.metrics?.wfl : null;
  const pLabel = latestPropPoint?.metrics?.bmifa ? t("kpi_bmi") : t("kpi_wfl");
  const pUnit = latestPropPoint?.metrics?.bmifa ? "kg/m²" : "kg";
  const hcMetric = latestHcPoint?.metrics?.hcfa || null;

  const vel = analysis.latest_point.velocity;
  const velPills = [];
  if (vel && vel.weight_status === "COMPUTED" && vel.weight_gain_g_per_day !== null) {
    velPills.push(`<span class="pill pill-neutral">${escapeHtml(t("velocity_weight_pill"))} <span dir="ltr">${vel.weight_gain_g_per_day} g/day</span></span>`);
  }
  if (vel && vel.height_status === "COMPUTED" && vel.height_gain_cm_per_year !== null) {
    velPills.push(`<span class="pill pill-neutral">${escapeHtml(t("velocity_height_pill"))} <span dir="ltr">${vel.height_gain_cm_per_year} cm/yr</span></span>`);
  }
  if (vel && vel.hc_status === "COMPUTED" && vel.hc_gain_cm_per_month !== null) {
    velPills.push(`<span class="pill pill-neutral">${escapeHtml(t("velocity_hc_pill"))} <span dir="ltr">${vel.hc_gain_cm_per_month} cm/mo</span></span>`);
  }

  const velFallback = pickLangField(vel, "note", _state.lang) || t("velocity_need_two");
  const velocityHtml = `
    <div class="velocity-strip">
      <strong>${escapeHtml(t("velocity_title"))}</strong>
      <div class="velocity-pills">
        ${velPills.length > 0 ? velPills.join("") : `<span class="muted-text">${escapeHtml(velFallback)}</span>`}
      </div>
    </div>
  `;

  slot.innerHTML = `
    <div class="kpi-grid">
      ${buildKpiCardHtml(t("kpi_wfa"), wMetric, "kg", latestWPoint?.trends?.wfa, latestWPoint?.date)}
      ${buildKpiCardHtml(hLabel, hMetric, "cm", latestHPoint?.trends?.height, latestHPoint?.date)}
      ${buildKpiCardHtml(pLabel, pMetric, pUnit, latestPropPoint?.trends?.proportion, latestPropPoint?.date)}
      ${buildKpiCardHtml(t("kpi_hc"), hcMetric, "cm", latestHcPoint?.trends?.hcfa, latestHcPoint?.date)}
    </div>
    ${velocityHtml}
  `;
}

function renderAlertsPanel() {
  const slot = $("alerts-panel-slot");
  if (!slot) return;
  const analysis = _state.analysis;
  if (!analysis || analysis.total_measurements === 0) { slot.innerHTML = ""; return; }

  const activeAlerts = analysis.active_alerts || [];
  let bodyHtml = "";

  if (activeAlerts.length === 0) {
    bodyHtml = `
      <div class="alert-card sev-normal">
        <div class="alert-card-head">
          <span class="pill pill-normal">${escapeHtml(t("alerts_none_badge"))}</span>
          <h4 class="alert-card-title">${escapeHtml(t("alerts_none_title"))}</h4>
        </div>
        <p class="alert-card-detail">${escapeHtml(t("alerts_none_desc", { date: analysis.latest_point?.date || "" }))}</p>
      </div>
    `;
  } else {
    bodyHtml = activeAlerts
      .map(
        (a) => `
          <article class="alert-card sev-${escapeHtml(a.severity || "info")}">
            <div class="alert-card-head">
              <span class="pill pill-${escapeHtml(a.severity || "info")}">${escapeHtml(t(`sev_${a.severity || "info"}_long`))}</span>
              ${_state.showClinicalDetails && a.metric ? `<span class="pill pill-neutral" dir="ltr">${escapeHtml(a.metric.toUpperCase())}</span>` : ""}
              <h4 class="alert-card-title">${escapeHtml(pickLangField(a, "title", _state.lang))}</h4>
            </div>
            <p class="alert-card-detail">${escapeHtml(pickLangField(a, "detail", _state.lang))}</p>
          </article>
        `
      )
      .join("");
  }

  slot.innerHTML = `
    <section class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">${escapeHtml(t("alerts_panel_title"))}</h3>
          <p class="section-sub">${escapeHtml(t("alerts_panel_sub"))}</p>
        </div>
        <button type="button" class="btn btn-outline btn-xs no-print" id="btn-obs-jump-chart">${escapeHtml(t("btn_view_chart"))}</button>
      </div>
      <div class="alerts-stack">${bodyHtml}</div>
      <div class="clinical-disclaimer">
        <strong>${escapeHtml(t("alerts_disclaimer_title"))}</strong> ${escapeHtml(t("alerts_disclaimer_body"))}
      </div>
    </section>
  `;

  $("btn-obs-jump-chart")?.addEventListener("click", () => switchTab("charts"));
}

// ---------------------------------------------------------------------------
// Measurements History List (Tab 2)
// ---------------------------------------------------------------------------

function buildMetricChipHtml(label, metricObj, unit) {
  if (!metricObj || metricObj.value === null || metricObj.value === undefined) {
    return `
      <div class="metric-chip">
        <div class="metric-chip-label">${escapeHtml(label)}</div>
        <div class="metric-chip-val muted-text">—</div>
      </div>
    `;
  }
  const pct =
    metricObj.percentile !== null && metricObj.percentile !== undefined
      ? `${roundTo(metricObj.percentile, 1)}th`
      : t("out_of_range");
  const z =
    metricObj.z_score !== null && metricObj.z_score !== undefined
      ? `${metricObj.z_score > 0 ? "+" : ""}${roundTo(metricObj.z_score, 2)}`
      : "—";

  const statLine = _state.showClinicalDetails
    ? `<div class="metric-chip-stat" dir="ltr">P: ${escapeHtml(pct)} | Z: ${escapeHtml(z)}</div>`
    : `<div class="metric-chip-stat">${escapeHtml(t("percentile_word"))} <span dir="ltr">${escapeHtml(pct)}</span></div>`;

  return `
    <div class="metric-chip">
      <div class="metric-chip-label">${escapeHtml(label)}</div>
      <div class="metric-chip-val" dir="ltr">${escapeHtml(metricObj.value)} ${escapeHtml(unit)}</div>
      ${statLine}
    </div>
  `;
}

function renderMeasurementsList() {
  const listEl = $("measurements-list");
  const emptyEl = $("measurements-empty");
  const countEl = $("measurements-count-sub");
  if (!listEl || !emptyEl || !countEl) return;

  const points = _state.analysis?.points || [];
  countEl.textContent = t("meas_count_label", { count: points.length });

  if (points.length === 0) {
    listEl.innerHTML = "";
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");
  const newestFirst = [...points].reverse();

  listEl.innerHTML = newestFirst
    .map((pt) => {
      const rec = pt.record;
      const sev = pt.highest_severity || "normal";
      const hMetric = pt.metrics?.hfa || pt.metrics?.lfa || null;
      const hLabel = pt.metrics?.hfa ? t("chip_hfa") : t("chip_lfa");
      const pMetric = pt.metrics?.bmifa || pt.metrics?.wfl || null;
      const pLabel = pt.metrics?.bmifa ? t("chip_bmi") : t("chip_wfl");
      const pUnit = pt.metrics?.bmifa ? "kg/m²" : "kg";

      const chronoText = formatAge(pt.age_months_chronological, pt.age?.chronological_days, _state.lang);
      const corrText = formatAge(pt.age_months_effective, pt.age?.corrected_days, _state.lang);
      const ageText = pt.corrected_age_applied
        ? t("age_corrected_inline", { chrono: chronoText, corr: corrText })
        : chronoText;

      const noteHtml = rec.context_note
        ? `<div class="meas-note-box"><strong>${escapeHtml(t("note_prefix"))}</strong> ${escapeHtml(rec.context_note)}</div>`
        : "";

      const overrideHtml = rec.sanity_override_confirmed
        ? `<div class="meas-override-tag">${escapeHtml(t("override_tag"))}</div>`
        : "";

      return `
        <article class="meas-item sev-${escapeHtml(sev)}" data-meas-id="${escapeHtml(rec.id)}">
          <div class="meas-item-head">
            <div class="meas-date-group">
              <span class="meas-date" dir="ltr">${escapeHtml(rec.date)}</span>
              <span class="meas-age">• ${escapeHtml(ageText)}</span>
              <span class="pill pill-${escapeHtml(sev)}">${escapeHtml(t(`sev_${sev}`))}</span>
              ${_state.showClinicalDetails ? `<span class="pill pill-neutral" dir="ltr">${escapeHtml(pt.reference_standard || "WHO/CDC")}</span>` : ""}
            </div>
            <div class="meas-item-actions no-print">
              <button type="button" class="btn btn-outline btn-xs" data-action="edit-meas" data-id="${escapeHtml(rec.id)}">
                ${escapeHtml(t("btn_edit"))}
              </button>
              <button type="button" class="btn btn-danger-outline btn-xs" data-action="delete-meas" data-id="${escapeHtml(rec.id)}">
                ${escapeHtml(t("btn_delete"))}
              </button>
            </div>
          </div>

          <div class="meas-metrics-grid">
            ${buildMetricChipHtml(t("chip_wfa"), pt.metrics?.wfa, "kg")}
            ${buildMetricChipHtml(hLabel, hMetric, "cm")}
            ${buildMetricChipHtml(pLabel, pMetric, pUnit)}
            ${buildMetricChipHtml(t("chip_hc"), pt.metrics?.hcfa, "cm")}
          </div>

          ${noteHtml}
          ${overrideHtml}
        </article>
      `;
    })
    .join("");
}

// ---------------------------------------------------------------------------
// Interactive Growth Charts Panel (Tab 3)
// ---------------------------------------------------------------------------

function updateZoomLevelBadge(scaleVal) {
  _state.chartZoomScale = Number.isFinite(scaleVal) ? scaleVal : 1;
  const badge = $("chart-zoom-badge");
  if (badge) badge.textContent = `${Math.round(_state.chartZoomScale * 100)}%`;
}

function syncChartControlButtons() {
  document.querySelectorAll("#chart-type-selector [data-chart-type]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-chart-type") === _state.activeChartType);
  });
  document.querySelectorAll("#chart-view-mode-selector [data-view-mode]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-view-mode") === _state.chartStandardView);
  });
  document.querySelectorAll("#chart-zoom-selector [data-zoom]").forEach((btn) => {
    const z = btn.getAttribute("data-zoom");
    btn.classList.toggle("is-active", z === _state.activeZoomRange);
    let disabled = false;
    if (_state.activeChartType === CHART_TYPES.WFL && z !== "auto" && z !== "all") disabled = true;
    if (_state.activeChartType === CHART_TYPES.BMIFA && z === "0-24m") disabled = true;
    if (_state.activeChartType === CHART_TYPES.HCFA && z === "2-18y") disabled = true;
    if (_state.chartStandardView === CHART_VIEW_MODES.EGYPT && _state.activeChartType === CHART_TYPES.HCFA && z === "2-5y") {
      disabled = true;
    }
    btn.disabled = disabled;
    btn.classList.toggle("hidden", disabled);
  });

  const fsBtn = $("btn-chart-fullscreen");
  if (fsBtn) fsBtn.textContent = _state.isChartFullscreen ? t("zoom_fs_exit") : t("zoom_fs_enter");
}

export function setChartFullscreen(enabled) {
  const card = $("charts-card-shell");
  const fsBar = $("chart-fullscreen-bar");
  const fsTitle = $("chart-fullscreen-title");
  if (!card) return;

  _state.isChartFullscreen = Boolean(enabled);
  card.classList.toggle("is-fullscreen", _state.isChartFullscreen);
  fsBar?.classList.toggle("hidden", !_state.isChartFullscreen);
  document.body.classList.toggle("cgt-no-scroll", _state.isChartFullscreen);

  if (fsTitle && _state.activeChild) {
    const modeLbl = _state.chartStandardView === CHART_VIEW_MODES.EGYPT ? t("view_mode_egypt") : t("view_mode_who");
    fsTitle.textContent = `${_state.activeChild.name} — ${modeLbl}`;
  }

  syncChartControlButtons();
  setTimeout(() => {
    if (_state.activeChild && _state.tablesReady) renderChartsPanel();
  }, 40);
}

export async function renderChartsPanel() {
  const host = $("chart-render-host");
  if (!host || !_state.analysis || !_state.tablesReady) return;
  syncChartControlButtons();

  try {
    if (_state.chartStandardView === CHART_VIEW_MODES.EGYPT) await loadEgyptianOverlay();
    _state.chartController = renderGrowthChart(host, {
      chartType: _state.activeChartType,
      analysis: _state.analysis,
      chartStandardView: _state.chartStandardView,
      zoomRange: _state.activeZoomRange,
      isFullscreen: _state.isChartFullscreen,
      lang: _state.lang,
      showClinicalDetails: _state.showClinicalDetails,
      onZoomChange: updateZoomLevelBadge,
    });
    updateZoomLevelBadge(_state.chartController.zoomScale);
  } catch (err) {
    console.error("[AG] Chart render error:", err);
    host.innerHTML = `<div class="form-alert form-alert-error">${escapeHtml(t("chart_render_err", { msg: err?.message || "" }))}</div>`;
  }
}

async function handleShareCurrentChartPNG() {
  if (!_state.activeChild || !_state.analysis) {
    showToast(t("toast_need_child"), "error");
    return;
  }

  let host = $("chart-render-host");
  let tempHost = null;
  try {
    if (_state.activeTab !== "charts" || !_state.chartController) {
      tempHost = document.createElement("div");
      tempHost.style.cssText = "position:fixed;left:-9999px;top:0;width:780px;opacity:0;pointer-events:none;";
      document.body.appendChild(tempHost);
      if (_state.chartStandardView === CHART_VIEW_MODES.EGYPT) await loadEgyptianOverlay();
      renderGrowthChart(tempHost, {
        chartType: _state.activeChartType,
        analysis: _state.analysis,
        chartStandardView: _state.chartStandardView,
        zoomRange: _state.activeZoomRange,
        lang: _state.lang,
        showClinicalDetails: _state.showClinicalDetails,
      });
      host = tempHost;
    }

    const png = await exportChartAsPNG(host, { scale: 2, lang: _state.lang });
    const res = await shareOrDownloadFile(png.blob, png.filename, "image/png", {
      title: `Adam Growth — ${_state.activeChild.name}`,
      text: `${_state.activeChild.name} growth chart — Adam Growth by Dr. Ali Hegazy`,
    });
    if (res.success) showToast(t("toast_png_ready"), "success");
  } catch (err) {
    showToast(err?.message || "PNG export failed", "error");
  } finally {
    if (tempHost) tempHost.remove();
  }
}

// ---------------------------------------------------------------------------
// Backup, PDF, Import Preview & Periodic Reminder (Tab 4)
// ---------------------------------------------------------------------------

async function evaluateBackupReminder() {
  const banner = $("backup-reminder-banner");
  const msgEl = $("backup-reminder-msg");
  if (!banner || !msgEl) return;

  const allMeas = await getAllMeasurements(false);
  if (_state.children.length === 0 || allMeas.length === 0) {
    banner.classList.add("hidden");
    return;
  }

  const dismissedAt = await getMeta(REMINDER_DISMISS_META_KEY, null);
  if (dismissedAt) {
    const daysSinceDismiss = (Date.now() - Date.parse(dismissedAt)) / 86400000;
    if (Number.isFinite(daysSinceDismiss) && daysSinceDismiss < 7) {
      banner.classList.add("hidden");
      return;
    }
  }

  const lastBackupAt = await getMeta(LAST_BACKUP_META_KEY, null);
  if (!lastBackupAt) {
    if (allMeas.length >= 2) {
      msgEl.textContent = t("reminder_first_msg");
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }
    return;
  }

  const daysSinceBackup = Math.floor((Date.now() - Date.parse(lastBackupAt)) / 86400000);
  if (Number.isFinite(daysSinceBackup) && daysSinceBackup >= BACKUP_REMINDER_DAYS) {
    msgEl.textContent = t("reminder_days_msg", { days: daysSinceBackup });
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

async function refreshBackupPanelStatus() {
  const statsBox = $("backup-stats-box");
  const pdfBtn = $("btn-export-pdf");
  const pngBtn = $("btn-backup-share-png");
  const pdfHint = $("pdf-child-hint");
  const recBox = $("recovery-snapshot-box");
  const recMeta = $("recovery-snapshot-meta");

  const allMeas = await getAllMeasurements(false);
  const lastBackup = await getMeta(LAST_BACKUP_META_KEY, null);

  if (statsBox) {
    statsBox.innerHTML = t("bk_stats_html", {
      children: _state.children.length,
      meas: allMeas.length,
      last: lastBackup ? escapeHtml(formatDateTimeShort(lastBackup)) : escapeHtml(t("bk_never")),
    });
  }

  const hasChild = Boolean(_state.activeChild);
  if (pdfBtn) pdfBtn.disabled = !hasChild || !_state.tablesReady;
  if (pngBtn) pngBtn.disabled = !hasChild || !_state.tablesReady;
  if (pdfHint) {
    pdfHint.textContent = hasChild
      ? t("bk_pdf_hint_ready", { name: _state.activeChild.name })
      : t("bk_pdf_hint_empty");
  }

  const snapshot = await getPreReplaceSnapshot();
  if (recBox && recMeta) {
    if (snapshot) {
      const snapChildren = (snapshot.children || []).filter((c) => !c.deleted).length;
      const snapMeas = (snapshot.measurements || []).filter((m) => !m.deleted).length;
      recMeta.textContent = t("recovery_meta", {
        date: formatDateTimeShort(snapshot.saved_at),
        children: snapChildren,
        meas: snapMeas,
      });
      recBox.classList.remove("hidden");
    } else {
      recBox.classList.add("hidden");
    }
  }
}

async function handleExportBackupJSON() {
  try {
    const exported = await exportBackupJSON();
    const res = await shareOrDownloadFile(exported.blob, exported.filename, "application/json", {
      title: "Adam Growth — Family Backup (JSON)",
      text: "Backup file from Adam Growth (Created by Dr. Ali Hegazy). Import via Smart Merge.",
    });
    await refreshBackupPanelStatus();
    await evaluateBackupReminder();
    if (res.success) showToast(t("toast_json_exported"), "success");
  } catch (err) {
    showToast(err?.message || "JSON export failed", "error");
  }
}

async function handleExportPDFReport() {
  if (!_state.activeChild || !_state.analysis) {
    showToast(t("toast_need_child"), "error");
    return;
  }
  const includeCharts = Boolean($("pdf-include-charts")?.checked);
  const includeEgypt = Boolean($("pdf-include-egypt")?.checked);
  const btn = $("btn-export-pdf");
  if (btn) btn.disabled = true;
  try {
    if (includeCharts && includeEgypt) await loadEgyptianOverlay();
    await exportPDFReport(_state.activeChild, _state.analysis, {
      includeCharts,
      showEgyptianOverlay: includeEgypt,
      printCssHref: "./css/print.css",
      lang: _state.lang,
    });
    showToast(t("toast_pdf_ready"), "success");
  } catch (err) {
    showToast(err?.message || "PDF export failed", "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

function clearImportPreviewUI() {
  _state.pendingImportText = null;
  _state.pendingImportPreview = null;
  _state.selectedImportMode = "smart_merge";
  if ($("import-json-file")) $("import-json-file").value = "";
  if ($("import-selected-filename")) $("import-selected-filename").textContent = t("import_no_file");
  $("import-preview-panel")?.classList.add("hidden");
  $("import-error-box")?.classList.add("hidden");
}

function updateImportModeSelectionUI() {
  const smartRadio = document.querySelector('input[name="import-mode"][value="smart_merge"]');
  const replaceRadio = document.querySelector('input[name="import-mode"][value="replace_all"]');
  if (smartRadio) smartRadio.checked = _state.selectedImportMode === "smart_merge";
  if (replaceRadio) replaceRadio.checked = _state.selectedImportMode === "replace_all";
  $("mode-card-smart")?.classList.toggle("is-selected", _state.selectedImportMode === "smart_merge");
  $("mode-card-replace")?.classList.toggle("is-selected", _state.selectedImportMode === "replace_all");
}

function renderImportPreviewDetails(preview) {
  if ($("import-source-info")) {
    $("import-source-info").textContent = t("import_source_info", {
      device: preview.source_meta.device_label,
      date: formatDateTimeShort(preview.source_meta.exported_at),
    });
  }
  const sm = preview.smart_merge;
  const rep = preview.replace_all;
  if ($("preview-smart-summary")) $("preview-smart-summary").textContent = pickLangField(sm, "summary", _state.lang);
  if ($("preview-smart-stats")) {
    $("preview-smart-stats").innerHTML = `
      <li>${t("import_stat_children", { added: sm.children_added, updated: sm.children_updated })}</li>
      <li>${t("import_stat_meas", { added: sm.measurements_added, updated: sm.measurements_updated })}</li>
      <li>${t("import_stat_total", { children: sm.total_active_children_after, meas: sm.total_active_measurements_after })}</li>
    `;
  }
  if ($("preview-replace-summary")) $("preview-replace-summary").textContent = pickLangField(rep, "summary", _state.lang);
}

async function handleImportFilePicked(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if ($("import-selected-filename")) $("import-selected-filename").textContent = file.name;
  $("import-error-box")?.classList.add("hidden");
  $("import-preview-panel")?.classList.add("hidden");

  try {
    const rawText = await file.text();
    const preview = await previewImportDiff(rawText);
    if (!preview.valid) {
      const errBox = $("import-error-box");
      if (errBox) {
        errBox.innerHTML = `<strong>${escapeHtml(t("import_invalid_title"))}</strong><ul>${preview.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>`;
        errBox.classList.remove("hidden");
      }
      _state.pendingImportText = null;
      _state.pendingImportPreview = null;
      return;
    }
    _state.pendingImportText = rawText;
    _state.pendingImportPreview = preview;
    _state.selectedImportMode = "smart_merge";
    updateImportModeSelectionUI();
    renderImportPreviewDetails(preview);
    $("import-preview-panel")?.classList.remove("hidden");
  } catch (err) {
    const errBox = $("import-error-box");
    if (errBox) { errBox.textContent = err?.message || "Failed to read file."; errBox.classList.remove("hidden"); }
  }
}

async function handleApplyImport() {
  if (!_state.pendingImportText) return;
  if (_state.selectedImportMode === "replace_all") {
    const ok = await askConfirmation(t("confirm_replace_title"), t("confirm_replace_msg"), t("confirm_replace_btn"));
    if (!ok) return;
  }
  try {
    const res = await applyImport(_state.pendingImportText, _state.selectedImportMode);
    clearImportPreviewUI();
    await refreshActiveChild(null);
    await refreshBackupPanelStatus();
    if (_state.activeChild) switchTab("overview");
    showToast(
      res.mode === "smart_merge"
        ? t("toast_merge_done", { children: res.children_added, meas: res.measurements_added })
        : t("toast_replace_done"),
      "success",
      4000
    );
  } catch (err) {
    showToast(err?.message || "Import failed", "error", 4500);
  }
}

async function handleRestoreSnapshot() {
  const ok = await askConfirmation(t("confirm_restore_title"), t("confirm_restore_msg"), t("confirm_restore_btn"));
  if (!ok) return;
  try {
    const res = await restorePreReplaceSnapshot();
    if (!res.restored) { showToast(t("toast_no_snapshot"), "error"); return; }
    await refreshActiveChild(null);
    await refreshBackupPanelStatus();
    showToast(t("toast_restored"), "success");
  } catch (err) {
    showToast(err?.message || "Restore failed", "error");
  }
}

// ---------------------------------------------------------------------------
// Master Refresh Orchestrator
// ---------------------------------------------------------------------------

export async function refreshActiveChild(preferredChildId = null) {
  _state.children = await getActiveChildren();

  let targetId = preferredChildId || _state.activeChildId;
  if (!targetId || !_state.children.some((c) => c.id === targetId)) {
    const savedId = await getMeta(ACTIVE_CHILD_META_KEY, null);
    if (savedId && _state.children.some((c) => c.id === savedId)) targetId = savedId;
    else targetId = _state.children.length > 0 ? _state.children[0].id : null;
  }

  _state.activeChildId = targetId;
  _state.activeChild = _state.children.find((c) => c.id === targetId) || null;

  if (_state.activeChild) {
    await setMeta(ACTIVE_CHILD_META_KEY, _state.activeChild.id);
    _state.measurements = await getMeasurements(_state.activeChild.id, false);
    _state.analysis = _state.tablesReady ? analyzeChildSeries(_state.activeChild, _state.measurements) : null;
  } else {
    _state.measurements = [];
    _state.analysis = null;
  }

  renderChildSwitcher();
  renderChildHeaderCard();
  renderSummaryOverviewSlot();
  renderAlertsPanel();
  renderMeasurementsList();

  if (_state.activeTab === "charts" && _state.activeChild && _state.tablesReady) {
    await renderChartsPanel();
  }
  await refreshBackupPanelStatus();
  await evaluateBackupReminder();

  const alertCount = (_state.analysis?.active_alerts || []).filter(
    (a) => a.severity === "alert" || a.severity === "watch"
  ).length;
  updateAlertBadges(alertCount);
  notifyStateChange();
}

// ---------------------------------------------------------------------------
// Child Profile Modal & Submit Handler
// ---------------------------------------------------------------------------

export function openChildModal(childToEdit = null) {
  const form = $("child-form");
  const titleEl = $("child-modal-title");
  const delBtn = $("btn-delete-child");
  const errEl = $("child-form-error");
  if (!form) return;

  form.reset();
  $("qc-save-hint")?.classList.add("hidden");
  errEl?.classList.add("hidden");
  if (errEl) errEl.textContent = "";

  const birthInput = $("child-birth-date");
  if (birthInput) birthInput.max = getLocalTodayIso();

  if (childToEdit) {
    _state.savingFromQuickCheck = false;
    if (titleEl) titleEl.textContent = t("modal_child_edit_title", { name: childToEdit.name });
    $("child-id").value = childToEdit.id || "";
    $("child-name").value = childToEdit.name || "";
    $("child-sex").value = childToEdit.sex || "male";
    $("child-birth-date").value = childToEdit.birth_date || "";
    $("child-ga").value = childToEdit.gestational_age_weeks ?? "";
    $("child-father-height").value = childToEdit.father_height_cm ?? "";
    $("child-mother-height").value = childToEdit.mother_height_cm ?? "";
    $("child-notes").value = childToEdit.notes || "";
    delBtn?.classList.remove("hidden");
  } else {
    if (titleEl) titleEl.textContent = t("modal_child_add_title");
    $("child-id").value = "";
    $("child-sex").value = "male";
    delBtn?.classList.add("hidden");
  }

  openModal("child-modal");
  $("child-name")?.focus();
}

export async function handleChildFormSubmit(event) {
  event.preventDefault();
  const errEl = $("child-form-error");
  if (errEl) { errEl.classList.add("hidden"); errEl.textContent = ""; }

  const id = $("child-id").value.trim() || undefined;
  const name = $("child-name").value.trim();
  const sex = $("child-sex").value;
  const birthDate = $("child-birth-date").value.trim();
  const gaRaw = $("child-ga").value.trim();
  const fatherRaw = $("child-father-height").value.trim();
  const motherRaw = $("child-mother-height").value.trim();
  const notes = $("child-notes").value.trim();

  const errors = [];
  if (!name) errors.push(t("err_name_req"));
  if (!birthDate) errors.push(t("err_dob_req"));
  else if (birthDate > getLocalTodayIso()) errors.push(t("err_dob_future"));
  if (gaRaw !== "") {
    const ga = Number(gaRaw);
    if (!Number.isFinite(ga) || ga < 22 || ga > 45) errors.push(t("err_ga_range"));
  }
  if (fatherRaw !== "") {
    const fh = Number(fatherRaw);
    if (!Number.isFinite(fh) || fh <= 80 || fh > 250) errors.push(t("err_father_range"));
  }
  if (motherRaw !== "") {
    const mh = Number(motherRaw);
    if (!Number.isFinite(mh) || mh <= 80 || mh > 250) errors.push(t("err_mother_range"));
  }

  if (errors.length > 0) {
    if (errEl) {
      errEl.innerHTML = `<ul>${errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>`;
      errEl.classList.remove("hidden");
    }
    return;
  }

  try {
    const saved = await saveChild({
      id, name, sex, birth_date: birthDate,
      gestational_age_weeks: gaRaw === "" ? null : Number(gaRaw),
      father_height_cm: fatherRaw === "" ? null : Number(fatherRaw),
      mother_height_cm: motherRaw === "" ? null : Number(motherRaw),
      notes,
    });

    // If saving directly from Quick Check, also persist the Quick Check measurement!
    const fromQc = _state.savingFromQuickCheck && _state.qcInput?.measurement;
    if (fromQc) {
      const m = _state.qcInput.measurement;
      await saveMeasurement({
        child_id: saved.id,
        date: m.date,
        weight_kg: m.weight_kg,
        length_height_cm: m.length_height_cm,
        height_posture: m.height_posture,
        head_circumference_cm: m.head_circumference_cm,
        context_note: "",
        sanity_override_confirmed: false,
      });
      _state.savingFromQuickCheck = false;
    }

    closeModal("child-modal");
    await refreshActiveChild(saved.id);
    switchTab("overview");
    showToast(
      fromQc
        ? t("toast_qc_saved", { name: saved.name })
        : id ? t("toast_child_updated") : t("toast_child_added", { name: saved.name }),
      "success"
    );
  } catch (err) {
    if (errEl) { errEl.textContent = err?.message || "Failed to save profile."; errEl.classList.remove("hidden"); }
  }
}

async function handleDeleteActiveChild() {
  const child = _state.activeChild;
  if (!child) return;
  const confirmed = await askConfirmation(
    t("confirm_del_child_title"),
    t("confirm_del_child_msg", { name: child.name }),
    t("confirm_del_child_btn")
  );
  if (!confirmed) return;
  await softDeleteChild(child.id);
  closeModal("child-modal");
  _state.activeChildId = null;
  await refreshActiveChild(null);
  showToast(t("toast_child_deleted", { name: child.name }), "info");
}

// ---------------------------------------------------------------------------
// Measurement Modal & Sanity Check Gate
// ---------------------------------------------------------------------------

function updateMeasurementAgeAndVisibility() {
  const child = _state.activeChild;
  if (!child) return;

  const dateVal = $("meas-date")?.value || getLocalTodayIso();
  const ageTextEl = $("meas-age-text");
  const stdPill = $("meas-standard-pill");
  const hcGroup = $("meas-hc-group");
  const hcToggleRow = $("meas-hc-toggle-row");
  const postureSelect = $("meas-posture");

  const age = computeAges(child.birth_date, dateVal, child.gestational_age_weeks);
  if (!age.is_valid) {
    if (ageTextEl) ageTextEl.textContent = t("meas_invalid_date_preview");
    if (stdPill) { stdPill.textContent = t("meas_bad_date_pill"); stdPill.className = "pill pill-alert"; }
    return;
  }

  const chronoText = formatAge(age.chronological_months, age.chronological_days, _state.lang);
  const corrText = formatAge(age.corrected_months, age.corrected_days, _state.lang);
  if (ageTextEl) {
    ageTextEl.textContent = age.corrected_age_applied
      ? t("age_corrected_inline", { chrono: chronoText, corr: corrText })
      : chronoText;
  }

  const effM = age.effective_months;
  if (stdPill) {
    if (effM < TRANSITION_AGE_MONTHS) { stdPill.textContent = "WHO 2006 (< 2y)"; stdPill.className = "pill pill-info"; }
    else if (effM <= 216) { stdPill.textContent = "CDC 2000 (2–18y)"; stdPill.className = "pill pill-normal"; }
    else { stdPill.textContent = t("meas_over_18_pill"); stdPill.className = "pill pill-watch"; }
  }

  if (postureSelect && !_state.postureTouchedByUser) {
    postureSelect.value = effM < TRANSITION_AGE_MONTHS ? "recumbent" : "standing";
  }

  const hasExistingHc = ($("meas-hc")?.value || "").trim() !== "";
  const shouldAutoShowHc = effM <= WHO_HCFA_MAX_MONTHS || _state.hcManuallyRevealed || hasExistingHc;
  if (hcGroup && hcToggleRow) {
    hcGroup.classList.toggle("hidden", !shouldAutoShowHc);
    hcToggleRow.classList.toggle("hidden", shouldAutoShowHc);
  }
}

export function openMeasurementModal(recordToEdit = null) {
  if (!_state.activeChild) { showToast(t("toast_need_child"), "error"); return; }

  const form = $("measurement-form");
  const titleEl = $("meas-modal-title");
  const errEl = $("meas-blocking-errors");
  if (!form) return;

  form.reset();
  if (errEl) { errEl.classList.add("hidden"); errEl.innerHTML = ""; }

  _state.hcManuallyRevealed = false;
  _state.postureTouchedByUser = Boolean(recordToEdit && recordToEdit.height_posture);

  const dateInput = $("meas-date");
  if (dateInput) { dateInput.min = _state.activeChild.birth_date; dateInput.max = getLocalTodayIso(); }

  if (recordToEdit) {
    if (titleEl) titleEl.textContent = t("modal_meas_edit_title", { date: recordToEdit.date });
    $("meas-id").value = recordToEdit.id || "";
    $("meas-date").value = recordToEdit.date || getLocalTodayIso();
    $("meas-weight").value = recordToEdit.weight_kg ?? "";
    $("meas-height").value = recordToEdit.length_height_cm ?? "";
    $("meas-posture").value = recordToEdit.height_posture || "standing";
    $("meas-hc").value = recordToEdit.head_circumference_cm ?? "";
    $("meas-note").value = recordToEdit.context_note || "";
  } else {
    if (titleEl) titleEl.textContent = t("modal_meas_add_title", { name: _state.activeChild.name });
    $("meas-id").value = "";
    $("meas-date").value = getLocalTodayIso();
  }

  updateMeasurementAgeAndVisibility();
  openModal("measurement-modal");
  $("meas-weight")?.focus();
}

function readMeasurementFormCandidate() {
  const id = $("meas-id").value.trim() || undefined;
  const date = $("meas-date").value.trim();
  const wRaw = $("meas-weight").value.trim();
  const hRaw = $("meas-height").value.trim();
  const hcRaw = $("meas-hc").value.trim();
  const posture = $("meas-posture").value;
  const note = $("meas-note").value.trim();

  return {
    id, child_id: _state.activeChild.id, date,
    weight_kg: wRaw === "" ? null : Number(wRaw),
    length_height_cm: hRaw === "" ? null : Number(hRaw),
    height_posture: hRaw === "" ? null : posture,
    head_circumference_cm: hcRaw === "" ? null : Number(hcRaw),
    context_note: note, sanity_override_confirmed: false,
  };
}

function showSanityConfirmationModal(candidate, sanityResult) {
  _state.pendingSanityCandidate = candidate;
  _state.pendingSanityResult = sanityResult;

  const listEl = $("sanity-warnings-list");
  if (listEl) {
    listEl.innerHTML = sanityResult.warnings
      .map((w) => `<li><strong>${escapeHtml(pickLangField(w, "title", _state.lang))}</strong><span>${escapeHtml(pickLangField(w, "message", _state.lang))}</span></li>`)
      .join("");
  }

  const editExistingBtn = $("btn-sanity-edit-existing");
  if (editExistingBtn) {
    const hasSameDate = Array.isArray(sanityResult.same_date_records) && sanityResult.same_date_records.length > 0;
    editExistingBtn.classList.toggle("hidden", !hasSameDate);
  }
  openModal("sanity-modal");
}

async function commitMeasurementRecord(candidate, overrideConfirmed = false) {
  const toSave = { ...candidate, sanity_override_confirmed: Boolean(overrideConfirmed) };
  await saveMeasurement(toSave);
  _state.pendingSanityCandidate = null;
  _state.pendingSanityResult = null;
  closeModal("sanity-modal");
  closeModal("measurement-modal");
  await refreshActiveChild(_state.activeChild.id);
  showToast(toSave.id ? t("toast_meas_updated") : t("toast_meas_saved"), "success");
}

export async function handleMeasurementFormSubmit(event) {
  event.preventDefault();
  if (!_state.activeChild) return;
  const errEl = $("meas-blocking-errors");
  if (errEl) { errEl.classList.add("hidden"); errEl.innerHTML = ""; }

  const candidate = readMeasurementFormCandidate();
  const sanity = runSanityChecks(candidate, _state.measurements, _state.activeChild);

  if (!sanity.can_save) {
    if (errEl) {
      errEl.innerHTML = `<strong>${escapeHtml(t("meas_blocking_header"))}</strong><ul>${sanity.blocking.map((b) => `<li>${escapeHtml(pickLangField(b, "message", _state.lang))}</li>`).join("")}</ul>`;
      errEl.classList.remove("hidden");
    }
    return;
  }
  if (sanity.requires_confirmation) { showSanityConfirmationModal(candidate, sanity); return; }

  try {
    await commitMeasurementRecord(candidate, false);
  } catch (err) {
    if (errEl) { errEl.textContent = err?.message || "Failed to save."; errEl.classList.remove("hidden"); }
  }
}

async function handleDeleteMeasurement(measId) {
  const rec = _state.measurements.find((m) => m.id === measId);
  if (!rec) return;
  const confirmed = await askConfirmation(
    t("confirm_del_meas_title"),
    t("confirm_del_meas_msg", { date: rec.date }),
    t("confirm_del_meas_btn")
  );
  if (!confirmed) return;
  await softDeleteMeasurement(measId);
  await refreshActiveChild(_state.activeChild.id);
  showToast(t("toast_meas_deleted"), "info");
}

// ---------------------------------------------------------------------------
// Event Wiring
// ---------------------------------------------------------------------------

function bindEventListeners() {
  // Language toggles (Header + Disclaimer modal)
  const toggleLang = async () => applyAppLanguage(getLanguage() === "ar" ? "en" : "ar", true);
  $("btn-lang-toggle")?.addEventListener("click", toggleLang);
  $("btn-disc-lang")?.addEventListener("click", toggleLang);

  // One-time disclaimer acceptance
  $("btn-disc-accept")?.addEventListener("click", async () => {
    try { await setMeta(DISCLAIMER_META_KEY, new Date().toISOString()); } catch {}
    closeModal("disclaimer-modal");
  });

  // Pediatrician Details toggles (kept synced)
  $("toggle-doctor-details-qc")?.addEventListener("change", (evt) => setClinicalDetailsMode(evt.target.checked, true));
  $("toggle-doctor-details-ov")?.addEventListener("change", (evt) => setClinicalDetailsMode(evt.target.checked, true));

  // Navigation tabs
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });

  // Quick Check events
  const today = getLocalTodayIso();
  if ($("qc-dob")) $("qc-dob").max = today;
  if ($("qc-date")) { $("qc-date").max = today; $("qc-date").value = today; }

  $("qc-dob")?.addEventListener("change", updateQuickCheckHcVisibility);
  $("qc-date")?.addEventListener("change", updateQuickCheckHcVisibility);
  $("qc-ga")?.addEventListener("change", updateQuickCheckHcVisibility);
  $("qc-form")?.addEventListener("submit", handleQuickCheckSubmit);
  $("btn-qc-reset")?.addEventListener("click", handleQuickCheckReset);
  $("btn-qc-save-profile")?.addEventListener("click", openSaveQuickCheckAsProfile);
  $("btn-qc-share-png")?.addEventListener("click", handleShareQuickCheckPNG);

  $("qc-chart-type-selector")?.addEventListener("click", async (evt) => {
    const btn = evt.target.closest("button[data-qc-chart]");
    if (!btn) return;
    _state.qcChartType = btn.getAttribute("data-qc-chart");
    renderQuickCheckResults();
    await renderQuickCheckChart();
  });

  $("qc-view-mode-selector")?.addEventListener("click", async (evt) => {
    const btn = evt.target.closest("button[data-qc-view]");
    if (!btn) return;
    _state.qcViewMode = btn.getAttribute("data-qc-view");
    renderQuickCheckResults();
    await renderQuickCheckChart();
  });

  // Child Switcher & Child CRUD
  $("child-switcher")?.addEventListener("change", async (evt) => {
    const selectedId = evt.target.value;
    if (selectedId) {
      await refreshActiveChild(selectedId);
      if (_state.activeTab === "quick") switchTab("overview");
    }
  });

  $("btn-add-child-top")?.addEventListener("click", () => { _state.savingFromQuickCheck = false; openChildModal(null); });
  $("btn-empty-add-child")?.addEventListener("click", () => { _state.savingFromQuickCheck = false; openChildModal(null); });
  $("btn-empty-quick")?.addEventListener("click", () => switchTab("quick"));
  $("btn-empty-import")?.addEventListener("click", () => switchTab("backup"));
  $("btn-edit-child")?.addEventListener("click", () => { if (_state.activeChild) openChildModal(_state.activeChild); });
  $("child-form")?.addEventListener("submit", handleChildFormSubmit);
  $("btn-delete-child")?.addEventListener("click", handleDeleteActiveChild);

  // Measurement CRUD
  $("btn-add-measurement")?.addEventListener("click", () => openMeasurementModal(null));
  $("btn-add-measurement-inline")?.addEventListener("click", () => openMeasurementModal(null));
  $("btn-first-measurement")?.addEventListener("click", () => openMeasurementModal(null));
  $("measurement-form")?.addEventListener("submit", handleMeasurementFormSubmit);
  $("meas-date")?.addEventListener("change", updateMeasurementAgeAndVisibility);
  $("meas-posture")?.addEventListener("change", () => { _state.postureTouchedByUser = true; });
  $("btn-toggle-hc-field")?.addEventListener("click", () => {
    _state.hcManuallyRevealed = true;
    updateMeasurementAgeAndVisibility();
    $("meas-hc")?.focus();
  });

  $("measurements-list")?.addEventListener("click", (evt) => {
    const btn = evt.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    const id = btn.getAttribute("data-id");
    if (!id) return;
    if (action === "edit-meas") {
      const rec = _state.measurements.find((m) => m.id === id);
      if (rec) openMeasurementModal(rec);
    } else if (action === "delete-meas") {
      handleDeleteMeasurement(id);
    }
  });

  // Sanity Check modal
  $("btn-sanity-cancel")?.addEventListener("click", () => {
    _state.pendingSanityCandidate = null;
    _state.pendingSanityResult = null;
    closeModal("sanity-modal");
  });
  $("btn-sanity-confirm")?.addEventListener("click", async () => {
    if (!_state.pendingSanityCandidate) return;
    try { await commitMeasurementRecord(_state.pendingSanityCandidate, true); }
    catch (err) { showToast(err?.message || "Save failed.", "error"); }
  });
  $("btn-sanity-edit-existing")?.addEventListener("click", () => {
    const existing = _state.pendingSanityResult?.same_date_records?.[0] || null;
    _state.pendingSanityCandidate = null;
    _state.pendingSanityResult = null;
    closeModal("sanity-modal");
    if (existing) openMeasurementModal(existing);
  });

  // Main Charts Controls
  $("chart-type-selector")?.addEventListener("click", async (evt) => {
    const btn = evt.target.closest("button[data-chart-type]");
    if (!btn) return;
    _state.activeChartType = btn.getAttribute("data-chart-type");
    _state.activeZoomRange = "auto";
    await renderChartsPanel();
  });

  $("chart-view-mode-selector")?.addEventListener("click", async (evt) => {
    const btn = evt.target.closest("button[data-view-mode]");
    if (!btn) return;
    const nextMode = btn.getAttribute("data-view-mode");
    if (nextMode === _state.chartStandardView) return;
    _state.chartStandardView = nextMode;
    _state.activeZoomRange = "auto";
    syncChartControlButtons();
    const host = $("chart-render-host");
    try {
      if (host && _state.chartController) {
        _state.chartController = await setChartViewMode(nextMode, host);
        updateZoomLevelBadge(_state.chartController?.zoomScale || 1);
      } else {
        await renderChartsPanel();
      }
      if (_state.isChartFullscreen && $("chart-fullscreen-title") && _state.activeChild) {
        $("chart-fullscreen-title").textContent = `${_state.activeChild.name} — ${
          nextMode === CHART_VIEW_MODES.EGYPT ? t("view_mode_egypt") : t("view_mode_who")
        }`;
      }
    } catch (err) {
      _state.chartStandardView = CHART_VIEW_MODES.WHO_CDC;
      syncChartControlButtons();
      showToast(err?.message || "Could not load Egyptian chart.", "error");
    }
  });

  $("chart-zoom-selector")?.addEventListener("click", (evt) => {
    const btn = evt.target.closest("button[data-zoom]");
    if (!btn || btn.disabled) return;
    _state.activeZoomRange = btn.getAttribute("data-zoom");
    syncChartControlButtons();
    const host = $("chart-render-host");
    if (host) {
      _state.chartController = setZoomWindow(_state.activeZoomRange, host);
      updateZoomLevelBadge(_state.chartController?.zoomScale || 1);
    }
  });

  $("btn-chart-zoom-in")?.addEventListener("click", () => {
    const host = $("chart-render-host");
    if (!host) return;
    _state.chartController = zoomIn(1.35, host);
    updateZoomLevelBadge(_state.chartController?.zoomScale || 1);
  });
  $("btn-chart-zoom-out")?.addEventListener("click", () => {
    const host = $("chart-render-host");
    if (!host) return;
    _state.chartController = zoomOut(1.35, host);
    updateZoomLevelBadge(_state.chartController?.zoomScale || 1);
  });
  $("btn-chart-zoom-reset")?.addEventListener("click", () => {
    const host = $("chart-render-host");
    if (!host) return;
    _state.chartController = resetZoom(host);
    updateZoomLevelBadge(1);
  });
  $("btn-chart-fullscreen")?.addEventListener("click", () => setChartFullscreen(!_state.isChartFullscreen));
  $("btn-exit-fullscreen")?.addEventListener("click", () => setChartFullscreen(false));
  $("btn-export-chart-png")?.addEventListener("click", handleShareCurrentChartPNG);

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (_state.activeTab === "charts" && _state.activeChild && _state.tablesReady) renderChartsPanel();
      else if (_state.activeTab === "quick" && _state.qcAnalysis && _state.tablesReady) renderQuickCheckChart();
    }, 180);
  });

  // Backup, PDF & Import Controls
  $("btn-export-pdf")?.addEventListener("click", handleExportPDFReport);
  $("btn-backup-share-png")?.addEventListener("click", handleShareCurrentChartPNG);
  $("btn-export-json")?.addEventListener("click", handleExportBackupJSON);
  $("btn-pick-import-json")?.addEventListener("click", () => $("import-json-file")?.click());
  $("import-json-file")?.addEventListener("change", handleImportFilePicked);

  document.querySelectorAll('input[name="import-mode"]').forEach((radio) => {
    radio.addEventListener("change", (evt) => {
      _state.selectedImportMode = evt.target.value === "replace_all" ? "replace_all" : "smart_merge";
      updateImportModeSelectionUI();
    });
  });

  $("btn-apply-import")?.addEventListener("click", handleApplyImport);
  $("btn-cancel-import")?.addEventListener("click", clearImportPreviewUI);
  $("btn-restore-snapshot")?.addEventListener("click", handleRestoreSnapshot);

  $("btn-reminder-backup-now")?.addEventListener("click", async () => {
    switchTab("backup");
    await handleExportBackupJSON();
  });
  $("btn-reminder-dismiss")?.addEventListener("click", async () => {
    await setMeta(REMINDER_DISMISS_META_KEY, new Date().toISOString());
    $("backup-reminder-banner")?.classList.add("hidden");
  });

  // Modal close handlers (disclaimer modal requires explicit accept button)
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mId = btn.getAttribute("data-close-modal");
      if (mId === "child-modal") _state.savingFromQuickCheck = false;
      closeModal(mId);
    });
  });

  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (evt) => {
      if (evt.target === backdrop && backdrop.id !== "disclaimer-modal") {
        if (backdrop.id === "child-modal") _state.savingFromQuickCheck = false;
        backdrop.classList.add("hidden");
      }
    });
  });

  document.addEventListener("keydown", (evt) => {
    if (evt.key === "Escape") {
      if (_state.isChartFullscreen) setChartFullscreen(false);
      ["confirm-modal", "sanity-modal", "measurement-modal", "child-modal"].forEach(closeModal);
    }
  });
}

// ---------------------------------------------------------------------------
// PWA Service Worker, Install Prompt & Offline Indicator
// ---------------------------------------------------------------------------

let _deferredInstallPrompt = null;
let _waitingServiceWorker = null;

function syncOfflineStatusIndicator() {
  const pill = $("offline-status-pill");
  if (!pill || typeof navigator === "undefined") return;
  pill.classList.toggle("hidden", navigator.onLine !== false);
}

function setupOfflineStatusMonitor() {
  if (typeof window === "undefined") return;
  syncOfflineStatusIndicator();
  window.addEventListener("online", syncOfflineStatusIndicator);
  window.addEventListener("offline", syncOfflineStatusIndicator);
}

function setupPwaInstallFlow() {
  if (typeof window === "undefined") return;
  const installBtn = $("btn-install-pwa");
  if (!installBtn) return;

  window.addEventListener("beforeinstallprompt", (evt) => {
    evt.preventDefault();
    _deferredInstallPrompt = evt;
    installBtn.classList.remove("hidden");
  });

  installBtn.addEventListener("click", async () => {
    if (!_deferredInstallPrompt) return;
    try {
      _deferredInstallPrompt.prompt();
      const choice = await _deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === "accepted") installBtn.classList.add("hidden");
    } catch {} finally { _deferredInstallPrompt = null; }
  });

  window.addEventListener("appinstalled", () => {
    _deferredInstallPrompt = null;
    installBtn.classList.add("hidden");
    showToast(t("toast_pwa_installed"), "success", 4000);
  });
}

export async function registerServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const host = typeof location !== "undefined" ? location.hostname : "";
  const isLocal = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  const isSecure = typeof location !== "undefined" && location.protocol === "https:";
  if (!isSecure && !isLocal) return null;

  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  $("btn-sw-reload")?.addEventListener("click", () => {
    if (_waitingServiceWorker) _waitingServiceWorker.postMessage({ type: "SKIP_WAITING" });
    else window.location.reload();
  });

  try {
    const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    if (reg.waiting && navigator.serviceWorker.controller) {
      _waitingServiceWorker = reg.waiting;
      $("sw-update-banner")?.classList.remove("hidden");
    }
    reg.addEventListener("updatefound", () => {
      const inst = reg.installing;
      if (!inst) return;
      inst.addEventListener("statechange", () => {
        if (inst.state === "installed" && navigator.serviceWorker.controller) {
          _waitingServiceWorker = inst;
          $("sw-update-banner")?.classList.remove("hidden");
        }
      });
    });
    return reg;
  } catch (err) {
    console.warn("[AG] SW registration skipped:", err);
    return null;
  }
}

export async function bootstrapApp() {
  if (_state.initialized) return getAppState();
  _state.initialized = true;

  bindEventListeners();
  setupOfflineStatusMonitor();
  setupPwaInstallFlow();

  try {
    await initDB();
    await requestPersistentStorage();

    const savedLang = await getMeta(LANG_META_KEY, "ar");
    _state.lang = setLanguage(savedLang === "en" ? "en" : "ar");

    const savedDoctorMode = await getMeta(CLINICAL_DETAILS_META_KEY, false);
    _state.showClinicalDetails = Boolean(savedDoctorMode);
    syncDoctorDetailsCheckboxes();

    applyStaticTranslations(document);
    renderGuideView($("guide-panel-slot"), _state.lang);

    // Show one-time medical disclaimer on first launch
    const discAccepted = await getMeta(DISCLAIMER_META_KEY, null);
    if (!discAccepted) {
      openModal("disclaimer-modal");
    }

    setBanner(t("banner_loading"), false);
    await loadReferenceTables();
    _state.tablesReady = true;
    setBanner(null);
  } catch (err) {
    console.error("[AG] Bootstrap error:", err);
    applyStaticTranslations(document);
    renderGuideView($("guide-panel-slot"), _state.lang);
    setBanner(t("banner_load_error", { msg: err?.message || "" }), true);
  }

  await refreshActiveChild(null);
  // Default landing tab: Quick Check for first-time visitors (0 saved children), Overview for returning parents
  switchTab(_state.children.length > 0 ? "overview" : "quick");
  registerServiceWorker();
  return getAppState();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => bootstrapApp());
  } else {
    bootstrapApp();
  }
}

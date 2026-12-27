/**
 * Task 9: Backup, Smart Merge / Replace All Import, Printable A4 PDF Report & Share Engine
 * File: app/js/backup_export_engine.js
 *
 * Implements:
 *  - Export family backup contract (`growth_backup_v1.json`) with unlimited child profiles
 *  - Strict schema, type, date, and range validation BEFORE touching IndexedDB
 *  - Smart Merge (default) with UUID matching, `updated_at` latest-wins resolution, and Diff Preview
 *  - Replace All with mandatory automatic pre-replace recovery snapshot (`auto_pre_replace_backup`)
 *  - Clean printable A4 RTL Arabic/English clinical report (`buildPrintableReportHTML` + `exportPDFReport`)
 *  - Dual-environment sharing abstraction (`shareOrDownloadFile`):
 *      * Android APK (Capacitor Filesystem + Share plugins -> direct WhatsApp sharing)
 *      * Browser / PWA (Web Share API with automatic Blob Download fallback for Windows/Desktop)
 *
 * Pure ES6 Module — Zero external CDN dependencies.
 */

import {
  APP_ID,
  SCHEMA_VERSION,
  bulkReplaceAll,
  bulkUpsertRecords,
  exportRawState,
  getPreReplaceSnapshot,
  restorePreReplaceSnapshot,
  savePreReplaceSnapshot,
  setMeta,
} from "./storage_service.js";
import { formatAge, parseIsoDateUTC } from "./age_and_target_engine.js";
import { getLanguage } from "./i18n.js";
import {
  CHART_TYPES,
  exportChartAsPNG,
  renderGrowthChart,
} from "./chart_renderer.js";

export const BACKUP_SCHEMA_MAJOR = 1;
export const LAST_BACKUP_META_KEY = "last_backup_at";

const SEVERITY_BADGE_MAP = Object.freeze({
  alert: { label: "تنبيه", labelEn: "Alert", bg: "#fef2f2", border: "#dc2626", text: "#991b1b" },
  watch: { label: "متابعة", labelEn: "Watch", bg: "#fffbeb", border: "#d97706", text: "#92400e" },
  info: { label: "معلومة", labelEn: "Info", bg: "#eff6ff", border: "#2563eb", text: "#1e40af" },
  normal: { label: "طبيعي", labelEn: "Normal", bg: "#f0fdfa", border: "#0d9488", text: "#115e59" },
});

// ---------------------------------------------------------------------------
// Internal Validation & Formatting Helpers
// ---------------------------------------------------------------------------

function roundTo(val, decimals = 2) {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isValidIsoTimestamp(val) {
  if (typeof val !== "string" || !val.trim()) return false;
  const ms = Date.parse(val);
  return Number.isFinite(ms);
}

function parseTimestampMs(val) {
  if (typeof val !== "string" || !val.trim()) return 0;
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? ms : 0;
}

function isOptionalRangeNumber(val, minExclusive, maxInclusive) {
  if (val === null || val === undefined || val === "") return true;
  if (typeof val !== "number" || !Number.isFinite(val)) return false;
  return val > minExclusive && val <= maxInclusive;
}

function detectDeviceLabel() {
  try {
    if (typeof window !== "undefined" && window.Capacitor && typeof window.Capacitor.getPlatform === "function") {
      const plat = window.Capacitor.getPlatform();
      if (plat && plat !== "web") return `Capacitor-${plat}`;
    }
    if (typeof navigator !== "undefined" && navigator.userAgent) {
      const ua = navigator.userAgent;
      if (/Android/i.test(ua)) return "Android-Browser";
      if (/iPhone|iPad|iPod/i.test(ua)) return "iOS-Browser";
      if (/Windows/i.test(ua)) return "Windows-Desktop";
      if (/Mac/i.test(ua)) return "Mac-Desktop";
      if (/Linux/i.test(ua)) return "Linux-Desktop";
    }
  } catch {
    // Fallback safely
  }
  return "Family-Device";
}

function sanitizeFilenamePart(raw) {
  return String(raw || "child")
    .trim()
    .replace(/[^\w\u0600-\u06FF-]+/g, "_")
    .replace(/^_+|_+$/g, "") || "child";
}

function parseInputJson(input) {
  if (typeof input === "string") {
    try {
      return { ok: true, data: JSON.parse(input) };
    } catch (err) {
      return {
        ok: false,
        error: `ملف JSON تالف أو غير قابل للقراءة: ${err.message}`,
      };
    }
  }
  if (input && typeof input === "object") {
    return { ok: true, data: input };
  }
  return { ok: false, error: "محتوى النسخة الاحتياطية غير صالح." };
}

/**
 * Normalize a validated ChildProfile into strict contract fields.
 * @param {Object} c
 * @returns {Object}
 */
function normalizeValidatedChild(c) {
  const fallbackTs = new Date().toISOString();
  return {
    id: c.id.trim(),
    name: c.name.trim(),
    sex: c.sex,
    birth_date: c.birth_date.trim(),
    gestational_age_weeks:
      c.gestational_age_weeks === null || c.gestational_age_weeks === undefined || c.gestational_age_weeks === ""
        ? null
        : roundTo(Number(c.gestational_age_weeks), 2),
    father_height_cm:
      c.father_height_cm === null || c.father_height_cm === undefined || c.father_height_cm === ""
        ? null
        : roundTo(Number(c.father_height_cm), 2),
    mother_height_cm:
      c.mother_height_cm === null || c.mother_height_cm === undefined || c.mother_height_cm === ""
        ? null
        : roundTo(Number(c.mother_height_cm), 2),
    notes: typeof c.notes === "string" ? c.notes.trim() : "",
    created_at: isValidIsoTimestamp(c.created_at) ? c.created_at : fallbackTs,
    updated_at: isValidIsoTimestamp(c.updated_at) ? c.updated_at : fallbackTs,
    deleted: Boolean(c.deleted ?? false),
  };
}

/**
 * Normalize a validated MeasurementRecord into strict contract fields.
 * @param {Object} m
 * @returns {Object}
 */
function normalizeValidatedMeasurement(m) {
  const fallbackTs = new Date().toISOString();
  const weight =
    m.weight_kg === null || m.weight_kg === undefined || m.weight_kg === ""
      ? null
      : roundTo(Number(m.weight_kg), 3);
  const height =
    m.length_height_cm === null || m.length_height_cm === undefined || m.length_height_cm === ""
      ? null
      : roundTo(Number(m.length_height_cm), 2);
  const hc =
    m.head_circumference_cm === null || m.head_circumference_cm === undefined || m.head_circumference_cm === ""
      ? null
      : roundTo(Number(m.head_circumference_cm), 2);

  return {
    id: m.id.trim(),
    child_id: m.child_id.trim(),
    date: m.date.trim(),
    weight_kg: weight,
    length_height_cm: height,
    height_posture: height === null ? null : (m.height_posture ?? null),
    head_circumference_cm: hc,
    context_note: typeof m.context_note === "string" ? m.context_note.trim() : "",
    sanity_override_confirmed: Boolean(m.sanity_override_confirmed ?? false),
    created_at: isValidIsoTimestamp(m.created_at) ? m.created_at : fallbackTs,
    updated_at: isValidIsoTimestamp(m.updated_at) ? m.updated_at : fallbackTs,
    deleted: Boolean(m.deleted ?? false),
  };
}

// ---------------------------------------------------------------------------
// 1. Schema Validation (Strict Contract Guard Before Touching IndexedDB)
// ---------------------------------------------------------------------------

/**
 * Validate a parsed backup object or raw JSON string strictly against `growth_backup_v1.json`.
 * Never mutates IndexedDB.
 *
 * @param {Object|string} jsonInput
 * @returns {{
 *   valid: boolean,
 *   errors: Array<string>,
 *   normalized: Object|null
 * }}
 */
export function validateBackupSchema(jsonInput) {
  const parsed = parseInputJson(jsonInput);
  if (!parsed.ok) {
    return { valid: false, errors: [parsed.error], normalized: null };
  }

  const data = parsed.data;
  const errors = [];

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { valid: false, errors: ["البنية الأساسية لملف النسخة الاحتياطية غير صالحة."], normalized: null };
  }

  if (typeof data.schema_version !== "string" || !/^\d+\.\d+\.\d+$/.test(data.schema_version.trim())) {
    errors.push("حقل schema_version مفقود أو غير صالح (المتوقع مثل 1.0.0).");
  } else {
    const major = Number(data.schema_version.split(".")[0]);
    if (major !== BACKUP_SCHEMA_MAJOR) {
      errors.push(`إصدار النسخة الاحتياطية (${data.schema_version}) غير متوافق مع هذا الإصدار من التطبيق.`);
    }
  }

  if (data.app_id !== APP_ID) {
    errors.push(`الملف لا يخص تطبيق Adam Growth (app_id غير مطابق: ${String(data.app_id ?? "مفقود")}).`);
  }

  if (!Array.isArray(data.children)) {
    errors.push("مصفوفة الأطفال (children) مفقودة أو غير صالحة.");
  }
  if (!Array.isArray(data.measurements)) {
    errors.push("مصفوفة القياسات (measurements) مفقودة أو غير صالحة.");
  }

  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  const childIds = new Set();
  const normalizedChildren = [];

  data.children.forEach((c, idx) => {
    if (!c || typeof c !== "object" || Array.isArray(c)) {
      errors.push(`سجل الطفل رقم ${idx + 1} غير صالح.`);
      return;
    }
    if (typeof c.id !== "string" || !c.id.trim()) {
      errors.push(`سجل الطفل رقم ${idx + 1} يفتقد المعرّف الفريد (id).`);
      return;
    }
    if (childIds.has(c.id.trim())) {
      errors.push(`معرّف الطفل (${c.id}) مكرر داخل ملف النسخة الاحتياطية.`);
      return;
    }
    if (typeof c.name !== "string" || !c.name.trim()) {
      errors.push(`سجل الطفل رقم ${idx + 1} يفتقد الاسم (name).`);
    }
    if (c.sex !== "male" && c.sex !== "female") {
      errors.push(`سجل الطفل (${c.name || idx + 1}) يحمل قيمة جنس غير صالحة (sex).`);
    }
    if (parseIsoDateUTC(c.birth_date) === null) {
      errors.push(`تاريخ ميلاد الطفل (${c.name || idx + 1}) غير صالح.`);
    }
    if (!isOptionalRangeNumber(c.gestational_age_weeks, 21, 45)) {
      errors.push(`عمر الحمل للطفل (${c.name || idx + 1}) خارج المدى المقبول (22–45 أسبوع).`);
    }
    if (!isOptionalRangeNumber(c.father_height_cm, 80, 250)) {
      errors.push(`طول الأب للطفل (${c.name || idx + 1}) خارج المدى المقبول.`);
    }
    if (!isOptionalRangeNumber(c.mother_height_cm, 80, 250)) {
      errors.push(`طول الأم للطفل (${c.name || idx + 1}) خارج المدى المقبول.`);
    }
    if (c.updated_at !== undefined && !isValidIsoTimestamp(c.updated_at)) {
      errors.push(`توقيت تحديث الطفل (${c.name || idx + 1}) غير صالح.`);
    }
    if (c.deleted !== undefined && typeof c.deleted !== "boolean") {
      errors.push(`حقل deleted للطفل (${c.name || idx + 1}) يجب أن يكون منطقيًا.`);
    }

    childIds.add(c.id.trim());
    normalizedChildren.push(normalizeValidatedChild(c));
  });

  const measIds = new Set();
  const normalizedMeasurements = [];

  data.measurements.forEach((m, idx) => {
    if (!m || typeof m !== "object" || Array.isArray(m)) {
      errors.push(`سجل القياس رقم ${idx + 1} غير صالح.`);
      return;
    }
    if (typeof m.id !== "string" || !m.id.trim()) {
      errors.push(`سجل القياس رقم ${idx + 1} يفتقد المعرّف الفريد (id).`);
      return;
    }
    if (measIds.has(m.id.trim())) {
      errors.push(`معرّف القياس (${m.id}) مكرر داخل ملف النسخة الاحتياطية.`);
      return;
    }
    if (typeof m.child_id !== "string" || !m.child_id.trim()) {
      errors.push(`سجل القياس رقم ${idx + 1} يفتقد معرّف الطفل (child_id).`);
      return;
    }
    if (!childIds.has(m.child_id.trim())) {
      errors.push(`سجل القياس رقم ${idx + 1} يشير إلى طفل غير موجود داخل الملف (${m.child_id}).`);
    }
    if (parseIsoDateUTC(m.date) === null) {
      errors.push(`تاريخ القياس رقم ${idx + 1} غير صالح.`);
    }
    if (!isOptionalRangeNumber(m.weight_kg, 0, 250)) {
      errors.push(`قيمة الوزن في القياس رقم ${idx + 1} خارج المدى المقبول.`);
    }
    if (!isOptionalRangeNumber(m.length_height_cm, 0, 250)) {
      errors.push(`قيمة الطول في القياس رقم ${idx + 1} خارج المدى المقبول.`);
    }
    if (!isOptionalRangeNumber(m.head_circumference_cm, 0, 80)) {
      errors.push(`قيمة محيط الرأس في القياس رقم ${idx + 1} خارج المدى المقبول.`);
    }
    const hasAnyMetric =
      (m.weight_kg !== null && m.weight_kg !== undefined && m.weight_kg !== "") ||
      (m.length_height_cm !== null && m.length_height_cm !== undefined && m.length_height_cm !== "") ||
      (m.head_circumference_cm !== null && m.head_circumference_cm !== undefined && m.head_circumference_cm !== "");
    if (!hasAnyMetric && !m.deleted) {
      errors.push(`القياس رقم ${idx + 1} لا يحتوي على أي قيمة قياس (وزن أو طول أو محيط رأس).`);
    }
    if (
      m.height_posture !== null &&
      m.height_posture !== undefined &&
      m.height_posture !== "recumbent" &&
      m.height_posture !== "standing"
    ) {
      errors.push(`وضعية القياس (height_posture) في السجل رقم ${idx + 1} غير صالحة.`);
    }
    if (m.updated_at !== undefined && !isValidIsoTimestamp(m.updated_at)) {
      errors.push(`توقيت تحديث القياس رقم ${idx + 1} غير صالح.`);
    }

    measIds.add(m.id.trim());
    normalizedMeasurements.push(normalizeValidatedMeasurement(m));
  });

  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  return {
    valid: true,
    errors: [],
    normalized: {
      schema_version: data.schema_version.trim(),
      app_id: APP_ID,
      exported_at: isValidIsoTimestamp(data.exported_at)
        ? data.exported_at
        : new Date().toISOString(),
      device_label: typeof data.device_label === "string" ? data.device_label.trim() : "Unknown-Device",
      children: normalizedChildren,
      measurements: normalizedMeasurements,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. JSON Backup Export
// ---------------------------------------------------------------------------

/**
 * Build a complete family backup payload (`growth_backup_v1.json`), record the backup timestamp,
 * and return both the structured object and a UTF-8 JSON Blob ready for sharing/downloading.
 *
 * @param {Object} [options={}]
 * @param {string} [options.deviceLabel]
 * @param {boolean} [options.recordBackupTimestamp=true]
 * @returns {Promise<{ payload: Object, jsonString: string, blob: Blob, filename: string }>}
 */
export async function exportBackupJSON(options = {}) {
  const { children, measurements } = await exportRawState(true);
  const nowIso = new Date().toISOString();
  const payload = {
    schema_version: SCHEMA_VERSION,
    app_id: APP_ID,
    exported_at: nowIso,
    device_label: options.deviceLabel || detectDeviceLabel(),
    children,
    measurements,
  };

  if (options.recordBackupTimestamp !== false) {
    await setMeta(LAST_BACKUP_META_KEY, nowIso);
  }

  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
  const dateStamp = nowIso.slice(0, 10);
  const filename = `growth_backup_v1_${dateStamp}.json`;

  return { payload, jsonString, blob, filename };
}

// ---------------------------------------------------------------------------
// 3. Smart Merge Preview, Execution & Replace All (With Pre-Replace Snapshot)
// ---------------------------------------------------------------------------

/**
 * Compute deterministic merge sets between local IndexedDB records and incoming backup records.
 * Rule: Match by UUID (`id`). New UUID -> add. Existing UUID -> newer `updated_at` wins.
 *
 * @param {Array<Object>} localList
 * @param {Array<Object>} incomingList
 * @returns {{
 *   added: Array<Object>,
 *   updated: Array<Object>,
 *   unchanged: Array<Object>,
 *   mergedAll: Array<Object>
 * }}
 */
function computeRecordMerge(localList, incomingList) {
  const localMap = new Map(localList.map((item) => [item.id, item]));
  const mergedMap = new Map(localList.map((item) => [item.id, item]));

  const added = [];
  const updated = [];
  const unchanged = [];

  for (const incoming of incomingList) {
    const existing = localMap.get(incoming.id);
    if (!existing) {
      added.push(incoming);
      mergedMap.set(incoming.id, incoming);
      continue;
    }
    const localMs = parseTimestampMs(existing.updated_at);
    const incomingMs = parseTimestampMs(incoming.updated_at);
    if (incomingMs > localMs) {
      updated.push(incoming);
      mergedMap.set(incoming.id, incoming);
    } else {
      unchanged.push(existing);
    }
  }

  return {
    added,
    updated,
    unchanged,
    mergedAll: Array.from(mergedMap.values()),
  };
}

/**
 * Preview the exact impact of importing a backup JSON file under both `Smart Merge` (default)
 * and `Replace All` modes without writing anything to IndexedDB.
 *
 * @param {Object|string} jsonInput
 * @returns {Promise<Object>}
 */
export async function previewImportDiff(jsonInput) {
  const validation = validateBackupSchema(jsonInput);
  if (!validation.valid) {
    return {
      valid: false,
      errors: validation.errors,
      smart_merge: null,
      replace_all: null,
      source_meta: null,
    };
  }

  const incoming = validation.normalized;
  const local = await exportRawState(true);

  const childMerge = computeRecordMerge(local.children, incoming.children);
  const measMerge = computeRecordMerge(local.measurements, incoming.measurements);

  const localActiveChildren = local.children.filter((c) => !c.deleted).length;
  const localActiveMeas = local.measurements.filter((m) => !m.deleted).length;

  const incomingActiveChildren = incoming.children.filter((c) => !c.deleted).length;
  const incomingActiveMeas = incoming.measurements.filter((m) => !m.deleted).length;

  const mergedActiveChildren = childMerge.mergedAll.filter((c) => !c.deleted).length;
  const mergedActiveMeas = measMerge.mergedAll.filter((m) => !m.deleted).length;

  return {
    valid: true,
    errors: [],
    source_meta: {
      schema_version: incoming.schema_version,
      exported_at: incoming.exported_at,
      device_label: incoming.device_label,
    },
    local_counts: {
      active_children: localActiveChildren,
      active_measurements: localActiveMeas,
    },
    smart_merge: {
      children_added: childMerge.added.filter((c) => !c.deleted).length,
      children_updated: childMerge.updated.length,
      children_unchanged: childMerge.unchanged.length,
      measurements_added: measMerge.added.filter((m) => !m.deleted).length,
      measurements_updated: measMerge.updated.length,
      measurements_unchanged: measMerge.unchanged.length,
      total_active_children_after: mergedActiveChildren,
      total_active_measurements_after: mergedActiveMeas,
      summary_ar: `الدمج الذكي: +${childMerge.added.filter((c) => !c.deleted).length} أطفال، +${measMerge.added.filter((m) => !m.deleted).length} قياسات جديدة، ~${childMerge.updated.length + measMerge.updated.length} تحديثات.`,
      summary_en: `Smart Merge: +${childMerge.added.filter((c) => !c.deleted).length} child(ren), +${measMerge.added.filter((m) => !m.deleted).length} new reading(s), ~${childMerge.updated.length + measMerge.updated.length} update(s).`,
    },
    replace_all: {
      active_children_after: incomingActiveChildren,
      active_measurements_after: incomingActiveMeas,
      will_save_recovery_snapshot: true,
      summary_ar: `الاستبدال الكامل: سيصبح إجمالي البيانات ${incomingActiveChildren} طفل و ${incomingActiveMeas} قياس (مع حفظ نسخة أمان استردادية تلقائيًا قبل الاستبدال).`,
      summary_en: `Replace All: Total data will become ${incomingActiveChildren} child(ren) and ${incomingActiveMeas} reading(s) (an automatic safety snapshot is saved first).`,
    },
  };
}

/**
 * Execute Smart Merge import (default mode):
 *  - Validates schema strictly before touching IndexedDB
 *  - Upserts only newly added or strictly newer (`updated_at`) children & measurements
 *  - Preserves all untouched local records and imposes NO cap on child count
 *
 * @param {Object|string} jsonInput
 * @returns {Promise<Object>}
 */
export async function executeSmartMerge(jsonInput) {
  const validation = validateBackupSchema(jsonInput);
  if (!validation.valid) {
    throw new Error(`فشل التحقق من ملف النسخة الاحتياطية:\n• ${validation.errors.join("\n• ")}`);
  }

  const incoming = validation.normalized;
  const local = await exportRawState(true);

  const childMerge = computeRecordMerge(local.children, incoming.children);
  const measMerge = computeRecordMerge(local.measurements, incoming.measurements);

  const childrenToWrite = [...childMerge.added, ...childMerge.updated];
  const measToWrite = [...measMerge.added, ...measMerge.updated];

  await bulkUpsertRecords(childrenToWrite, measToWrite);

  return {
    mode: "smart_merge",
    applied: true,
    children_added: childMerge.added.filter((c) => !c.deleted).length,
    children_updated: childMerge.updated.length,
    measurements_added: measMerge.added.filter((m) => !m.deleted).length,
    measurements_updated: measMerge.updated.length,
    total_active_children: childMerge.mergedAll.filter((c) => !c.deleted).length,
    total_active_measurements: measMerge.mergedAll.filter((m) => !m.deleted).length,
  };
}

/**
 * Execute Replace All import:
 *  - Validates schema strictly first
 *  - ALWAYS captures an automatic pre-replace recovery snapshot (`auto_pre_replace_backup`)
 *    into IndexedDB BEFORE replacing records so the user can undo with one click
 *  - Atomically replaces all children & measurements
 *
 * @param {Object|string} jsonInput
 * @returns {Promise<Object>}
 */
export async function executeReplaceAll(jsonInput) {
  const validation = validateBackupSchema(jsonInput);
  if (!validation.valid) {
    throw new Error(`فشل التحقق من ملف النسخة الاحتياطية:\n• ${validation.errors.join("\n• ")}`);
  }

  const incoming = validation.normalized;
  const snapshot = await savePreReplaceSnapshot();

  await bulkReplaceAll(incoming.children, incoming.measurements);

  return {
    mode: "replace_all",
    applied: true,
    recovery_snapshot_saved_at: snapshot.saved_at,
    total_active_children: incoming.children.filter((c) => !c.deleted).length,
    total_active_measurements: incoming.measurements.filter((m) => !m.deleted).length,
  };
}

/**
 * Unified import dispatcher supporting `mode: "smart_merge"` (default) or `"replace_all"`.
 *
 * @param {Object|string} jsonInput
 * @param {"smart_merge"|"replace_all"} [mode="smart_merge"]
 * @returns {Promise<Object>}
 */
export async function applyImport(jsonInput, mode = "smart_merge") {
  if (mode === "replace_all") {
    return executeReplaceAll(jsonInput);
  }
  return executeSmartMerge(jsonInput);
}

/**
 * Check if a pre-replace recovery snapshot is available, and expose one-click restore.
 */
export { getPreReplaceSnapshot, restorePreReplaceSnapshot };

// ---------------------------------------------------------------------------
// 4. Printable A4 Clinical Report (HTML + Print-to-PDF)
// ---------------------------------------------------------------------------

function formatMetricSummaryCell(metricObj, unit, isEn = false) {
  if (!metricObj || metricObj.value === null || metricObj.value === undefined) {
    return `<span class="muted">—</span>`;
  }
  const pct =
    metricObj.percentile !== null && metricObj.percentile !== undefined
      ? `${roundTo(metricObj.percentile, 1)}th`
      : (isEn ? "Out of range" : "خارج المدى");
  const z =
    metricObj.z_score !== null && metricObj.z_score !== undefined
      ? `${metricObj.z_score > 0 ? "+" : ""}${roundTo(metricObj.z_score, 2)}`
      : "—";
  return `
    <div class="metric-val">${escapeHtml(metricObj.value)} <small>${escapeHtml(unit)}</small></div>
    <div class="metric-sub" dir="ltr">P: ${escapeHtml(pct)} | Z: ${escapeHtml(z)}</div>
  `;
}

/**
 * Generate a complete, self-contained A4 printable HTML report document in Arabic (RTL) or English (LTR),
 * featuring Adam Growth Monitor branding & Dr. Ali Hegazy credit.
 */
export function buildPrintableReportHTML(child, analysis, options = {}) {
  if (!child || !analysis) {
    throw new Error("بيانات الطفل والتحليل مطلوبة لإنشاء التقرير.");
  }

  const lang = options.lang || getLanguage();
  const isEn = lang === "en";
  const dir = isEn ? "ltr" : "rtl";
  const textAlign = isEn ? "left" : "right";
  const borderAccentSide = isEn ? "border-left" : "border-right";
  const padAccentSide = isEn ? "padding-left" : "padding-right";

  const generatedAt = options.generatedAt || new Date().toISOString().slice(0, 10);
  const sexText = isEn
    ? (child.sex === "female" ? "Female" : "Male")
    : (child.sex === "female" ? "أنثى (Female)" : "ذكر (Male)");
  const latest = analysis.latest_point;
  const mph = analysis.mid_parental_height;
  const activeAlerts = Array.isArray(analysis.active_alerts) ? analysis.active_alerts : [];
  const points = Array.isArray(analysis.points) ? analysis.points : [];
  const chartImages = Array.isArray(options.chartImages) ? options.chartImages : [];

  const latestAgeText = latest
    ? latest.corrected_age_applied
      ? (isEn
          ? `${formatAge(latest.age_months_chronological, latest.age?.chronological_days, "en")} (Corrected: ${formatAge(latest.age_months_effective, latest.age?.corrected_days, "en")})`
          : `${formatAge(latest.age_months_chronological, latest.age?.chronological_days, "ar")} (العمر المصحح: ${formatAge(latest.age_months_effective, latest.age?.corrected_days, "ar")})`)
      : formatAge(latest.age_months_chronological, latest.age?.chronological_days, lang)
    : (isEn ? "No readings yet" : "لا توجد قياسات بعد");

  const gaText =
    child.gestational_age_weeks !== null && child.gestational_age_weeks !== undefined
      ? (isEn
          ? `${child.gestational_age_weeks} weeks${child.gestational_age_weeks < 37 ? " (Preterm)" : ""}`
          : `${child.gestational_age_weeks} أسبوع${child.gestational_age_weeks < 37 ? " (خديج / Preterm)" : ""}`)
      : (isEn ? "Not specified" : "غير محدد");

  const mphText = mph
    ? (isEn
        ? `${mph.target_cm} cm (Target range: ${mph.min_cm} – ${mph.max_cm} cm)`
        : `${mph.target_cm} cm (النطاق العائلي المتوقع: ${mph.min_cm} – ${mph.max_cm} cm)`)
    : (isEn ? "Not entered (requires both parents' heights)" : "غير مدخل (يلزم طول الأب والأم)");

  const latestW = analysis.latest_weight_point?.metrics?.wfa || null;
  const latestHPoint = analysis.latest_height_point;
  const latestH = latestHPoint ? latestHPoint.metrics?.hfa || latestHPoint.metrics?.lfa : null;
  const latestPropPoint = analysis.latest_proportion_point;
  const latestProp = latestPropPoint
    ? latestPropPoint.metrics?.bmifa || latestPropPoint.metrics?.wfl
    : null;
  const propLabel = latestPropPoint?.metrics?.bmifa
    ? (isEn ? "BMI-for-Age" : "مؤشر كتلة الجسم (BMI-for-Age)")
    : (isEn ? "Weight-for-Length (WFL)" : "الوزن بالنسبة للطول (WFL)");
  const propUnit = latestPropPoint?.metrics?.bmifa ? "kg/m²" : "kg";
  const latestHc = analysis.latest_hc_point?.metrics?.hcfa || null;

  const vel = latest?.velocity || null;
  const velParts = [];
  if (vel && vel.weight_status === "COMPUTED" && vel.weight_gain_g_per_day !== null) {
    velParts.push(
      isEn
        ? `Weight: ${vel.weight_gain_g_per_day} g/day (${vel.weight_gain_kg_per_year} kg/yr)`
        : `معدل الوزن: ${vel.weight_gain_g_per_day} جم/يوم (${vel.weight_gain_kg_per_year} كجم/سنة)`
    );
  }
  if (vel && vel.height_status === "COMPUTED" && vel.height_gain_cm_per_year !== null) {
    velParts.push(
      isEn ? `Height: ${vel.height_gain_cm_per_year} cm/yr` : `معدل الطول: ${vel.height_gain_cm_per_year} سم/سنة`
    );
  }
  if (vel && vel.hc_status === "COMPUTED" && vel.hc_gain_cm_per_month !== null) {
    velParts.push(
      isEn ? `Head Circ.: ${vel.hc_gain_cm_per_month} cm/mo` : `معدل محيط الرأس: ${vel.hc_gain_cm_per_month} سم/شهر`
    );
  }
  const velocityLine =
    velParts.length > 0
      ? velParts.join("  •  ")
      : (isEn ? vel?.note_en : vel?.note_ar) ||
        (isEn
          ? "Two measurements with a sufficient interval are needed to calculate growth velocity."
          : "يلزم قياسان بفاصل زمني كافٍ لحساب معدل النمو (Growth Velocity).");

  const alertsHtml =
    activeAlerts.length === 0
      ? `<div class="report-alert-box" style="background:#f0fdfa;border-color:#0d9488;color:#115e59;">
           <strong>${isEn ? "Steady Trajectory:" : "الحالة العامة مستقرة:"}</strong>
           ${isEn ? "No active alerts under WHO/CDC standards." : "لا توجد تنبيهات نشطة حاليًا وفق معايير WHO/CDC."}
         </div>`
      : activeAlerts
          .map((a) => {
            const st = SEVERITY_BADGE_MAP[a.severity] || SEVERITY_BADGE_MAP.info;
            const title = isEn ? (a.title_en || a.title_ar) : a.title_ar;
            const detail = isEn ? (a.detail_en || a.detail_ar) : a.detail_ar;
            return `
              <div class="report-alert-box" style="background:${st.bg};border-color:${st.border};color:${st.text};">
                <div class="alert-head">
                  <span class="alert-pill" style="background:${st.border};">${isEn ? st.labelEn : st.label}</span>
                  <strong>${escapeHtml(title)}</strong>
                </div>
                <p>${escapeHtml(detail)}</p>
              </div>
            `;
          })
          .join("");

  const chartsHtml =
    chartImages.length > 0
      ? `
        <section class="report-section">
          <h2>${isEn ? "Growth Charts" : "المنحنيات التوضيحية (Growth Charts)"}</h2>
          <div class="report-charts-grid">
            ${chartImages
              .map(
                (img) => `
                  <figure class="report-chart-card">
                    <img src="${img.dataUrl}" alt="${escapeHtml(img.title || "Growth Chart")}" />
                  </figure>
                `
              )
              .join("")}
          </div>
        </section>
      `
      : "";

  const tableRowsHtml =
    points.length === 0
      ? `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:16px;">${isEn ? "No measurements recorded yet." : "لا توجد قياسات مسجّلة بعد."}</td></tr>`
      : points
          .map((pt) => {
            const hMetric = pt.metrics?.hfa || pt.metrics?.lfa || null;
            const pMetric = pt.metrics?.bmifa || pt.metrics?.wfl || null;
            const pUnit = pt.metrics?.bmifa ? "kg/m²" : "kg";
            const ageDisp = formatAge(pt.age_months_effective, pt.age?.effective_days, lang);
            const ageSub = pt.corrected_age_applied
              ? `<div class="metric-sub">(${isEn ? "Corrected" : "مصحح"})</div>`
              : "";
            return `
              <tr>
                <td dir="ltr">${escapeHtml(pt.date)}</td>
                <td>${escapeHtml(ageDisp)}${ageSub}</td>
                <td>${formatMetricSummaryCell(pt.metrics?.wfa, "kg", isEn)}</td>
                <td>${formatMetricSummaryCell(hMetric, "cm", isEn)}</td>
                <td>${formatMetricSummaryCell(pMetric, pUnit, isEn)}</td>
                <td>${formatMetricSummaryCell(pt.metrics?.hcfa, "cm", isEn)}</td>
                <td class="note-col">${escapeHtml(pt.record?.context_note || "—")}</td>
              </tr>
            `;
          })
          .join("");

  const cssLinkTag = options.printCssHref
    ? `<link rel="stylesheet" href="${escapeHtml(options.printCssHref)}" />`
    : "";

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${isEn ? `Growth Report — ${escapeHtml(child.name)}` : `تقرير متابعة النمو — ${escapeHtml(child.name)}`}</title>
  ${cssLinkTag}
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      background: #f8fafc;
      color: #0f172a;
      font-family: system-ui, -apple-system, "Segoe UI", Tahoma, Arial, sans-serif;
      line-height: 1.5;
      font-size: 13px;
      direction: ${dir};
    }
    .report-sheet {
      max-width: 210mm;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 20px 24px;
    }
    .report-toolbar {
      max-width: 210mm;
      margin: 0 auto 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }
    .btn-print {
      background: #0f766e;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 9px 18px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    .report-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f766e;
      padding-bottom: 12px;
      margin-bottom: 16px;
      gap: 12px;
    }
    .report-header h1 { margin: 0 0 4px; font-size: 20px; color: #0f172a; }
    .report-header .sub { color: #475569; font-size: 12px; }
    .profile-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 16px;
      font-size: 12.5px;
    }
    .profile-grid span { color: #64748b; display: block; font-size: 11px; }
    .profile-grid strong { color: #0f172a; }
    .report-section { margin-bottom: 18px; }
    .report-section h2 {
      font-size: 15px;
      margin: 0 0 10px;
      color: #0f766e;
      ${borderAccentSide}: 4px solid #0f766e;
      ${padAccentSide}: 8px;
    }
    .summary-cards {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 10px;
    }
    .summary-card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px;
      background: #ffffff;
    }
    .summary-card .label { font-size: 11px; color: #64748b; margin-bottom: 4px; }
    .metric-val { font-size: 14px; font-weight: 700; color: #0f172a; }
    .metric-sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .velocity-bar {
      background: #f1f5f9;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 12px;
      color: #334155;
    }
    .report-alert-box {
      ${borderAccentSide}: 4px solid #2563eb;
      border-radius: 8px;
      padding: 8px 12px;
      margin-bottom: 8px;
      break-inside: avoid;
    }
    .report-alert-box .alert-head { display: flex; align-items: center; gap: 8px; margin-bottom: 3px; }
    .report-alert-box .alert-pill { color: #fff; font-size: 10.5px; font-weight: 700; padding: 1px 7px; border-radius: 999px; }
    .report-alert-box p { margin: 0; font-size: 12px; }
    .report-charts-grid { display: grid; grid-template-columns: 1fr; gap: 12px; }
    .report-chart-card {
      margin: 0;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 6px;
      background: #fff;
      break-inside: avoid;
    }
    .report-chart-card img { display: block; width: 100%; height: auto; }
    table.history-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    table.history-table th, table.history-table td {
      border: 1px solid #cbd5e1;
      padding: 6px 7px;
      vertical-align: top;
      text-align: ${textAlign};
    }
    table.history-table th { background: #f1f5f9; color: #0f172a; font-weight: 700; }
    table.history-table td.note-col { max-width: 160px; word-wrap: break-word; }
    .muted { color: #94a3b8; }
    .report-footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #64748b;
      text-align: center;
    }
    .report-credit {
      margin-top: 4px;
      font-weight: 700;
      color: #0f766e;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .no-print { display: none !important; }
      .report-sheet { border: none; border-radius: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="report-toolbar no-print">
    <div style="font-size:13px;color:#475569;">${
      isEn
        ? 'Choose <strong>Save as PDF</strong> in the print dialog to save or share via WhatsApp.'
        : 'اختر <strong>حفظ كـ PDF (Save as PDF)</strong> من نافذة الطباعة لحفظ التقرير أو إرساله عبر واتساب.'
    }</div>
    <button class="btn-print" onclick="window.print()">${isEn ? "Print / Save PDF" : "طباعة / حفظ PDF"}</button>
  </div>

  <main class="report-sheet">
    <header class="report-header">
      <div>
        <h1>${isEn ? `Child Growth Report — ${escapeHtml(child.name)}` : `تقرير متابعة نمو الطفل — ${escapeHtml(child.name)}`}</h1>
        <div class="sub">${
          isEn
            ? "Adam Growth — Created by Dr. Ali Hegazy • Standards: WHO (0–2y / HC 0–5y) + CDC 2000 (2–18y)"
            : "Adam Growth — تطوير وإشراف د. علي حجازي (Dr. Ali Hegazy) • المعايير: WHO (0–2y / HC 0–5y) + CDC 2000 (2–18y)"
        }</div>
      </div>
      <div style="text-align:${isEn ? "right" : "left"};font-size:12px;color:#475569;" dir="ltr">
        <div>Report Date: <strong>${escapeHtml(generatedAt)}</strong></div>
        <div>Total Visits: <strong>${points.length}</strong></div>
      </div>
    </header>

    <section class="profile-grid">
      <div><span>${isEn ? "Name" : "الاسم"}</span><strong>${escapeHtml(child.name)}</strong></div>
      <div><span>${isEn ? "Sex" : "الجنس"}</span><strong>${escapeHtml(sexText)}</strong></div>
      <div><span>${isEn ? "Date of Birth" : "تاريخ الميلاد"}</span><strong dir="ltr">${escapeHtml(child.birth_date)}</strong></div>
      <div><span>${isEn ? "Age at Latest Visit" : "العمر عند آخر قياس"}</span><strong>${escapeHtml(latestAgeText)}</strong></div>
      <div><span>${isEn ? "Gestational Age" : "عمر الحمل عند الولادة"}</span><strong>${escapeHtml(gaText)}</strong></div>
      <div><span>${isEn ? "Mid-Parental Height" : "الطول المستهدف (Mid-Parental Height)"}</span><strong>${escapeHtml(mphText)}</strong></div>
    </section>

    <section class="report-section">
      <h2>${isEn ? "Latest Anthropometrics Summary" : "ملخص أحدث القياسات (Latest Anthropometrics)"}</h2>
      <div class="summary-cards">
        <div class="summary-card">
          <div class="label">${isEn ? "Weight-for-Age (WFA)" : "الوزن للعمر (WFA)"}</div>
          ${formatMetricSummaryCell(latestW, "kg", isEn)}
        </div>
        <div class="summary-card">
          <div class="label">${isEn ? "Length/Height (LFA / HFA)" : "الطول للعمر (LFA / HFA)"}</div>
          ${formatMetricSummaryCell(latestH, "cm", isEn)}
        </div>
        <div class="summary-card">
          <div class="label">${escapeHtml(propLabel)}</div>
          ${formatMetricSummaryCell(latestProp, propUnit, isEn)}
        </div>
        <div class="summary-card">
          <div class="label">${isEn ? "Head Circumference (HCFA)" : "محيط الرأس (HCFA)"}</div>
          ${formatMetricSummaryCell(latestHc, "cm", isEn)}
        </div>
      </div>
      <div class="velocity-bar"><strong>${isEn ? "Growth Velocity:" : "معدل النمو (Growth Velocity):"}</strong> ${escapeHtml(velocityLine)}</div>
    </section>

    <section class="report-section">
      <h2>${isEn ? "Active Clinical Alerts & Observations" : "التنبيهات والملاحظات التحليلية (Active Alerts)"}</h2>
      ${alertsHtml}
    </section>

    ${chartsHtml}

    <section class="report-section">
      <h2>${isEn ? "Measurements History" : "سجل القياسات التاريخي (Measurements History)"}</h2>
      <table class="history-table">
        <thead>
          <tr>
            <th>${isEn ? "Date" : "التاريخ"}</th>
            <th>${isEn ? "Age" : "العمر"}</th>
            <th>${isEn ? "Weight (WFA)" : "الوزن (WFA)"}</th>
            <th>${isEn ? "Height (LFA/HFA)" : "الطول (LFA/HFA)"}</th>
            <th>${isEn ? "WFL / BMI" : "التناسق (WFL/BMI)"}</th>
            <th>${isEn ? "Head Circ." : "محيط الرأس"}</th>
            <th>${isEn ? "Notes" : "ملاحظات"}</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>
    </section>

    <footer class="report-footer">
      <div>${
        isEn
          ? "Prepared for family growth tracking and pediatrician review based on official WHO & CDC 2000 reference tables. Does not replace direct clinical examination."
          : "هذا التقرير مُعد للمتابعة العائلية وتسهيل العرض على طبيب الأطفال وفق جداول WHO و CDC 2000 القياسية، ولا يُعد تشخيصًا طبيًا بديلًا عن الفحص الإكلينيكي."
      }</div>
      <div class="report-credit">Adam Growth — Created by Dr. Ali Hegazy${(typeof location !== "undefined" && location.protocol === "https:" && !location.host.includes("localhost")) ? ` • ${escapeHtml(location.host)}` : ""}</div>
    </footer>
  </main>
</body>
</html>`;
}

export async function exportPDFReport(child, analysis, options = {}) {
  const includeCharts = options.includeCharts !== false;
  const chartImages = Array.isArray(options.chartImages) ? [...options.chartImages] : [];

  if (includeCharts && chartImages.length === 0 && typeof document !== "undefined") {
    const chartList = [CHART_TYPES.WFA, CHART_TYPES.HEIGHT];
    if (analysis.latest_proportion_point?.metrics?.bmifa) {
      chartList.push(CHART_TYPES.BMIFA);
    } else if (analysis.latest_proportion_point?.metrics?.wfl) {
      chartList.push(CHART_TYPES.WFL);
    }
    if (analysis.latest_hc_point?.metrics?.hcfa) {
      chartList.push(CHART_TYPES.HCFA);
    }

    // Offscreen hidden host to render high-res vector charts cleanly into PNG
    const offscreen = document.createElement("div");
    offscreen.style.cssText =
      "position:fixed;left:-9999px;top:0;width:760px;opacity:0;pointer-events:none;";
    document.body.appendChild(offscreen);

    try {
      for (const cType of chartList) {
        renderGrowthChart(offscreen, {
          chartType: cType,
          analysis,
          zoomRange: "auto",
          chartStandardView: options.showEgyptianOverlay ? "egypt" : "who_cdc",
          lang: options.lang || getLanguage(),
        });
        const png = await exportChartAsPNG(offscreen, { scale: 2, lang: options.lang || getLanguage() });
        chartImages.push({ title: cType, dataUrl: png.dataUrl });
      }
    } finally {
      offscreen.remove();
    }
  }

  const html = buildPrintableReportHTML(child, analysis, {
    ...options,
    chartImages,
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  const safeName = sanitizeFilenamePart(child.name);
  const filename = `growth_report_${safeName}_${dateStamp}.html`;

  // In Capacitor Android APK, share the self-contained printable HTML report or open system print
  if (isCapacitorNative()) {
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    await shareOrDownloadFile(blob, filename, "text/html", {
      title: `تقرير نمو ${child.name}`,
      text: `تقرير متابعة نمو الطفل ${child.name} بتاريخ ${dateStamp}`,
    });
    return { html, filename, chartCount: chartImages.length, method: "capacitor_share" };
  }

  // In Desktop / Mobile Browser: open clean printable A4 window (fallback to hidden iframe if popup blocked)
  const popup = typeof window !== "undefined" ? window.open("", "_blank") : null;
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    if (options.autoPrint !== false) {
      setTimeout(() => {
        try {
          popup.focus();
          popup.print();
        } catch {
          // User can still press the prominent Print/Save PDF button inside the report
        }
      }, 350);
    }
    return { html, filename, chartCount: chartImages.length, method: "print_window" };
  }

  // Fallback when browser blocks popups: hidden print iframe
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(iframe);
  const idoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (idoc) {
    idoc.open();
    idoc.write(html);
    idoc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => iframe.remove(), 1500);
      }
    }, 350);
    return { html, filename, chartCount: chartImages.length, method: "print_iframe" };
  }

  // Final fallback: download HTML report file directly
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  await shareOrDownloadFile(blob, filename, "text/html", { preferShare: false });
  return { html, filename, chartCount: chartImages.length, method: "download_fallback" };
}

// ---------------------------------------------------------------------------
// 5. Dual-Environment File Share / Download Abstraction (APK + Browser/PWA)
// ---------------------------------------------------------------------------

function isCapacitorNative() {
  try {
    return Boolean(
      typeof window !== "undefined" &&
        window.Capacitor &&
        typeof window.Capacitor.isNativePlatform === "function" &&
        window.Capacitor.isNativePlatform()
    );
  } catch {
    return false;
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error("تعذر قراءة الملف لتحويله للمشاركة."));
    reader.readAsDataURL(blob);
  });
}

function triggerBrowserDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Share or download a generated Blob (JSON backup, PNG chart, or HTML/PDF report)
 * seamlessly across Android APK (Capacitor Filesystem + Share) and Web/PWA browsers.
 *
 * @param {Blob} blob
 * @param {string} filename
 * @param {string} [mimeType="application/octet-stream"]
 * @param {Object} [options={}]
 * @param {boolean} [options.preferShare=true]
 * @param {string} [options.title]
 * @param {string} [options.text]
 * @returns {Promise<{ success: boolean, method: string, filename: string }>}
 */
export async function shareOrDownloadFile(
  blob,
  filename,
  mimeType = "application/octet-stream",
  options = {}
) {
  if (!(blob instanceof Blob)) {
    throw new Error("الملف المطلوب مشاركته أو تنزيله غير صالح.");
  }

  const preferShare = options.preferShare !== false;
  const shareTitle = options.title || filename;
  const shareText = options.text || "ملف مُصدَّر من تطبيق Adam Growth";

  // 1) Android APK Native Path (Capacitor Filesystem + Share -> WhatsApp / Files)
  if (isCapacitorNative()) {
    const plugins = window.Capacitor?.Plugins || {};
    const Filesystem = plugins.Filesystem;
    const Share = plugins.Share;

    if (Filesystem && Share) {
      const base64Data = await blobToBase64(blob);
      const written = await Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory: "CACHE",
      });
      await Share.share({
        title: shareTitle,
        text: shareText,
        url: written.uri,
        files: [written.uri],
        dialogTitle: "مشاركة عبر واتساب أو تطبيق آخر",
      });
      return { success: true, method: "capacitor_share", filename };
    }
  }

  // 2) Mobile Browser / PWA Web Share API with File support
  if (
    preferShare &&
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof File !== "undefined"
  ) {
    try {
      const fileObj = new File([blob], filename, { type: mimeType || blob.type });
      const canShareFiles =
        typeof navigator.canShare === "function"
          ? navigator.canShare({ files: [fileObj] })
          : false;
      if (canShareFiles) {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          files: [fileObj],
        });
        return { success: true, method: "web_share", filename };
      }
    } catch (err) {
      // If user explicitly cancelled the share sheet, do not force an unexpected download
      if (err && err.name === "AbortError") {
        return { success: false, method: "web_share_cancelled", filename };
      }
      // Otherwise fall through cleanly to direct Blob download
    }
  }

  // 3) Standard Desktop / Fallback Browser Blob Download
  triggerBrowserDownload(blob, filename);
  return { success: true, method: "blob_download", filename };
}

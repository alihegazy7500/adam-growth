/**
 * Task 8 (Upgraded v2.0): Interactive Vector Growth Chart Renderer
 * File: app/js/chart_renderer.js
 *
 * Zero-dependency offline-first SVG growth chart engine for "نمو آدم — Adam Growth Monitor":
 *  - Independent View Switch (`chartStandardView`):
 *      * "who_cdc" (Default): Pure WHO 2006 (0-24m / HC 0-60m) + CDC 2000 (2-18y) curves
 *      * "egypt": Standalone clean 7-line Egyptian growth chart (3, 10, 25, 50, 75, 90, 97;
 *                 plus 85 & 95 for BMI) with zero overlap or distortion to WHO/CDC.
 *                 Calculations & Alerts remain strictly WHO/CDC only.
 *  - Full Interactive Zoom & Pan:
 *      * zoomIn(), zoomOut(), resetZoom() (buttons)
 *      * Drag / Pan via Mouse or 1-finger Touch whenever zoomed > 1x (never blocks page scroll at 1x)
 *      * 2-finger Pinch-to-Zoom on mobile touchscreens
 *      * Mouse Wheel Zoom (direct in Fullscreen mode, or Ctrl+Wheel in inline mode)
 *      * Fullscreen responsive aspect ratio support
 *  - Touch & mouse tooltips (Date, Age + Corrected Age, Value, Percentile, Z-score, Alerts, Notes)
 *  - High-DPI PNG export ready for WhatsApp sharing
 *
 * Pure ES6 Module — Zero external dependencies / Zero CDNs.
 */

import { formatAge } from "./age_and_target_engine.js";
import { getLanguage } from "./i18n.js";
import {
  getReferenceTables,
  percentileToZ,
  valueFromZScore,
  TRANSITION_AGE_MONTHS,
} from "./lms_calculator.js";

export const CHART_TYPES = Object.freeze({
  WFA: "wfa",
  HEIGHT: "height",
  WFL: "wfl",
  BMIFA: "bmifa",
  HCFA: "hcfa",
});

export const CHART_VIEW_MODES = Object.freeze({
  WHO_CDC: "who_cdc",
  EGYPT: "egypt",
});

const STANDARD_PERCENTILES = Object.freeze([3, 10, 25, 50, 75, 90, 97]);
const BMI_PERCENTILES = Object.freeze([3, 10, 25, 50, 75, 85, 90, 95, 97]);

const CHART_META = Object.freeze({
  wfa: {
    titleAr: "منحنى الوزن للعمر",
    titleEn: "Weight-for-Age Growth Chart",
    subtitleWho: "Weight-for-Age (WHO 0–2y / CDC 2–18y)",
    subtitleEgypt: "الوزن للعمر — المنحنى المصري المستقل (0–18 سنة • 7 خطوط)",
    subtitleEgyptEn: "Weight-for-Age — Standalone Egyptian Reference (0–18y • 7 Lines)",
    yUnit: "kg",
    xType: "age_months",
    defaultMinX: 0,
    defaultMaxX: 216,
    egyptMinX: 0,
    egyptMaxX: 216,
    showTransition24m: true,
    percentiles: STANDARD_PERCENTILES,
  },
  height: {
    titleAr: "منحنى الطول للعمر",
    titleEn: "Length/Height-for-Age Growth Chart",
    subtitleWho: "Length/Height-for-Age (WHO 0–2y / CDC 2–18y)",
    subtitleEgypt: "الطول للعمر — المنحنى المصري المستقل (0–18 سنة • 7 خطوط)",
    subtitleEgyptEn: "Length/Height-for-Age — Standalone Egyptian Reference (0–18y • 7 Lines)",
    yUnit: "cm",
    xType: "age_months",
    defaultMinX: 0,
    defaultMaxX: 216,
    egyptMinX: 0,
    egyptMaxX: 216,
    showTransition24m: true,
    percentiles: STANDARD_PERCENTILES,
  },
  wfl: {
    titleAr: "منحنى الوزن بالنسبة للطول",
    titleEn: "Weight-for-Length Growth Chart",
    subtitleWho: "Weight-for-Length (WHO 0–2y)",
    subtitleEgypt: "الوزن بالنسبة للطول — المنحنى المصري المستقل (47–91 سم • 7 خطوط)",
    subtitleEgyptEn: "Weight-for-Length — Standalone Egyptian Reference (47–91 cm • 7 Lines)",
    yUnit: "kg",
    xType: "length_cm",
    defaultMinX: 45,
    defaultMaxX: 110,
    egyptMinX: 47,
    egyptMaxX: 91,
    showTransition24m: false,
    percentiles: STANDARD_PERCENTILES,
  },
  bmifa: {
    titleAr: "منحنى مؤشر كتلة الجسم للعمر",
    titleEn: "BMI-for-Age Growth Chart",
    subtitleWho: "BMI-for-Age (CDC 2–18y)",
    subtitleEgypt: "مؤشر كتلة الجسم — المنحنى المصري المستقل (2–18 سنة • 9 خطوط)",
    subtitleEgyptEn: "BMI-for-Age — Standalone Egyptian Reference (2–18y • 9 Lines)",
    yUnit: "kg/m²",
    xType: "age_months",
    defaultMinX: 24,
    defaultMaxX: 216,
    egyptMinX: 24,
    egyptMaxX: 216,
    showTransition24m: false,
    percentiles: BMI_PERCENTILES,
  },
  hcfa: {
    titleAr: "منحنى محيط الرأس للعمر",
    titleEn: "Head Circumference-for-Age Chart",
    subtitleWho: "Head Circumference-for-Age (WHO 0–5y)",
    subtitleEgypt: "محيط الرأس — المنحنى المصري المستقل (0–36 شهرًا • 7 خطوط)",
    subtitleEgyptEn: "Head Circumference — Standalone Egyptian Reference (0–36m • 7 Lines)",
    yUnit: "cm",
    xType: "age_months",
    defaultMinX: 0,
    defaultMaxX: 60,
    egyptMinX: 0,
    egyptMaxX: 36,
    showTransition24m: false,
    percentiles: STANDARD_PERCENTILES,
  },
});

const SEX_PALETTES = Object.freeze({
  male: {
    bandOuter: "rgba(37, 99, 235, 0.06)",
    bandInner: "rgba(37, 99, 235, 0.11)",
    lineMinor: "#93c5fd",
    lineMid: "#60a5fa",
    lineMedian: "#2563eb",
    lineWarn: "#f59e0b",
    lineHigh: "#dc2626",
    childStroke: "#0f172a",
    accentText: "#1d4ed8",
  },
  female: {
    bandOuter: "rgba(219, 39, 119, 0.06)",
    bandInner: "rgba(219, 39, 119, 0.11)",
    lineMinor: "#f9a8d4",
    lineMid: "#f472b6",
    lineMedian: "#db2777",
    lineWarn: "#f59e0b",
    lineHigh: "#dc2626",
    childStroke: "#0f172a",
    accentText: "#be185d",
  },
});

// Distinct warm-gold / teal-clean palette for standalone Egyptian chart mode
const EGYPT_SEX_PALETTES = Object.freeze({
  male: {
    bandOuter: "rgba(15, 118, 110, 0.06)",
    bandInner: "rgba(15, 118, 110, 0.12)",
    lineMinor: "#5eead4",
    lineMid: "#14b8a6",
    lineMedian: "#0f766e",
    lineWarn: "#f59e0b",
    lineHigh: "#dc2626",
    childStroke: "#0f172a",
    accentText: "#0f766e",
  },
  female: {
    bandOuter: "rgba(180, 83, 9, 0.06)",
    bandInner: "rgba(180, 83, 9, 0.12)",
    lineMinor: "#fcd34d",
    lineMid: "#f59e0b",
    lineMedian: "#b45309",
    lineWarn: "#ea580c",
    lineHigh: "#dc2626",
    childStroke: "#0f172a",
    accentText: "#b45309",
  },
});

const SEVERITY_COLORS = Object.freeze({
  normal: "#0d9488",
  info: "#2563eb",
  watch: "#d97706",
  alert: "#dc2626",
});

const SEVERITY_LABELS_AR = Object.freeze({
  normal: "طبيعي",
  info: "معلومة",
  watch: "متابعة",
  alert: "تنبيه",
});

const SEVERITY_LABELS_EN = Object.freeze({
  normal: "Normal",
  info: "Info",
  watch: "Watch",
  alert: "Alert",
});

const SVG_NS = "http://www.w3.org/2000/svg";
const MAX_ZOOM_FACTOR = 6.0;

const _chartInstances = new WeakMap();
let _lastActiveContainer = null;

let _egyptOverlayCache = null;
let _egyptOverlayPromise = null;

// ---------------------------------------------------------------------------
// Egyptian Visual Reference Loader (Display-Only Firewall)
// ---------------------------------------------------------------------------

function getDefaultEgyptOverlayUrl() {
  return new URL("../data/egypt_overlay_guide.json", import.meta.url).href;
}

export function setEgyptianOverlayData(payload) {
  if (!payload || !payload.metadata || payload.metadata.display_only !== true || !payload.tables) {
    throw new Error("ملف بيانات المنحنى المصري غير صالح أو يفتقد علامة display_only.");
  }
  _egyptOverlayCache = payload;
  _egyptOverlayPromise = null;
  return _egyptOverlayCache;
}

export function getEgyptianOverlayData() {
  return _egyptOverlayCache;
}

export async function loadEgyptianOverlay(options = {}) {
  const url = options.url || getDefaultEgyptOverlayUrl();
  const forceReload = Boolean(options.forceReload);

  if (!forceReload && _egyptOverlayCache) return _egyptOverlayCache;
  if (!forceReload && _egyptOverlayPromise) return _egyptOverlayPromise;

  _egyptOverlayPromise = (async () => {
    const resp = await fetch(url, { cache: "no-cache" });
    if (!resp.ok) {
      throw new Error(`تعذر تحميل ملف المنحنى المصري (${resp.status}).`);
    }
    const data = await resp.json();
    return setEgyptianOverlayData(data);
  })();

  try {
    return await _egyptOverlayPromise;
  } finally {
    _egyptOverlayPromise = null;
  }
}

// ---------------------------------------------------------------------------
// Geometry, Sampling & Axis Helpers
// ---------------------------------------------------------------------------

function roundTo(val, decimals = 2) {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

function clamp(val, lo, hi) {
  return Math.max(lo, Math.min(hi, val));
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) {
      el.setAttribute(k, String(v));
    }
  }
  return el;
}

function resolveViewMode(config) {
  if (config.chartStandardView === CHART_VIEW_MODES.EGYPT) {
    return CHART_VIEW_MODES.EGYPT;
  }
  if (config.chartStandardView === CHART_VIEW_MODES.WHO_CDC) {
    return CHART_VIEW_MODES.WHO_CDC;
  }
  // Backward compatibility with showEgyptianOverlay boolean
  return config.showEgyptianOverlay ? CHART_VIEW_MODES.EGYPT : CHART_VIEW_MODES.WHO_CDC;
}

function resolveBaseDomainX(range, chartType, childPoints, viewMode) {
  const meta = CHART_META[chartType] || CHART_META.wfa;
  const isEgypt = viewMode === CHART_VIEW_MODES.EGYPT;
  const hardMin = isEgypt ? meta.egyptMinX : meta.defaultMinX;
  const hardMax = isEgypt ? meta.egyptMaxX : meta.defaultMaxX;

  if (Array.isArray(range) && range.length === 2) {
    const a = Math.max(hardMin, Number(range[0]));
    const b = Math.min(hardMax, Number(range[1]));
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
      return { minX: a, maxX: b, preset: "custom" };
    }
  } else if (range && typeof range === "object" && "minX" in range && "maxX" in range) {
    const a = Math.max(hardMin, Number(range.minX));
    const b = Math.min(hardMax, Number(range.maxX));
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
      return { minX: a, maxX: b, preset: "custom" };
    }
  }

  const preset = typeof range === "string" ? range : "auto";

  if (chartType === CHART_TYPES.WFL) {
    if (preset === "auto" && childPoints.length > 0) {
      const xs = childPoints.map((p) => p.x);
      const lo = Math.max(hardMin, Math.floor((Math.min(...xs) - 6) / 5) * 5);
      const hi = Math.min(hardMax, Math.ceil((Math.max(...xs) + 8) / 5) * 5);
      if (hi - lo >= 15) return { minX: lo, maxX: hi, preset: "auto" };
    }
    return { minX: hardMin, maxX: hardMax, preset: "all" };
  }

  if (chartType === CHART_TYPES.HCFA) {
    if (preset === "0-24m") return { minX: 0, maxX: Math.min(24, hardMax), preset };
    if (preset === "2-5y") return { minX: Math.min(24, hardMax - 6), maxX: hardMax, preset };
    if (preset === "auto" && childPoints.length > 0) {
      const maxChildX = Math.max(...childPoints.map((p) => p.x));
      if (maxChildX <= 22) return { minX: 0, maxX: 24, preset: "auto" };
      if (maxChildX <= 36) return { minX: 0, maxX: Math.min(36, hardMax), preset: "auto" };
    }
    return { minX: 0, maxX: hardMax, preset: "all" };
  }

  if (chartType === CHART_TYPES.BMIFA) {
    if (preset === "2-5y") return { minX: 24, maxX: 60, preset };
    if (preset === "2-18y" || preset === "all") return { minX: 24, maxX: 216, preset };
    if (preset === "auto" && childPoints.length > 0) {
      const maxChildX = Math.max(...childPoints.map((p) => p.x));
      if (maxChildX <= 56) return { minX: 24, maxX: 60, preset: "auto" };
      if (maxChildX <= 116) return { minX: 24, maxX: 120, preset: "auto" };
    }
    return { minX: 24, maxX: 216, preset: "all" };
  }

  // WFA & HEIGHT
  if (preset === "0-24m") return { minX: 0, maxX: 24, preset };
  if (preset === "2-5y") return { minX: 24, maxX: 60, preset };
  if (preset === "2-18y") return { minX: 24, maxX: 216, preset };
  if (preset === "all") return { minX: 0, maxX: 216, preset };

  if (childPoints.length > 0) {
    const minChildX = Math.min(...childPoints.map((p) => p.x));
    const maxChildX = Math.max(...childPoints.map((p) => p.x));
    if (maxChildX <= 23.5) return { minX: 0, maxX: 24, preset: "auto" };
    if (minChildX >= 24 && maxChildX <= 58) return { minX: 24, maxX: 60, preset: "auto" };
    if (maxChildX <= 58) return { minX: 0, maxX: 60, preset: "auto" };
    if (minChildX >= 24) {
      return { minX: 24, maxX: Math.min(216, Math.ceil((maxChildX + 24) / 24) * 24), preset: "auto" };
    }
    return { minX: 0, maxX: Math.min(216, Math.ceil((maxChildX + 24) / 24) * 24), preset: "auto" };
  }

  return { minX: 0, maxX: 60, preset: "auto" };
}

function computeNiceTicks(minVal, maxVal, targetCount = 6, isAgeMonths = false) {
  const span = maxVal - minVal;
  if (!Number.isFinite(span) || span <= 0) return [minVal];

  if (isAgeMonths) {
    let step = 12;
    if (span <= 6) step = 1;
    else if (span <= 14) step = 2;
    else if (span <= 26) step = 3;
    else if (span <= 48) step = 6;
    else if (span <= 84) step = 6;
    else if (span <= 132) step = 12;
    else step = 24;

    if (targetCount <= 5 && span > 120) step = 36;
    else if (targetCount <= 5 && span <= 26 && span > 12) step = 4;

    const first = Math.ceil(minVal / step) * step;
    const ticks = [];
    for (let v = first; v <= maxVal + 1e-9; v += step) {
      ticks.push(roundTo(v, 2));
    }
    if (ticks.length === 0) ticks.push(roundTo(minVal, 2), roundTo(maxVal, 2));
    return ticks;
  }

  const rawStep = span / Math.max(2, targetCount);
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const norm = rawStep / mag;
  let niceNorm = 1;
  if (norm <= 1.2) niceNorm = 1;
  else if (norm <= 2.2) niceNorm = 2;
  else if (norm <= 5.5) niceNorm = 5;
  else niceNorm = 10;
  const step = niceNorm * mag;

  const first = Math.ceil(minVal / step) * step;
  const ticks = [];
  for (let v = first; v <= maxVal + 1e-9; v += step) {
    ticks.push(roundTo(v, 2));
  }
  return ticks;
}

function formatXAxisTick(val, xType, spanX, lang = "ar") {
  if (xType === "length_cm") {
    return `${roundTo(val, 1)}`;
  }
  const moUnit = lang === "en" ? "m" : "ش";
  const yrUnit = lang === "en" ? "y" : "س";
  if (spanX <= 36) {
    return `${roundTo(val, 1)}${moUnit}`;
  }
  if (val === 0) return "0";
  if (val < 24) return `${Math.round(val)}${moUnit}`;
  const years = val / 12;
  return Number.isInteger(years) ? `${years}${yrUnit}` : `${roundTo(years, 1)}${yrUnit}`;
}

function sliceAndSampleLms(rows, minX, maxX, maxPoints = 95) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  // Include 1 anchor row just outside each boundary so zoomed curves reach the plot edge cleanly
  let startIdx = 0;
  while (startIdx < rows.length - 1 && rows[startIdx + 1][0] < minX) startIdx += 1;
  let endIdx = rows.length - 1;
  while (endIdx > 0 && rows[endIdx - 1][0] > maxX) endIdx -= 1;

  const slice = rows.slice(startIdx, endIdx + 1);
  if (slice.length <= maxPoints) return slice;

  const step = Math.ceil(slice.length / maxPoints);
  const sampled = [];
  for (let i = 0; i < slice.length; i += step) sampled.push(slice[i]);
  const last = slice[slice.length - 1];
  if (sampled[sampled.length - 1][0] !== last[0]) sampled.push(last);
  return sampled;
}

/**
 * Linearly evaluate a curve's Y value at an exact X boundary (for crisp right-edge labels while zoomed).
 */
function interpolateCurveY(pts, targetX) {
  if (!pts || pts.length === 0) return null;
  if (targetX <= pts[0][0]) return pts[0][1];
  if (targetX >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (targetX >= x0 && targetX <= x1) {
      if (Math.abs(x1 - x0) < 1e-12) return y0;
      const t = (targetX - x0) / (x1 - x0);
      return y0 + t * (y1 - y0);
    }
  }
  return pts[pts.length - 1][1];
}

function buildWhoCdcCurves(chartType, sex, minX, maxX, tables) {
  const meta = CHART_META[chartType];
  const percentiles = meta.percentiles;
  const segments = [];

  const pushFromTable = (rows, stdName, clipMin, clipMax, useWhoSd23) => {
    const lo = Math.max(minX, clipMin);
    const hi = Math.min(maxX, clipMax);
    if (hi <= lo) return;
    const sampled = sliceAndSampleLms(rows, lo, hi, 90);
    if (sampled.length < 2) return;

    for (const p of percentiles) {
      const z = percentileToZ(p);
      if (z === null) continue;
      const pts = [];
      for (const [x, L, M, S] of sampled) {
        if (x < clipMin - 1e-6 || x > clipMax + 1e-6) continue;
        const y = valueFromZScore(z, L, M, S, useWhoSd23);
        if (y !== null && Number.isFinite(y)) pts.push([x, y]);
      }
      if (pts.length >= 2) {
        segments.push({ standard: stdName, percentile: p, points: pts });
      }
    }
  };

  if (chartType === CHART_TYPES.WFA) {
    pushFromTable(tables.who.tables.wfa[sex], "WHO_2006", 0, 24, true);
    pushFromTable(tables.cdc.tables.wfa[sex], "CDC_2000", 24, 216, false);
  } else if (chartType === CHART_TYPES.HEIGHT) {
    pushFromTable(tables.who.tables.lfa[sex], "WHO_2006", 0, 24, true);
    pushFromTable(tables.cdc.tables.hfa[sex], "CDC_2000", 24, 216, false);
  } else if (chartType === CHART_TYPES.WFL) {
    pushFromTable(tables.who.tables.wfl[sex], "WHO_2006", 45, 110, true);
  } else if (chartType === CHART_TYPES.BMIFA) {
    pushFromTable(tables.cdc.tables.bmifa[sex], "CDC_2000", 24, 216, false);
  } else if (chartType === CHART_TYPES.HCFA) {
    pushFromTable(tables.who.tables.hcfa[sex], "WHO_0_60M", 0, 60, true);
  }

  return segments;
}

/**
 * Build standalone 7-line (or 9-line BMI) Egyptian reference curves directly from egypt_overlay_guide.json.
 * Dynamically inspects `columns` header so both v1.1.0 (7/9 lines) and legacy schemas work seamlessly.
 */
function buildEgyptianStandaloneCurves(chartType, sex, minX, maxX, overlayData) {
  if (!overlayData || !overlayData.metadata || overlayData.metadata.display_only !== true || !overlayData.tables) {
    return [];
  }

  const segments = [];

  const pushFromEgyptTable = (metricKey, stdName, clipMin, clipMax) => {
    const rows = overlayData.tables[metricKey]?.[sex];
    const cols = overlayData.columns?.[metricKey];
    if (!Array.isArray(rows) || rows.length < 2 || !Array.isArray(cols)) return;

    const lo = Math.max(minX, clipMin);
    const hi = Math.min(maxX, clipMax);
    if (hi <= lo) return;

    // Keep 1 boundary point outside lo/hi so zoomed curves smoothly span the edges
    let startIdx = 0;
    while (startIdx < rows.length - 1 && rows[startIdx + 1][0] < lo) startIdx += 1;
    let endIdx = rows.length - 1;
    while (endIdx > 0 && rows[endIdx - 1][0] > hi) endIdx -= 1;
    const sliced = rows.slice(startIdx, endIdx + 1);
    if (sliced.length < 2) return;

    for (let colIdx = 1; colIdx < cols.length; colIdx += 1) {
      const colName = String(cols[colIdx]);
      const match = /^p(\d+)$/i.exec(colName);
      if (!match) continue;
      const pct = Number(match[1]);
      const pts = sliced
        .filter((r) => r[0] >= clipMin - 1e-6 && r[0] <= clipMax + 1e-6)
        .map((r) => [r[0], r[colIdx]]);
      if (pts.length >= 2) {
        segments.push({ standard: stdName, percentile: pct, points: pts });
      }
    }
  };

  if (chartType === CHART_TYPES.WFA) {
    pushFromEgyptTable("wfa", "EGYPT_0_18Y", 0, 216);
  } else if (chartType === CHART_TYPES.HEIGHT) {
    pushFromEgyptTable("lfa", "EGYPT_0_24M", 0, 24);
    pushFromEgyptTable("hfa", "EGYPT_2_18Y", 24, 216);
  } else if (chartType === CHART_TYPES.WFL) {
    pushFromEgyptTable("wfl", "EGYPT_WFL", 47, 91);
  } else if (chartType === CHART_TYPES.BMIFA) {
    pushFromEgyptTable("bmifa", "EGYPT_BMI", 24, 216);
  } else if (chartType === CHART_TYPES.HCFA) {
    pushFromEgyptTable("hcfa", "EGYPT_HC", 0, 36);
  }

  return segments;
}

function extractChildPlotPoints(chartType, analysis) {
  if (!analysis || !Array.isArray(analysis.points)) return [];
  const plotted = [];

  for (const pt of analysis.points) {
    if (!pt || !pt.is_valid || !pt.metrics) continue;

    let xVal = null;
    let metricObj = null;
    let metricKey = null;

    if (chartType === CHART_TYPES.WFA) {
      xVal = pt.age_months_effective;
      metricObj = pt.metrics.wfa;
      metricKey = "wfa";
    } else if (chartType === CHART_TYPES.HEIGHT) {
      xVal = pt.age_months_effective;
      if (pt.metrics.hfa) {
        metricObj = pt.metrics.hfa;
        metricKey = "hfa";
      } else if (pt.metrics.lfa) {
        metricObj = pt.metrics.lfa;
        metricKey = "lfa";
      }
    } else if (chartType === CHART_TYPES.WFL) {
      const len = Number(pt.record?.length_height_cm);
      if (Number.isFinite(len) && len > 0 && pt.metrics.wfl) {
        xVal = len;
        metricObj = pt.metrics.wfl;
        metricKey = "wfl";
      }
    } else if (chartType === CHART_TYPES.BMIFA) {
      xVal = pt.age_months_effective;
      metricObj = pt.metrics.bmifa;
      metricKey = "bmifa";
    } else if (chartType === CHART_TYPES.HCFA) {
      xVal = pt.age_months_effective;
      metricObj = pt.metrics.hcfa;
      metricKey = "hcfa";
    }

    if (
      xVal === null ||
      !Number.isFinite(xVal) ||
      !metricObj ||
      metricObj.value === null ||
      !Number.isFinite(metricObj.value)
    ) {
      continue;
    }

    const relevantAlerts = (pt.alerts || []).filter((a) => {
      if (!a) return false;
      if (a.metric === metricKey) return true;
      if (chartType === CHART_TYPES.HEIGHT && (a.metric === "lfa" || a.metric === "hfa")) return true;
      if (
        a.code === "WEIGHT_HEIGHT_DISPROPORTION" &&
        (chartType === CHART_TYPES.WFL || chartType === CHART_TYPES.BMIFA)
      ) {
        return true;
      }
      return false;
    });

    let pointSeverity = "normal";
    const rank = { normal: 0, info: 1, watch: 2, alert: 3 };
    for (const a of relevantAlerts) {
      if ((rank[a.severity] ?? 0) > rank[pointSeverity]) {
        pointSeverity = a.severity;
      }
    }

    plotted.push({
      id: pt.measurement_id || `${pt.date}_${plotted.length}`,
      x: xVal,
      y: metricObj.value,
      date: pt.date,
      metricKey,
      metric: metricObj,
      age: pt.age,
      age_months_chronological: pt.age_months_chronological,
      age_months_effective: pt.age_months_effective,
      corrected_age_applied: pt.corrected_age_applied,
      standard: metricObj.standard || pt.reference_standard,
      context_note: pt.record?.context_note || "",
      height_posture: pt.record?.height_posture || null,
      alerts: relevantAlerts,
      severity: pointSeverity,
    });
  }

  return plotted.sort((a, b) => a.x - b.x);
}

function buildSvgPathD(pts, sx, sy) {
  if (!pts || pts.length === 0) return "";
  let d = `M${roundTo(sx(pts[0][0]), 2)} ${roundTo(sy(pts[0][1]), 2)}`;
  for (let i = 1; i < pts.length; i += 1) {
    d += ` L${roundTo(sx(pts[i][0]), 2)} ${roundTo(sy(pts[i][1]), 2)}`;
  }
  return d;
}

function buildBandAreaD(lowerPts, upperPts, sx, sy) {
  if (!lowerPts || !upperPts || lowerPts.length < 2 || upperPts.length < 2) return "";
  let d = `M${roundTo(sx(upperPts[0][0]), 2)} ${roundTo(sy(upperPts[0][1]), 2)}`;
  for (let i = 1; i < upperPts.length; i += 1) {
    d += ` L${roundTo(sx(upperPts[i][0]), 2)} ${roundTo(sy(upperPts[i][1]), 2)}`;
  }
  for (let i = lowerPts.length - 1; i >= 0; i -= 1) {
    d += ` L${roundTo(sx(lowerPts[i][0]), 2)} ${roundTo(sy(lowerPts[i][1]), 2)}`;
  }
  return `${d} Z`;
}

function buildTooltipHtml(pt, meta, isEgyptView, lang = "ar", showClinicalDetails = false) {
  const isEn = lang === "en";
  const sevColor = SEVERITY_COLORS[pt.severity] || SEVERITY_COLORS.normal;
  const sevLabel = isEn
    ? (SEVERITY_LABELS_EN[pt.severity] || "Normal")
    : (SEVERITY_LABELS_AR[pt.severity] || "طبيعي");
  const pctText =
    pt.metric.percentile !== null && pt.metric.percentile !== undefined
      ? `${roundTo(pt.metric.percentile, 1)}th`
      : (isEn ? "Out of range" : "خارج المدى");
  const zText =
    pt.metric.z_score !== null && pt.metric.z_score !== undefined
      ? `${pt.metric.z_score > 0 ? "+" : ""}${roundTo(pt.metric.z_score, 2)}`
      : "—";

  const chronoText = formatAge(pt.age_months_chronological, pt.age?.chronological_days, lang);
  const corrText = formatAge(pt.age_months_effective, pt.age?.corrected_days, lang);
  const ageLine = pt.corrected_age_applied
    ? (isEn ? `${chronoText} (Corrected: ${corrText})` : `${chronoText} (مصحح: ${corrText})`)
    : chronoText;

  const borderSide = isEn ? "border-left" : "border-right";
  const noteHtml = pt.context_note
    ? `<div style="margin-top:6px;padding:6px 8px;background:#f8fafc;${borderSide}:3px solid #64748b;border-radius:4px;font-size:12px;color:#334155;"><strong>${isEn ? "Note:" : "ملاحظة:"}</strong> ${escapeHtml(pt.context_note)}</div>`
    : "";

  const alertTitle = pt.alerts && pt.alerts.length > 0
    ? (isEn ? (pt.alerts[0].title_en || pt.alerts[0].title_ar) : pt.alerts[0].title_ar)
    : "";
  const alertHtml = alertTitle
    ? `<div style="margin-top:6px;font-size:11.5px;color:${sevColor};font-weight:600;">• ${escapeHtml(alertTitle)}</div>`
    : "";

  const refCaption = isEgyptView
    ? `${pt.standard || "WHO/CDC"} (${isEn ? "calc" : "الحساب"})`
    : pt.standard || "WHO/CDC";

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
      <strong style="font-size:13px;color:#0f172a;">${escapeHtml(pt.date)}</strong>
      <span style="font-size:11px;font-weight:700;color:#fff;background:${sevColor};padding:2px 7px;border-radius:999px;">${sevLabel}</span>
    </div>
    <div style="font-size:12px;color:#475569;margin-bottom:4px;">${isEn ? "Age:" : "العمر:"} ${escapeHtml(ageLine)}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:12px;color:#0f172a;margin-top:4px;">
      <div>${isEn ? "Value:" : "القياس:"} <strong>${escapeHtml(pt.y)} ${escapeHtml(meta.yUnit)}</strong></div>
      <div>${isEn ? "Percentile:" : "المئوي:"} <strong dir="ltr">${escapeHtml(pctText)}</strong></div>
      ${showClinicalDetails ? `<div>Z-score: <strong dir="ltr">${escapeHtml(zText)}</strong></div>` : ""}
      <div>${isEn ? "Ref:" : "المرجع:"} <strong dir="ltr">${escapeHtml(refCaption)}</strong></div>
    </div>
    ${alertHtml}
    ${noteHtml}
  `;
}

// ---------------------------------------------------------------------------
// Core Viewport Computation (Base Bounds + Interactive 2D Zoom/Pan)
// ---------------------------------------------------------------------------

function computeBaseDomainY(refCurves, visibleChildPoints, mph, showMphBand) {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const seg of refCurves) {
    for (const [, y] of seg.points) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  for (const pt of visibleChildPoints) {
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  if (showMphBand && mph) {
    if (mph.min_cm < minY) minY = mph.min_cm;
    if (mph.max_cm > maxY) maxY = mph.max_cm;
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY <= minY) {
    minY = 0;
    maxY = 100;
  }
  const yPad = (maxY - minY) * 0.08;
  return {
    minY: Math.max(0, minY - yPad),
    maxY: maxY + yPad,
  };
}

function clampViewport(vp, base) {
  const baseSpanX = Math.max(1e-6, base.maxX - base.minX);
  const baseSpanY = Math.max(1e-6, base.maxY - base.minY);
  const minSpanX = baseSpanX / MAX_ZOOM_FACTOR;
  const minSpanY = baseSpanY / MAX_ZOOM_FACTOR;

  let spanX = clamp(vp.maxX - vp.minX, minSpanX, baseSpanX);
  let spanY = clamp(vp.maxY - vp.minY, minSpanY, baseSpanY);

  let minX = clamp(vp.minX, base.minX, base.maxX - spanX);
  let minY = clamp(vp.minY, base.minY, base.maxY - spanY);

  return {
    minX,
    maxX: minX + spanX,
    minY,
    maxY: minY + spanY,
  };
}

// ---------------------------------------------------------------------------
// Main Render Engine (Task 8 v2.0 Public API)
// ---------------------------------------------------------------------------

/**
 * Render an interactive high-resolution SVG growth chart into `containerEl`.
 *
 * @param {HTMLElement} containerEl
 * @param {Object} config
 * @param {"wfa"|"height"|"wfl"|"bmifa"|"hcfa"} config.chartType
 * @param {Object} config.analysis
 * @param {"who_cdc"|"egypt"} [config.chartStandardView="who_cdc"]
 * @param {boolean} [config.showEgyptianOverlay=false] - Legacy alias for chartStandardView="egypt"
 * @param {string|Array<number>|Object} [config.zoomRange="auto"]
 * @param {Object|null} [config.viewport=null] - Active interactive zoom/pan viewport { minX, maxX, minY, maxY }
 * @param {boolean} [config.isFullscreen=false]
 * @param {Object|null} [config.tablesOverride=null]
 * @param {Object|null} [config.egyptOverlayData=null]
 * @param {Function|null} [config.onPointSelect=null]
 * @param {Function|null} [config.onZoomChange=null]
 * @returns {Object} Chart controller handle
 */
export function renderGrowthChart(containerEl, config) {
  if (!containerEl || !(containerEl instanceof HTMLElement)) {
    throw new Error("عنصر الحاوية (containerEl) غير صالح لرسم المنحنى.");
  }
  if (!config || !config.analysis || !config.analysis.child) {
    throw new Error("بيانات التحليل (config.analysis) مطلوبة لرسم المنحنى.");
  }

  const chartType = CHART_META[config.chartType] ? config.chartType : CHART_TYPES.WFA;
  const meta = CHART_META[chartType];
  const viewMode = resolveViewMode(config);
  const isEgyptView = viewMode === CHART_VIEW_MODES.EGYPT;
  const lang = config.lang || getLanguage();
  const isEn = lang === "en";
  const showClinicalDetails = Boolean(config.showClinicalDetails);

  const analysis = config.analysis;
  const child = analysis.child;
  const sex = child.sex === "female" ? "female" : "male";
  const palette = isEgyptView ? EGYPT_SEX_PALETTES[sex] : SEX_PALETTES[sex];

  const tables = config.tablesOverride || getReferenceTables();
  if (!isEgyptView && !tables) {
    throw new Error("الجداول المرجعية WHO/CDC غير محمّلة بعد. استدعِ loadReferenceTables() أولاً.");
  }

  const overlayData = config.egyptOverlayData || _egyptOverlayCache;
  const allChildPoints = extractChildPlotPoints(chartType, analysis);
  const baseX = resolveBaseDomainX(config.zoomRange ?? "auto", chartType, allChildPoints, viewMode);

  const baseChildPoints = allChildPoints.filter(
    (p) => p.x >= baseX.minX - 1e-6 && p.x <= baseX.maxX + 1e-6
  );

  // Build base reference curves for full base X window to anchor base Y cleanly
  const baseRefCurves = isEgyptView
    ? buildEgyptianStandaloneCurves(chartType, sex, baseX.minX, baseX.maxX, overlayData)
    : buildWhoCdcCurves(chartType, sex, baseX.minX, baseX.maxX, tables);

  const mph = chartType === CHART_TYPES.HEIGHT ? analysis.mid_parental_height : null;
  const showMphBand = Boolean(mph && baseX.maxX >= 180);
  const baseY = computeBaseDomainY(baseRefCurves, baseChildPoints, mph, showMphBand);
  const baseBounds = { minX: baseX.minX, maxX: baseX.maxX, minY: baseY.minY, maxY: baseY.maxY };

  // Apply interactive 2D zoom/pan viewport (clamped safely to baseBounds)
  const vp = config.viewport ? clampViewport(config.viewport, baseBounds) : { ...baseBounds };
  const zoomScale = roundTo((baseBounds.maxX - baseBounds.minX) / Math.max(1e-6, vp.maxX - vp.minX), 2);
  const isZoomed = zoomScale > 1.02;

  // Build curves specifically for active viewport X window (so zoomed curves stay high-resolution)
  const refCurves = isEgyptView
    ? buildEgyptianStandaloneCurves(chartType, sex, vp.minX, vp.maxX, overlayData)
    : buildWhoCdcCurves(chartType, sex, vp.minX, vp.maxX, tables);

  const visibleChildPoints = allChildPoints.filter(
    (p) =>
      p.x >= vp.minX - 1e-6 &&
      p.x <= vp.maxX + 1e-6 &&
      p.y >= vp.minY - 1e-6 &&
      p.y <= vp.maxY + 1e-6
  );

  // Responsive SVG geometry (adapts to mobile 360px, desktop, and Fullscreen mode)
  const isFullscreen = Boolean(config.isFullscreen);
  const measuredWidth = Math.max(320, Math.round(containerEl.clientWidth || 720));
  const isCompact = !isFullscreen && measuredWidth < 480;

  let vbWidth = isCompact ? 420 : 780;
  let vbHeight = isCompact ? 340 : 450;
  if (isFullscreen) {
    const measuredH = Math.max(340, Math.round(containerEl.clientHeight || window.innerHeight - 170));
    vbWidth = Math.max(640, Math.min(1200, measuredWidth));
    vbHeight = Math.max(360, Math.min(760, Math.round(measuredH * (vbWidth / measuredWidth))));
  }

  const margin = isCompact
    ? { top: 26, right: 44, bottom: 44, left: 42 }
    : { top: 30, right: 56, bottom: 48, left: 56 };

  const plotW = vbWidth - margin.left - margin.right;
  const plotH = vbHeight - margin.top - margin.bottom;

  const sx = (x) => margin.left + ((x - vp.minX) / (vp.maxX - vp.minX)) * plotW;
  const sy = (y) => margin.top + plotH - ((y - vp.minY) / (vp.maxY - vp.minY)) * plotH;

  // Clear container & build wrapper
  containerEl.innerHTML = "";
  const wrapper = document.createElement("div");
  wrapper.className = "cgt-chart-wrapper";
  wrapper.style.position = "relative";
  wrapper.style.width = "100%";
  wrapper.style.userSelect = "none";
  wrapper.style.direction = isEn ? "ltr" : "rtl";

  // Clear banner in Standalone Egyptian View
  if (isEgyptView) {
    const badge = document.createElement("div");
    badge.className = "cgt-egypt-badge";
    badge.style.cssText =
      "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;" +
      "padding:7px 11px;margin-bottom:8px;background:#fffbeb;border:1px solid #fcd34d;" +
      "border-radius:8px;color:#92400e;font-size:12px;line-height:1.45;";
    badge.textContent =
      refCurves.length > 0
        ? (isEn
            ? "View Mode: Standalone Egyptian Growth Chart (7 full percentile lines — visual reference) • Percentiles, Z-scores & Alerts remain strictly WHO/CDC."
            : "وضع العرض: المنحنى المصري المستقل (7 خطوط مئوية كاملة للمقارنة البصرية) • الحسابات والـ Percentile والتنبيهات تبقى وفق WHO/CDC فقط.")
        : (isEn
            ? "Egyptian chart data is not available for this range (Egyptian HC covers 0–36m; WFL covers 47–91 cm)."
            : "بيانات المنحنى المصري غير متاحة لهذا النطاق (محيط الرأس المصري حتى 36 شهرًا، والوزن للطول 47–91 سم).");
    wrapper.appendChild(badge);
  }

  // Root SVG
  const svg = createSvgEl("svg", {
    viewBox: `0 0 ${vbWidth} ${vbHeight}`,
    width: "100%",
    role: "img",
    "aria-label": `${isEn ? meta.titleEn : meta.titleAr} — ${child.name}`,
    style:
      `display:block;width:100%;height:auto;background:#ffffff;border-radius:12px;` +
      `border:1px solid #e2e8f0;font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;` +
      `cursor:${isZoomed ? "grab" : "default"};touch-action:${isZoomed || isFullscreen ? "none" : "pan-y"};`,
  });

  const clipId = `cgt-clip-${Math.random().toString(36).slice(2, 9)}`;
  const defs = createSvgEl("defs");
  const clipPath = createSvgEl("clipPath", { id: clipId });
  clipPath.appendChild(createSvgEl("rect", { x: margin.left, y: margin.top, width: plotW, height: plotH }));
  defs.appendChild(clipPath);
  svg.appendChild(defs);

  // Subtle background
  svg.appendChild(
    createSvgEl("rect", {
      x: margin.left,
      y: margin.top,
      width: plotW,
      height: plotH,
      fill: isEgyptView ? "#fffdf7" : "#fcfdff",
    })
  );

  // Grid & Axes
  const gridGroup = createSvgEl("g", { class: "cgt-grid" });
  const xSpan = vp.maxX - vp.minX;
  const xTicks = computeNiceTicks(vp.minX, vp.maxX, isCompact ? 5 : 9, meta.xType === "age_months");
  const yTicks = computeNiceTicks(vp.minY, vp.maxY, isCompact ? 5 : 7, false);

  for (const yt of yTicks) {
    const py = sy(yt);
    if (py < margin.top - 1 || py > margin.top + plotH + 1) continue;
    gridGroup.appendChild(
      createSvgEl("line", {
        x1: margin.left,
        y1: py,
        x2: margin.left + plotW,
        y2: py,
        stroke: "#e2e8f0",
        "stroke-width": "1",
      })
    );
    const label = createSvgEl("text", {
      x: margin.left - 8,
      y: py + 4,
      "text-anchor": "end",
      fill: "#64748b",
      "font-size": isCompact ? "10.5" : "11.5",
      direction: "ltr",
    });
    label.textContent = String(roundTo(yt, 1));
    gridGroup.appendChild(label);
  }

  for (const xt of xTicks) {
    const px = sx(xt);
    if (px < margin.left - 1 || px > margin.left + plotW + 1) continue;
    gridGroup.appendChild(
      createSvgEl("line", {
        x1: px,
        y1: margin.top,
        x2: px,
        y2: margin.top + plotH,
        stroke: "#f1f5f9",
        "stroke-width": "1",
      })
    );
    const label = createSvgEl("text", {
      x: px,
      y: margin.top + plotH + 18,
      "text-anchor": "middle",
      fill: "#64748b",
      "font-size": isCompact ? "10.5" : "11.5",
    });
    label.textContent = formatXAxisTick(xt, meta.xType, xSpan, lang);
    gridGroup.appendChild(label);
  }

  gridGroup.appendChild(
    createSvgEl("rect", {
      x: margin.left,
      y: margin.top,
      width: plotW,
      height: plotH,
      fill: "none",
      stroke: "#cbd5e1",
      "stroke-width": "1.2",
    })
  );

  const yUnitText = createSvgEl("text", {
    x: margin.left,
    y: margin.top - 9,
    "text-anchor": "start",
    fill: "#475569",
    "font-size": isCompact ? "11" : "12",
    "font-weight": "600",
    direction: "ltr",
  });
  yUnitText.textContent = meta.yUnit;
  gridGroup.appendChild(yUnitText);

  const xAxisTitle = createSvgEl("text", {
    x: margin.left + plotW / 2,
    y: vbHeight - 8,
    "text-anchor": "middle",
    fill: "#475569",
    "font-size": isCompact ? "11" : "12",
    "font-weight": "600",
  });
  xAxisTitle.textContent = meta.xType === "length_cm" ? (isEn ? "Length (cm)" : "الطول (cm)") : (isEn ? "Age (months / years)" : "العمر (بالأشهر / السنوات)");
  gridGroup.appendChild(xAxisTitle);

  svg.appendChild(gridGroup);

  // Clipped plot layers
  const plotArea = createSvgEl("g", { "clip-path": `url(#${clipId})` });

  // 1) Shaded percentile bands (3rd-97th outer, 25th-75th inner)
  const byStandard = new Map();
  for (const seg of refCurves) {
    if (!byStandard.has(seg.standard)) byStandard.set(seg.standard, new Map());
    byStandard.get(seg.standard).set(seg.percentile, seg.points);
  }

  for (const [, pMap] of byStandard.entries()) {
    if (pMap.has(3) && pMap.has(97)) {
      plotArea.appendChild(
        createSvgEl("path", {
          d: buildBandAreaD(pMap.get(3), pMap.get(97), sx, sy),
          fill: palette.bandOuter,
        })
      );
    }
    if (pMap.has(25) && pMap.has(75)) {
      plotArea.appendChild(
        createSvgEl("path", {
          d: buildBandAreaD(pMap.get(25), pMap.get(75), sx, sy),
          fill: palette.bandInner,
        })
      );
    }
  }

  // 2) Reference percentile lines + right-margin labels (evaluated cleanly at active viewport right edge)
  const labelsGroup = createSvgEl("g", { class: "cgt-percentile-labels" });
  const rightmostYByPct = new Map();

  for (const seg of refCurves) {
    const p = seg.percentile;
    let stroke = palette.lineMinor;
    let strokeWidth = "1.15";
    let dash = "4 3";

    if (p === 50) {
      stroke = palette.lineMedian;
      strokeWidth = "2.3";
      dash = null;
    } else if (p === 25 || p === 75) {
      stroke = palette.lineMid;
      strokeWidth = "1.3";
      dash = "5 3";
    } else if (chartType === CHART_TYPES.BMIFA && p === 85) {
      stroke = palette.lineWarn;
      strokeWidth = "1.65";
      dash = "5 3";
    } else if (chartType === CHART_TYPES.BMIFA && p === 95) {
      stroke = palette.lineHigh;
      strokeWidth = "1.75";
      dash = "5 3";
    } else if (p === 3 || p === 97) {
      stroke = palette.lineMid;
      strokeWidth = "1.4";
      dash = null;
    }

    plotArea.appendChild(
      createSvgEl("path", {
        d: buildSvgPathD(seg.points, sx, sy),
        fill: "none",
        stroke,
        "stroke-width": strokeWidth,
        "stroke-dasharray": dash,
      })
    );

    const segEndX = seg.points[seg.points.length - 1][0];
    const sampleX = Math.min(vp.maxX, segEndX);
    const sampleY = interpolateCurveY(seg.points, sampleX);
    const prev = rightmostYByPct.get(p);
    if (sampleY !== null && (!prev || sampleX >= prev.x)) {
      rightmostYByPct.set(p, { x: sampleX, y: sampleY });
    }
  }

  const labelEntries = Array.from(rightmostYByPct.entries())
    .map(([pct, pt]) => ({ pct, rawY: sy(pt.y) }))
    .filter((item) => item.rawY >= margin.top - 6 && item.rawY <= margin.top + plotH + 6)
    .sort((a, b) => a.rawY - b.rawY);

  const minLabelGap = isCompact ? 11.5 : 13;
  let lastPlacedY = -Infinity;
  for (const item of labelEntries) {
    let drawY = clamp(item.rawY, margin.top + 6, margin.top + plotH - 2);
    if (drawY - lastPlacedY < minLabelGap) drawY = lastPlacedY + minLabelGap;
    if (drawY > margin.top + plotH + 4) continue;
    lastPlacedY = drawY;

    const lbl = createSvgEl("text", {
      x: margin.left + plotW + 6,
      y: drawY + 3.5,
      "text-anchor": "start",
      fill:
        item.pct === 50
          ? palette.accentText
          : chartType === CHART_TYPES.BMIFA && item.pct === 95
            ? palette.lineHigh
            : chartType === CHART_TYPES.BMIFA && item.pct === 85
              ? palette.lineWarn
              : "#64748b",
      "font-size": item.pct === 50 ? (isCompact ? "10.5" : "11.5") : isCompact ? "9.5" : "10.5",
      "font-weight": item.pct === 50 ? "700" : "500",
      direction: "ltr",
    });
    lbl.textContent = `${item.pct}th`;
    labelsGroup.appendChild(lbl);
  }

  // 3) Vertical 24-month transition divider
  if (meta.showTransition24m && TRANSITION_AGE_MONTHS > vp.minX && TRANSITION_AGE_MONTHS < vp.maxX) {
    const tx = sx(TRANSITION_AGE_MONTHS);
    plotArea.appendChild(
      createSvgEl("line", {
        x1: tx,
        y1: margin.top,
        x2: tx,
        y2: margin.top + plotH,
        stroke: "#64748b",
        "stroke-width": "1.3",
        "stroke-dasharray": "4 4",
      })
    );
    const tLabel = createSvgEl("text", {
      x: tx + 4,
      y: margin.top + 14,
      "text-anchor": "start",
      fill: "#475569",
      "font-size": isCompact ? "9.5" : "10.5",
      "font-weight": "600",
      direction: "ltr",
    });
    tLabel.textContent = isEgyptView ? (isEn ? "24m (Recumbent | Standing)" : "24m (مستلقٍ | واقف)") : "WHO | CDC (24m)";
    plotArea.appendChild(tLabel);
  }

  // 4) Mid-Parental Target Height visual band (Height chart)
  if (showMphBand && mph && vp.maxX >= 180) {
    const yTop = sy(mph.max_cm);
    const yBot = sy(mph.min_cm);
    const yMid = sy(mph.target_cm);
    const bandStartX = Math.max(margin.left, sx(Math.min(vp.maxX - 18, 198)));
    const bandW = margin.left + plotW - bandStartX;

    plotArea.appendChild(
      createSvgEl("rect", {
        x: bandStartX,
        y: Math.min(yTop, yBot),
        width: Math.max(10, bandW),
        height: Math.abs(yBot - yTop),
        fill: "rgba(16, 185, 129, 0.16)",
        stroke: "#10b981",
        "stroke-width": "1",
        "stroke-dasharray": "3 2",
      })
    );
    plotArea.appendChild(
      createSvgEl("line", {
        x1: bandStartX,
        y1: yMid,
        x2: margin.left + plotW,
        y2: yMid,
        stroke: "#059669",
        "stroke-width": "1.8",
      })
    );
    const mphText = createSvgEl("text", {
      x: bandStartX - 4,
      y: yMid + 3,
      "text-anchor": "end",
      fill: "#047857",
      "font-size": isCompact ? "9.5" : "10.5",
      "font-weight": "700",
      direction: "ltr",
    });
    mphText.textContent = `MPH ${mph.target_cm}cm`;
    plotArea.appendChild(mphText);
  }

  // 5) Child Trajectory Polyline (drawn across all points so connecting lines enter/leave zoom edge cleanly)
  if (allChildPoints.length >= 2) {
    const childPathCoords = allChildPoints.map((p) => [p.x, p.y]);
    plotArea.appendChild(
      createSvgEl("path", {
        d: buildSvgPathD(childPathCoords, sx, sy),
        fill: "none",
        stroke: palette.childStroke,
        "stroke-width": "2.4",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      })
    );
  }

  svg.appendChild(plotArea);
  svg.appendChild(labelsGroup);

  // 6) Interactive Child Points & Tooltip
  const pointsGroup = createSvgEl("g", { class: "cgt-child-points" });
  const tooltipEl = document.createElement("div");
  tooltipEl.className = "cgt-chart-tooltip";
  tooltipEl.style.cssText =
    "display:none;position:absolute;z-index:20;max-width:270px;min-width:210px;" +
    "background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;" +
    `box-shadow:0 10px 25px rgba(15,23,42,0.14);pointer-events:auto;direction:${isEn ? "ltr" : "rtl"};text-align:${isEn ? "left" : "right"};`;

  let activeRing = null;
  let wasDragging = false;

  const hideTooltip = () => {
    tooltipEl.style.display = "none";
    if (activeRing) {
      activeRing.setAttribute("opacity", "0");
      activeRing = null;
    }
  };

  const showTooltipForPoint = (pt, cx, cy, ringEl) => {
    if (wasDragging) return;
    if (activeRing && activeRing !== ringEl) activeRing.setAttribute("opacity", "0");
    activeRing = ringEl;
    if (ringEl) ringEl.setAttribute("opacity", "1");

    tooltipEl.innerHTML = buildTooltipHtml(pt, meta, isEgyptView, lang, showClinicalDetails);
    tooltipEl.style.display = "block";

    const svgRect = svg.getBoundingClientRect();
    const wrapRect = wrapper.getBoundingClientRect();
    const scaleX = svgRect.width / vbWidth;
    const scaleY = svgRect.height / vbHeight;
    const pxX = cx * scaleX + (svgRect.left - wrapRect.left);
    const pxY = cy * scaleY + (svgRect.top - wrapRect.top);

    const tipW = tooltipEl.offsetWidth || 240;
    const tipH = tooltipEl.offsetHeight || 120;
    let left = clamp(pxX - tipW / 2, 6, Math.max(6, wrapRect.width - tipW - 6));
    let top = pxY - tipH - 14;
    if (top < 6) top = pxY + 16;

    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.top = `${Math.round(top)}px`;

    if (typeof config.onPointSelect === "function") config.onPointSelect(pt);
  };

  for (const pt of visibleChildPoints) {
    const cx = sx(pt.x);
    const cy = sy(pt.y);
    const fillCol = SEVERITY_COLORS[pt.severity] || SEVERITY_COLORS.normal;

    const pointG = createSvgEl("g", {
      style: "cursor:pointer;",
      tabindex: "0",
      role: "button",
      "aria-label": `${pt.date}: ${pt.y} ${meta.yUnit}`,
    });

    const halo = createSvgEl("circle", {
      cx, cy, r: isCompact ? "9" : "10",
      fill: "none", stroke: fillCol, "stroke-width": "2", opacity: "0",
    });

    const dot = createSvgEl("circle", {
      cx, cy, r: isCompact ? "5" : "5.5",
      fill: fillCol, stroke: "#ffffff", "stroke-width": "2",
    });

    let noteDot = null;
    if (pt.context_note) {
      noteDot = createSvgEl("circle", {
        cx: cx + 5.5, cy: cy - 5.5, r: "2.6",
        fill: "#0f172a", stroke: "#ffffff", "stroke-width": "1",
      });
    }

    const hitArea = createSvgEl("circle", { cx, cy, r: "14", fill: "transparent" });

    pointG.appendChild(halo);
    pointG.appendChild(dot);
    if (noteDot) pointG.appendChild(noteDot);
    pointG.appendChild(hitArea);

    const activate = (evt) => {
      evt.stopPropagation();
      showTooltipForPoint(pt, cx, cy, halo);
    };

    pointG.addEventListener("click", activate);
    pointG.addEventListener("mouseenter", () => {
      if (window.matchMedia && window.matchMedia("(hover: hover)").matches) {
        showTooltipForPoint(pt, cx, cy, halo);
      }
    });
    pointG.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter" || evt.key === " ") {
        evt.preventDefault();
        activate(evt);
      } else if (evt.key === "Escape") {
        hideTooltip();
      }
    });

    pointsGroup.appendChild(pointG);
  }

  svg.appendChild(pointsGroup);

  if (visibleChildPoints.length === 0) {
    const emptyText = createSvgEl("text", {
      x: margin.left + plotW / 2,
      y: margin.top + plotH / 2,
      "text-anchor": "middle",
      fill: "#64748b",
      "font-size": isCompact ? "12" : "14",
      "font-weight": "600",
    });
    emptyText.textContent = isEn ? "No measurements recorded in this range yet" : "لا توجد قياسات مسجّلة في هذا النطاق بعد";
    svg.appendChild(emptyText);
  }

  // -------------------------------------------------------------------------
  // Interactive Zoom & Pan Gestures (Wheel, Mouse Drag, Touch Drag, Pinch)
  // -------------------------------------------------------------------------
  const applyViewportUpdate = (nextVp) => {
    const clamped = clampViewport(nextVp, baseBounds);
    const updated = renderGrowthChart(containerEl, {
      ...config,
      chartType,
      chartStandardView: viewMode,
      zoomRange: baseX.preset === "custom" ? [baseX.minX, baseX.maxX] : config.zoomRange ?? "auto",
      viewport: clamped,
      isFullscreen,
    });
    if (typeof config.onZoomChange === "function") {
      config.onZoomChange(updated.zoomScale);
    }
    return updated;
  };

  const zoomAroundFraction = (factor, fx = 0.5, fy = 0.5) => {
    const curSpanX = vp.maxX - vp.minX;
    const curSpanY = vp.maxY - vp.minY;
    const anchorX = vp.minX + fx * curSpanX;
    const anchorY = vp.maxY - fy * curSpanY; // fy=0 is top (maxY), fy=1 is bottom (minY)
    const newSpanX = curSpanX / factor;
    const newSpanY = curSpanY / factor;
    applyViewportUpdate({
      minX: anchorX - fx * newSpanX,
      maxX: anchorX + (1 - fx) * newSpanX,
      minY: anchorY - (1 - fy) * newSpanY,
      maxY: anchorY + fy * newSpanY,
    });
  };

  // Mouse Wheel Zoom (Active directly in Fullscreen, or with Ctrl+Wheel in inline mode)
  svg.addEventListener(
    "wheel",
    (evt) => {
      if (!isFullscreen && !evt.ctrlKey) return;
      evt.preventDefault();
      hideTooltip();
      const rect = svg.getBoundingClientRect();
      const px = ((evt.clientX - rect.left) / rect.width) * vbWidth;
      const py = ((evt.clientY - rect.top) / rect.height) * vbHeight;
      const fx = clamp((px - margin.left) / plotW, 0, 1);
      const fy = clamp((py - margin.top) / plotH, 0, 1);
      const factor = evt.deltaY < 0 ? 1.25 : 1 / 1.25;
      zoomAroundFraction(factor, fx, fy);
    },
    { passive: false }
  );

  // Mouse Drag-to-Pan when zoomed > 1x
  let dragStart = null;
  svg.addEventListener("mousedown", (evt) => {
    if (!isZoomed || evt.button !== 0) return;
    wasDragging = false;
    dragStart = { clientX: evt.clientX, clientY: evt.clientY, vp: { ...vp } };
    svg.style.cursor = "grabbing";
  });

  const onMouseMove = (evt) => {
    if (!dragStart) return;
    const dxPx = evt.clientX - dragStart.clientX;
    const dyPx = evt.clientY - dragStart.clientY;
    if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) {
      wasDragging = true;
      hideTooltip();
    }
  };

  const onMouseUp = (evt) => {
    if (!dragStart) return;
    const rect = svg.getBoundingClientRect();
    const dxPx = evt.clientX - dragStart.clientX;
    const dyPx = evt.clientY - dragStart.clientY;
    const startVp = dragStart.vp;
    dragStart = null;
    svg.style.cursor = isZoomed ? "grab" : "default";

    if (Math.abs(dxPx) > 5 || Math.abs(dyPx) > 5) {
      const plotScreenW = (plotW / vbWidth) * rect.width;
      const plotScreenH = (plotH / vbHeight) * rect.height;
      const dxData = -(dxPx / Math.max(1, plotScreenW)) * (startVp.maxX - startVp.minX);
      const dyData = (dyPx / Math.max(1, plotScreenH)) * (startVp.maxY - startVp.minY);
      applyViewportUpdate({
        minX: startVp.minX + dxData,
        maxX: startVp.maxX + dxData,
        minY: startVp.minY + dyData,
        maxY: startVp.maxY + dyData,
      });
    }
  };

  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);

  // Touch Gestures: 2-finger Pinch-to-Zoom + 1-finger Pan when zoomed > 1x
  let touchState = null;
  const getTouchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  svg.addEventListener(
    "touchstart",
    (evt) => {
      if (evt.touches.length === 2) {
        evt.preventDefault();
        hideTooltip();
        wasDragging = true;
        const [t1, t2] = evt.touches;
        touchState = {
          mode: "pinch",
          dist: Math.max(10, getTouchDist(t1, t2)),
          midX: (t1.clientX + t2.clientX) / 2,
          midY: (t1.clientY + t2.clientY) / 2,
          vp: { ...vp },
        };
      } else if (evt.touches.length === 1 && isZoomed) {
        wasDragging = false;
        touchState = {
          mode: "pan",
          clientX: evt.touches[0].clientX,
          clientY: evt.touches[0].clientY,
          vp: { ...vp },
        };
      }
    },
    { passive: false }
  );

  svg.addEventListener(
    "touchmove",
    (evt) => {
      if (!touchState) return;
      if (touchState.mode === "pinch" && evt.touches.length === 2) {
        evt.preventDefault();
        touchState.lastDist = Math.max(10, getTouchDist(evt.touches[0], evt.touches[1]));
      } else if (touchState.mode === "pan" && evt.touches.length === 1) {
        const dx = evt.touches[0].clientX - touchState.clientX;
        const dy = evt.touches[0].clientY - touchState.clientY;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
          evt.preventDefault();
          wasDragging = true;
          touchState.lastX = evt.touches[0].clientX;
          touchState.lastY = evt.touches[0].clientY;
        }
      }
    },
    { passive: false }
  );

  svg.addEventListener("touchend", () => {
    if (!touchState) return;
    const st = touchState;
    touchState = null;
    const rect = svg.getBoundingClientRect();

    if (st.mode === "pinch" && st.lastDist) {
      const ratio = clamp(st.lastDist / st.dist, 0.4, 2.5);
      if (Math.abs(ratio - 1) > 0.05) {
        const px = ((st.midX - rect.left) / rect.width) * vbWidth;
        const py = ((st.midY - rect.top) / rect.height) * vbHeight;
        const fx = clamp((px - margin.left) / plotW, 0, 1);
        const fy = clamp((py - margin.top) / plotH, 0, 1);
        zoomAroundFraction(ratio, fx, fy);
      }
    } else if (st.mode === "pan" && st.lastX !== undefined) {
      const dxPx = st.lastX - st.clientX;
      const dyPx = st.lastY - st.clientY;
      const plotScreenW = (plotW / vbWidth) * rect.width;
      const plotScreenH = (plotH / vbHeight) * rect.height;
      const dxData = -(dxPx / Math.max(1, plotScreenW)) * (st.vp.maxX - st.vp.minX);
      const dyData = (dyPx / Math.max(1, plotScreenH)) * (st.vp.maxY - st.vp.minY);
      applyViewportUpdate({
        minX: st.vp.minX + dxData,
        maxX: st.vp.maxX + dxData,
        minY: st.vp.minY + dyData,
        maxY: st.vp.maxY + dyData,
      });
    }
  });

  // Clean up previous global mouse listeners if container re-renders
  const prevInst = _chartInstances.get(containerEl);
  if (prevInst && typeof prevInst.cleanup === "function") {
    prevInst.cleanup();
  }

  svg.addEventListener("click", () => {
    if (!wasDragging) hideTooltip();
    wasDragging = false;
  });

  wrapper.appendChild(svg);
  wrapper.appendChild(tooltipEl);
  containerEl.appendChild(wrapper);

  const state = {
    containerEl,
    config: {
      ...config,
      chartType,
      chartStandardView: viewMode,
      showEgyptianOverlay: isEgyptView,
      zoomRange: baseX.preset === "custom" ? [baseX.minX, baseX.maxX] : config.zoomRange ?? "auto",
      viewport: vp,
      isFullscreen,
    },
    baseBounds,
    viewport: vp,
    zoomScale,
    viewMode,
    lang,
    meta,
    svg,
    vbWidth,
    vbHeight,
    visiblePointsCount: visibleChildPoints.length,
    egyptChartDrawn: isEgyptView && refCurves.length > 0,
    cleanup: () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    },
  };

  _chartInstances.set(containerEl, state);
  _lastActiveContainer = containerEl;

  return {
    containerEl,
    chartType,
    viewMode,
    zoom: { minX: vp.minX, maxX: vp.maxX, preset: baseX.preset },
    zoomScale,
    isZoomed,
    visiblePointsCount: visibleChildPoints.length,
    egyptChartDrawn: state.egyptChartDrawn,
    setZoomWindow: (nextRange) => setZoomWindow(nextRange, containerEl),
    zoomIn: (factor) => zoomIn(factor, containerEl),
    zoomOut: (factor) => zoomOut(factor, containerEl),
    resetZoom: () => resetZoom(containerEl),
    setChartViewMode: (mode) => setChartViewMode(mode, containerEl),
    toggleEgyptianOverlay: (enabled) => toggleEgyptianOverlay(enabled, containerEl),
    exportChartAsPNG: (metaOverride) => exportChartAsPNG(containerEl, metaOverride),
    hideTooltip,
  };
}

// ---------------------------------------------------------------------------
// Public Interactive Zoom / Pan / View-Switch Controls
// ---------------------------------------------------------------------------

export function setZoomWindow(range, containerEl = null) {
  const target = containerEl || _lastActiveContainer;
  if (!target || !_chartInstances.has(target)) return null;
  const state = _chartInstances.get(target);
  return renderGrowthChart(target, {
    ...state.config,
    zoomRange: range,
    viewport: null, // Reset interactive zoom cleanly when changing preset window
  });
}

export function zoomIn(factor = 1.35, containerEl = null) {
  const target = containerEl || _lastActiveContainer;
  if (!target || !_chartInstances.has(target)) return null;
  const state = _chartInstances.get(target);
  const { viewport: vp, baseBounds } = state;
  const cx = (vp.minX + vp.maxX) / 2;
  const cy = (vp.minY + vp.maxY) / 2;
  const newHalfX = (vp.maxX - vp.minX) / (2 * factor);
  const newHalfY = (vp.maxY - vp.minY) / (2 * factor);
  const nextVp = clampViewport(
    { minX: cx - newHalfX, maxX: cx + newHalfX, minY: cy - newHalfY, maxY: cy + newHalfY },
    baseBounds
  );
  const ctrl = renderGrowthChart(target, { ...state.config, viewport: nextVp });
  if (typeof state.config.onZoomChange === "function") state.config.onZoomChange(ctrl.zoomScale);
  return ctrl;
}

export function zoomOut(factor = 1.35, containerEl = null) {
  return zoomIn(1 / factor, containerEl);
}

export function resetZoom(containerEl = null) {
  const target = containerEl || _lastActiveContainer;
  if (!target || !_chartInstances.has(target)) return null;
  const state = _chartInstances.get(target);
  const ctrl = renderGrowthChart(target, { ...state.config, viewport: null });
  if (typeof state.config.onZoomChange === "function") state.config.onZoomChange(1);
  return ctrl;
}

export async function setChartViewMode(mode, containerEl = null) {
  const target = containerEl || _lastActiveContainer;
  if (!target || !_chartInstances.has(target)) return null;
  const state = _chartInstances.get(target);
  const nextMode = mode === CHART_VIEW_MODES.EGYPT ? CHART_VIEW_MODES.EGYPT : CHART_VIEW_MODES.WHO_CDC;

  let overlayData = state.config.egyptOverlayData || _egyptOverlayCache;
  if (nextMode === CHART_VIEW_MODES.EGYPT && !overlayData) {
    overlayData = await loadEgyptianOverlay();
  }

  return renderGrowthChart(target, {
    ...state.config,
    chartStandardView: nextMode,
    showEgyptianOverlay: nextMode === CHART_VIEW_MODES.EGYPT,
    egyptOverlayData: overlayData,
    viewport: null,
  });
}

// Backward-compatible wrapper
export async function toggleEgyptianOverlay(enabled, containerEl = null) {
  return setChartViewMode(enabled ? CHART_VIEW_MODES.EGYPT : CHART_VIEW_MODES.WHO_CDC, containerEl);
}

// ---------------------------------------------------------------------------
// High-DPI PNG Export (Rebranded: نمو آدم — Adam Growth Monitor)
// ---------------------------------------------------------------------------

function getPublicSiteCaption() {
  try {
    if (typeof location !== "undefined" && location.protocol === "https:") {
      const host = location.host || "";
      if (host && !host.includes("localhost") && !host.includes("127.0.0.1")) {
        const cleanPath = (location.pathname || "/").replace(/\/index\.html$/i, "").replace(/\/$/, "");
        return `${host}${cleanPath}`;
      }
    }
  } catch {
    // ignore
  }
  return "";
}

export async function exportChartAsPNG(containerEl, metaOverride = {}) {
  const target = containerEl || _lastActiveContainer;
  if (!target || !_chartInstances.has(target)) {
    throw new Error("لا يوجد منحنى مرسوم داخل الحاوية المحددة لتصديره كصورة.");
  }

  const state = _chartInstances.get(target);
  const { svg, vbWidth, vbHeight, meta, config, viewMode } = state;
  const isEgyptView = viewMode === CHART_VIEW_MODES.EGYPT;
  const child = config.analysis?.child || {};
  const childName = metaOverride.childName || child.name || "الطفل";
  const latestDate =
    metaOverride.latestDate ||
    config.analysis?.latest_point?.date ||
    new Date().toISOString().slice(0, 10);
  const scale = Number.isFinite(metaOverride.scale) ? clamp(metaOverride.scale, 1, 3) : 2;

  const clonedSvg = svg.cloneNode(true);
  clonedSvg.setAttribute("xmlns", SVG_NS);
  clonedSvg.setAttribute("width", String(vbWidth));
  clonedSvg.setAttribute("height", String(vbHeight));

  const serializer = new XMLSerializer();
  const svgMarkup = serializer.serializeToString(clonedSvg);
  const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("تعذر تحويل الرسم المتجه إلى صورة PNG."));
      image.src = svgUrl;
    });

    const headerHeight = isEgyptView ? 82 : 66;
    const footerHeight = 28;
    const padX = 20;
    const totalW = vbWidth + padX * 2;
    const totalH = vbHeight + headerHeight + footerHeight;

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(totalW * scale);
    canvas.height = Math.round(totalH * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("تعذر تهيئة Canvas لتصدير صورة المنحنى.");

    ctx.scale(scale, scale);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, totalW, totalH);

    const exportLang = metaOverride.lang || state.lang || getLanguage();
    const isEnExport = exportLang === "en";
    const anchorX = isEnExport ? padX : totalW - padX;

    ctx.direction = isEnExport ? "ltr" : "rtl";
    ctx.textAlign = isEnExport ? "left" : "right";
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 18px system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif";
    ctx.fillText(`${isEnExport ? meta.titleEn : meta.titleAr} — ${childName}`, anchorX, 30);

    ctx.fillStyle = "#475569";
    ctx.font = "500 12.5px system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif";
    const sexLabel = isEnExport
      ? (child.sex === "female" ? "Female" : "Male")
      : (child.sex === "female" ? "أنثى" : "ذكر");
    const subLine = isEgyptView
      ? (isEnExport ? meta.subtitleEgyptEn : meta.subtitleEgypt)
      : meta.subtitleWho;
    ctx.fillText(
      isEnExport
        ? `Sex: ${sexLabel}  •  Latest: ${latestDate}  •  ${subLine}`
        : `الجنس: ${sexLabel}  •  آخر قياس: ${latestDate}  •  ${subLine}`,
      anchorX,
      52
    );

    if (isEgyptView) {
      ctx.fillStyle = "#b45309";
      ctx.font = "600 11.5px system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif";
      ctx.fillText(
        isEnExport
          ? "Standalone Egyptian 7-Line Visual Reference — Percentiles & Alerts remain strictly WHO/CDC"
          : "عرض بصري مستقل للمنحنى المصري (7 خطوط مئوية) — الحسابات والتنبيهات وفق WHO/CDC فقط",
        anchorX,
        72
      );
    }

    ctx.drawImage(img, padX, headerHeight, vbWidth, vbHeight);

    const siteCap = getPublicSiteCaption();
    const siteSuffix = siteCap ? ` • ${siteCap}` : "";
    ctx.fillStyle = "#64748b";
    ctx.font = "600 11px system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif";
    ctx.fillText(
      isEnExport
        ? `Adam Growth — by Dr. Ali Hegazy${siteSuffix} • Family tracking aid; not a medical diagnosis`
        : `Adam Growth — تطوير د. علي حجازي (Dr. Ali Hegazy)${siteSuffix} • للمتابعة الأسرية ولا يغني عن الطبيب`,
      anchorX,
      totalH - 10
    );

    const dataUrl = canvas.toDataURL("image/png");
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("فشل إنشاء ملف PNG."))), "image/png");
    });

    const safeName = String(childName).replace(/[^\w\u0600-\u06FF-]+/g, "_");
    const modeTag = isEgyptView ? "eg" : "who_cdc";
    const filename = `adam_growth_${config.chartType}_${modeTag}_${safeName}_${latestDate}.png`;

    return { blob, dataUrl, filename, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

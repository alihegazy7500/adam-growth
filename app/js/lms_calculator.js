/**
 * Task 5: Stateless LMS Calculator Engine (WHO 2006 0-24m / HCFA 0-60m + CDC 2000 2-18y)
 * File: app/js/lms_calculator.js
 *
 * Pure mathematical anthropometric engine:
 *  - Loads and caches official WHO and CDC LMS tables ONLY (strictly isolated from Egyptian overlay)
 *  - Binary-search linear interpolation of (L, M, S) parameters
 *  - Official Box-Cox LMS Z-score calculation with L == 0 natural-log handling
 *  - Official WHO 2006 SD23 extrapolation for extreme values (|Z| > 3) on WHO standards
 *  - Accurate Normal CDF (Z -> Percentile) and Inverse Normal CDF (Percentile -> Z)
 *  - Automatic standard switching:
 *      * age < 24.0 months  -> WHO_2006 (wfa, lfa, wfl)
 *      * 24.0 <= age <= 216 -> CDC_2000 (wfa, hfa, bmifa)
 *      * 0 <= age <= 60.0   -> WHO_0_60M (hcfa)
 *  - Graceful partial-measurement handling (never produces NaN or Infinity)
 *
 * Pure ES6 Module — Zero external dependencies.
 */

import { computeAges } from "./age_and_target_engine.js";

export const TRANSITION_AGE_MONTHS = 24.0;
export const WHO_HCFA_MAX_MONTHS = 60.0;
export const CDC_MAX_AGE_MONTHS = 216.0;
export const WHO_WFL_MIN_CM = 45.0;
export const WHO_WFL_MAX_CM = 110.0;

const L_EPSILON = 1e-8;
const RANGE_EPSILON = 1e-6;

let _cachedTables = null;
let _loadingPromise = null;

/**
 * Round a finite number to N decimal places.
 * @param {number} value
 * @param {number} [decimals=2]
 * @returns {number}
 */
function roundTo(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Validate positive finite numeric input.
 * @param {unknown} val
 * @returns {number|null}
 */
function parsePositiveFinite(val) {
  if (val === null || val === undefined || val === "") {
    return null;
  }
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return num;
}

/**
 * Resolve default relative URLs for WHO and CDC JSON files relative to this module,
 * ensuring compatibility across localhost, GitHub Pages subpaths, and Capacitor WebView.
 * @returns {{ whoUrl: string, cdcUrl: string }}
 */
function getDefaultDataUrls() {
  return {
    whoUrl: new URL("../data/who_lms_0_24m.json", import.meta.url).href,
    cdcUrl: new URL("../data/cdc_lms_2_18y.json", import.meta.url).href,
  };
}

/**
 * Validate minimal structural integrity of loaded WHO and CDC LMS payloads.
 * @param {Object} who
 * @param {Object} cdc
 */
function assertValidReferencePayloads(who, cdc) {
  if (!who || typeof who !== "object" || !who.tables) {
    throw new Error("ملف جداول WHO المرجعي غير صالح أو تالف.");
  }
  if (!cdc || typeof cdc !== "object" || !cdc.tables) {
    throw new Error("ملف جداول CDC المرجعي غير صالح أو تالف.");
  }
  for (const metric of ["wfa", "lfa", "wfl", "hcfa"]) {
    if (!who.tables[metric]?.male?.length || !who.tables[metric]?.female?.length) {
      throw new Error(`جدول WHO المرجعي ناقص للمؤشر: ${metric}`);
    }
  }
  for (const metric of ["wfa", "hfa", "bmifa"]) {
    if (!cdc.tables[metric]?.male?.length || !cdc.tables[metric]?.female?.length) {
      throw new Error(`جدول CDC المرجعي ناقص للمؤشر: ${metric}`);
    }
  }
}

/**
 * Inject pre-loaded WHO and CDC LMS tables directly into memory (useful for unit tests
 * or offline preloaded bundles without calling fetch).
 *
 * @param {Object} whoPayload
 * @param {Object} cdcPayload
 * @returns {{ who: Object, cdc: Object }}
 */
export function setReferenceTables(whoPayload, cdcPayload) {
  assertValidReferencePayloads(whoPayload, cdcPayload);
  _cachedTables = { who: whoPayload, cdc: cdcPayload };
  _loadingPromise = null;
  return _cachedTables;
}

/**
 * Return cached reference tables if loaded, or null otherwise.
 * @returns {{ who: Object, cdc: Object }|null}
 */
export function getReferenceTables() {
  return _cachedTables;
}

/**
 * Clear in-memory reference table cache.
 */
export function clearReferenceTablesCache() {
  _cachedTables = null;
  _loadingPromise = null;
}

/**
 * Load and cache official WHO (0-24m / HCFA 0-60m) and CDC 2000 (2-18y) LMS JSON files.
 * Deduplicates concurrent calls via a shared in-flight promise.
 *
 * @param {Object} [options]
 * @param {string} [options.whoUrl]
 * @param {string} [options.cdcUrl]
 * @param {boolean} [options.forceReload=false]
 * @returns {Promise<{ who: Object, cdc: Object }>}
 */
export async function loadReferenceTables(options = {}) {
  const { whoUrl: defaultWhoUrl, cdcUrl: defaultCdcUrl } = getDefaultDataUrls();
  const whoUrl = options.whoUrl || defaultWhoUrl;
  const cdcUrl = options.cdcUrl || defaultCdcUrl;
  const forceReload = Boolean(options.forceReload);

  if (!forceReload && _cachedTables) {
    return _cachedTables;
  }
  if (!forceReload && _loadingPromise) {
    return _loadingPromise;
  }

  _loadingPromise = (async () => {
    const [whoResp, cdcResp] = await Promise.all([
      fetch(whoUrl, { cache: "no-cache" }),
      fetch(cdcUrl, { cache: "no-cache" }),
    ]);

    if (!whoResp.ok) {
      throw new Error(`تعذر تحميل جداول WHO (${whoResp.status}): ${whoUrl}`);
    }
    if (!cdcResp.ok) {
      throw new Error(`تعذر تحميل جداول CDC (${cdcResp.status}): ${cdcUrl}`);
    }

    const [whoData, cdcData] = await Promise.all([whoResp.json(), cdcResp.json()]);
    assertValidReferencePayloads(whoData, cdcData);
    _cachedTables = { who: whoData, cdc: cdcData };
    return _cachedTables;
  })();

  try {
    return await _loadingPromise;
  } finally {
    _loadingPromise = null;
  }
}

/**
 * Linearly interpolate (L, M, S) at a target x value from a sorted LMS array:
 *   table = [ [x, L, M, S], ... ] sorted strictly ascending by x.
 *
 * Returns null safely if table is empty or x is outside [minX, maxX].
 *
 * @param {Array<[number, number, number, number]>} table
 * @param {number} x
 * @returns {{ x: number, L: number, M: number, S: number }|null}
 */
export function interpolateLMS(table, x) {
  if (!Array.isArray(table) || table.length === 0 || !Number.isFinite(x)) {
    return null;
  }

  const first = table[0];
  const last = table[table.length - 1];
  const minX = first[0];
  const maxX = last[0];

  if (x < minX - RANGE_EPSILON || x > maxX + RANGE_EPSILON) {
    return null;
  }

  if (x <= minX + RANGE_EPSILON) {
    return { x: minX, L: first[1], M: first[2], S: first[3] };
  }
  if (x >= maxX - RANGE_EPSILON) {
    return { x: maxX, L: last[1], M: last[2], S: last[3] };
  }

  // Binary search for bounding interval [lo, hi] such that table[lo][0] <= x <= table[hi][0]
  let lo = 0;
  let hi = table.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (table[mid][0] <= x) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const [x0, l0, m0, s0] = table[lo];
  const [x1, l1, m1, s1] = table[hi];

  if (Math.abs(x1 - x0) <= 1e-12) {
    return { x, L: l0, M: m0, S: s0 };
  }

  const ratio = (x - x0) / (x1 - x0);
  const L = l0 + ratio * (l1 - l0);
  const M = m0 + ratio * (m1 - m0);
  const S = s0 + ratio * (s1 - s0);

  if (!Number.isFinite(L) || !Number.isFinite(M) || !Number.isFinite(S) || M <= 0 || S <= 0) {
    return null;
  }

  return { x, L, M, S };
}

/**
 * Compute measurement value corresponding to a given Z-score under Box-Cox LMS.
 * Used both internally for WHO SD23 boundaries and externally by the Chart Renderer
 * to draw smooth percentile reference curves directly from LMS tables.
 *
 * @param {number} z
 * @param {number} L
 * @param {number} M
 * @param {number} S
 * @param {boolean} [useWhoSd23=false]
 * @returns {number|null}
 */
export function valueFromZScore(z, L, M, S, useWhoSd23 = false) {
  if (
    !Number.isFinite(z) ||
    !Number.isFinite(L) ||
    !Number.isFinite(M) ||
    !Number.isFinite(S) ||
    M <= 0 ||
    S <= 0
  ) {
    return null;
  }

  const rawVal = (zTarget) => {
    if (Math.abs(L) < L_EPSILON) {
      return M * Math.exp(S * zTarget);
    }
    const base = 1 + L * S * zTarget;
    if (base <= 0) {
      return null;
    }
    return M * Math.pow(base, 1 / L);
  };

  if (useWhoSd23 && Math.abs(z) > 3) {
    if (z > 3) {
      const sd3pos = rawVal(3);
      const sd2pos = rawVal(2);
      if (sd3pos === null || sd2pos === null) return null;
      const sd23pos = sd3pos - sd2pos;
      return sd3pos + (z - 3) * sd23pos;
    }
    const sd3neg = rawVal(-3);
    const sd2neg = rawVal(-2);
    if (sd3neg === null || sd2neg === null) return null;
    const sd23neg = sd2neg - sd3neg;
    const val = sd3neg + (z + 3) * sd23neg;
    return val > 0 ? val : null;
  }

  const val = rawVal(z);
  return val !== null && Number.isFinite(val) && val > 0 ? val : null;
}

/**
 * Compute exact Z-score from a measurement value and (L, M, S) parameters.
 * Implements:
 *  - Box-Cox LMS formula: Z = ((value / M)^L - 1) / (L * S), or ln(value / M) / S when L == 0
 *  - Official WHO 2006 SD23 restricted extrapolation when useWhoSd23 === true and |Z| > 3
 *
 * Returns null safely if any parameter is invalid or non-positive.
 *
 * @param {number} value
 * @param {number} L
 * @param {number} M
 * @param {number} S
 * @param {boolean} [useWhoSd23=false]
 * @returns {number|null}
 */
export function computeZScore(value, L, M, S, useWhoSd23 = false) {
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    !Number.isFinite(L) ||
    !Number.isFinite(M) ||
    M <= 0 ||
    !Number.isFinite(S) ||
    S <= 0
  ) {
    return null;
  }

  let zInd;
  if (Math.abs(L) < L_EPSILON) {
    zInd = Math.log(value / M) / S;
  } else {
    zInd = (Math.pow(value / M, L) - 1) / (L * S);
  }

  if (!Number.isFinite(zInd)) {
    return null;
  }

  if (!useWhoSd23 || Math.abs(zInd) <= 3) {
    return zInd;
  }

  // Official WHO 2006 SD23 linear tail adjustment for |Z| > 3
  if (zInd > 3) {
    const sd3pos = valueFromZScore(3, L, M, S, false);
    const sd2pos = valueFromZScore(2, L, M, S, false);
    if (sd3pos === null || sd2pos === null || sd3pos <= sd2pos) {
      return zInd;
    }
    const sd23pos = sd3pos - sd2pos;
    return 3 + (value - sd3pos) / sd23pos;
  }

  const sd3neg = valueFromZScore(-3, L, M, S, false);
  const sd2neg = valueFromZScore(-2, L, M, S, false);
  if (sd3neg === null || sd2neg === null || sd2neg <= sd3neg) {
    return zInd;
  }
  const sd23neg = sd2neg - sd3neg;
  return -3 + (value - sd3neg) / sd23neg;
}

/**
 * Error function erf(x) via Abramowitz & Stegun formula 7.1.26 (max error <= 1.5e-7).
 * @param {number} x
 * @returns {number}
 */
function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

/**
 * Convert a Z-score to a Percentile in [0, 100] using the Standard Normal CDF.
 * Returns null safely if z is not finite.
 *
 * @param {number} z
 * @returns {number|null}
 */
export function zToPercentile(z) {
  if (!Number.isFinite(z)) {
    return null;
  }
  const cdf = 0.5 * (1 + erf(z / Math.SQRT2));
  const clamped = Math.min(1, Math.max(0, cdf));
  return clamped * 100;
}

/**
 * Convert a Percentile in (0, 100) to its corresponding Z-score (Acklam's rational approximation).
 * Useful for generating exact reference percentile curves (3rd, 10th, 25th, 50th, 75th, 85th, 90th, 95th, 97th).
 *
 * @param {number} percentile
 * @returns {number|null}
 */
export function percentileToZ(percentile) {
  if (!Number.isFinite(percentile) || percentile <= 0 || percentile >= 100) {
    return null;
  }
  const p = percentile / 100;

  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return (
    -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

/**
 * Compute BMI (kg/m^2) safely from weight (kg) and height (cm).
 * @param {number|null|undefined} weightKg
 * @param {number|null|undefined} heightCm
 * @returns {number|null}
 */
export function computeBMI(weightKg, heightCm) {
  const w = parsePositiveFinite(weightKg);
  const h = parsePositiveFinite(heightCm);
  if (w === null || h === null) {
    return null;
  }
  const heightM = h / 100;
  const bmi = w / (heightM * heightM);
  return Number.isFinite(bmi) ? bmi : null;
}

/**
 * Evaluate a single anthropometric metric against an LMS series.
 * @param {number} value
 * @param {number} xTarget
 * @param {Array<[number, number, number, number]>} series
 * @param {string} standardLabel
 * @param {boolean} useWhoSd23
 * @param {number} [valueDecimals=2]
 * @returns {Object}
 */
function evaluateSingleMetric(value, xTarget, series, standardLabel, useWhoSd23, valueDecimals = 2) {
  const roundedValue = roundTo(value, valueDecimals);
  const lms = interpolateLMS(series, xTarget);
  if (!lms) {
    return {
      value: roundedValue,
      z_score: null,
      percentile: null,
      standard: standardLabel,
      out_of_range: true,
    };
  }

  const zRaw = computeZScore(value, lms.L, lms.M, lms.S, useWhoSd23);
  if (zRaw === null || !Number.isFinite(zRaw)) {
    return {
      value: roundedValue,
      z_score: null,
      percentile: null,
      standard: standardLabel,
      out_of_range: true,
    };
  }

  const pRaw = zToPercentile(zRaw);
  return {
    value: roundedValue,
    z_score: roundTo(zRaw, 3),
    percentile: pRaw !== null ? roundTo(pRaw, 2) : null,
    standard: standardLabel,
    out_of_range: false,
  };
}

/**
 * Evaluate a child's measurement record deterministically against WHO (0-24m / HCFA 0-60m)
 * and CDC 2000 (24-216m) LMS tables.
 *
 * Requires reference tables to be loaded first via loadReferenceTables() or setReferenceTables(),
 * OR passed explicitly via the optional 4th parameter `tablesOverride`.
 *
 * @param {Object} child - ChildProfile ({ sex, birth_date, gestational_age_weeks })
 * @param {Object} record - MeasurementRecord ({ id, date, weight_kg, length_height_cm, head_circumference_cm })
 * @param {Object|null} [ageResult=null] - Precomputed result from computeAges()
 * @param {{ who: Object, cdc: Object }|null} [tablesOverride=null]
 * @returns {Object}
 */
export function evaluateMeasurement(child, record, ageResult = null, tablesOverride = null) {
  const tables = tablesOverride || _cachedTables;
  if (!tables || !tables.who || !tables.cdc) {
    throw new Error(
      "الجداول المرجعية WHO/CDC غير محمّلة بعد. يجب استدعاء loadReferenceTables() أولاً."
    );
  }

  if (!child || (child.sex !== "male" && child.sex !== "female")) {
    throw new Error("بيانات جنس الطفل غير صالحة لحساب LMS.");
  }
  if (!record || typeof record !== "object") {
    throw new Error("سجل القياس غير صالح.");
  }

  const age =
    ageResult ||
    computeAges(child.birth_date, record.date, child.gestational_age_weeks);

  if (!age || !age.is_valid || age.effective_months === null) {
    return {
      measurement_id: record.id || null,
      date: record.date || null,
      is_valid: false,
      error_code: (age && age.error_code) || "INVALID_AGE",
      age_months_chronological: null,
      age_months_effective: null,
      corrected_age_applied: false,
      reference_standard: null,
      metrics: {
        wfa: null,
        lfa: null,
        hfa: null,
        wfl: null,
        bmifa: null,
        hcfa: null,
      },
    };
  }

  const sex = child.sex;
  const effMonths = age.effective_months;
  const isUnder24m = effMonths < TRANSITION_AGE_MONTHS;
  const isWithin18y = effMonths <= CDC_MAX_AGE_MONTHS;
  const primaryStandard = isUnder24m ? "WHO_2006" : isWithin18y ? "CDC_2000" : "OUT_OF_RANGE";

  const weightKg = parsePositiveFinite(record.weight_kg);
  const lengthHeightCm = parsePositiveFinite(record.length_height_cm);
  const hcCm = parsePositiveFinite(record.head_circumference_cm);

  const metrics = {
    wfa: null,
    lfa: null,
    hfa: null,
    wfl: null,
    bmifa: null,
    hcfa: null,
  };

  if (isUnder24m) {
    // WHO 2006 (0 to <24 months): WFA, LFA, WFL with WHO SD23 tail adjustment
    if (weightKg !== null) {
      metrics.wfa = evaluateSingleMetric(
        weightKg,
        effMonths,
        tables.who.tables.wfa[sex],
        "WHO_2006",
        true,
        3
      );
    }
    if (lengthHeightCm !== null) {
      metrics.lfa = evaluateSingleMetric(
        lengthHeightCm,
        effMonths,
        tables.who.tables.lfa[sex],
        "WHO_2006",
        true,
        2
      );
    }
    if (weightKg !== null && lengthHeightCm !== null) {
      if (lengthHeightCm >= WHO_WFL_MIN_CM - RANGE_EPSILON && lengthHeightCm <= WHO_WFL_MAX_CM + RANGE_EPSILON) {
        metrics.wfl = evaluateSingleMetric(
          weightKg,
          lengthHeightCm,
          tables.who.tables.wfl[sex],
          "WHO_2006",
          true,
          3
        );
      } else {
        metrics.wfl = {
          value: roundTo(weightKg, 3),
          length_cm: roundTo(lengthHeightCm, 2),
          z_score: null,
          percentile: null,
          standard: "WHO_2006",
          out_of_range: true,
        };
      }
    }
  } else if (isWithin18y) {
    // CDC 2000 (24 to 216 months): WFA, HFA, BMIFA (pure Box-Cox LMS)
    if (weightKg !== null) {
      metrics.wfa = evaluateSingleMetric(
        weightKg,
        effMonths,
        tables.cdc.tables.wfa[sex],
        "CDC_2000",
        false,
        3
      );
    }
    if (lengthHeightCm !== null) {
      metrics.hfa = evaluateSingleMetric(
        lengthHeightCm,
        effMonths,
        tables.cdc.tables.hfa[sex],
        "CDC_2000",
        false,
        2
      );
    }
    const bmi = computeBMI(weightKg, lengthHeightCm);
    if (bmi !== null) {
      metrics.bmifa = evaluateSingleMetric(
        bmi,
        effMonths,
        tables.cdc.tables.bmifa[sex],
        "CDC_2000",
        false,
        2
      );
    }
  } else {
    // > 18 years (216 months): record values cleanly without NaN
    if (weightKg !== null) {
      metrics.wfa = {
        value: roundTo(weightKg, 3),
        z_score: null,
        percentile: null,
        standard: "OUT_OF_RANGE",
        out_of_range: true,
      };
    }
    if (lengthHeightCm !== null) {
      metrics.hfa = {
        value: roundTo(lengthHeightCm, 2),
        z_score: null,
        percentile: null,
        standard: "OUT_OF_RANGE",
        out_of_range: true,
      };
    }
    const bmi = computeBMI(weightKg, lengthHeightCm);
    if (bmi !== null) {
      metrics.bmifa = {
        value: roundTo(bmi, 2),
        z_score: null,
        percentile: null,
        standard: "OUT_OF_RANGE",
        out_of_range: true,
      };
    }
  }

  // Head Circumference: WHO 0 to 60 months (evaluated independently of the 24m WHO->CDC switch)
  if (hcCm !== null) {
    if (effMonths <= WHO_HCFA_MAX_MONTHS + RANGE_EPSILON) {
      metrics.hcfa = evaluateSingleMetric(
        hcCm,
        effMonths,
        tables.who.tables.hcfa[sex],
        "WHO_0_60M",
        true,
        2
      );
    } else {
      metrics.hcfa = {
        value: roundTo(hcCm, 2),
        z_score: null,
        percentile: null,
        standard: "WHO_0_60M",
        out_of_range: true,
      };
    }
  }

  return {
    measurement_id: record.id || null,
    date: record.date || null,
    is_valid: true,
    error_code: null,
    age_months_chronological: age.chronological_months,
    age_months_effective: age.effective_months,
    corrected_age_applied: age.corrected_age_applied,
    age_flags: age.status_flags,
    reference_standard: primaryStandard,
    metrics,
  };
}

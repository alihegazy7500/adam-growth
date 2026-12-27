/**
 * Task 7 (Bilingual AR/EN): Trajectory, Growth Velocity & Clinical Alert Engine
 * File: app/js/trajectory_alert_engine.js
 *
 * Stateless clinical analytics engine over a child's chronological measurement series.
 * Evaluates WHO (0-24m / HCFA 0-60m) + CDC 2000 (24-216m) metrics ONLY.
 * Emits complete bilingual Arabic (`*_ar`) and English (`*_en`) alert & velocity messages.
 *
 * Pure ES6 Module — Zero external dependencies.
 */

import {
  computeAges,
  computeMidParentalHeight,
  parseIsoDateUTC,
} from "./age_and_target_engine.js";
import {
  evaluateMeasurement,
  getReferenceTables,
  TRANSITION_AGE_MONTHS,
} from "./lms_calculator.js";

export const MAJOR_PERCENTILE_LINES = Object.freeze([3, 10, 25, 50, 75, 90, 97]);

export const VELOCITY_MIN_DAYS = Object.freeze({
  WEIGHT: 14,
  HEIGHT: 30,
  HC: 30,
  LINEAR_VELOCITY_ALERT: 90,
});

export const ALERT_THRESHOLDS = Object.freeze({
  LOW_ALERT_PCT: 3.0,
  LOW_ALERT_Z: -2.0,
  LOW_WATCH_PCT: 10.0,
  OVERWEIGHT_WATCH_PCT: 85.0,
  OBESITY_ALERT_PCT: 95.0,
  OBESITY_ALERT_Z: 2.0,
  HC_LOW_ALERT_PCT: 3.0,
  HC_HIGH_ALERT_PCT: 97.0,
  HC_EXTREME_Z: 2.0,
  CROSSING_LINES_MIN: 2,
  CROSSING_DELTA_Z_MIN: 0.67,
  DISPROPORTION_DELTA_Z_MIN: 2.0,
});

const MS_PER_DAY = 86400000;
const DAYS_PER_YEAR = 365.25;
const DAYS_PER_MONTH = 30.4375;

const SEVERITY_RANK = Object.freeze({
  normal: 0,
  info: 1,
  watch: 2,
  alert: 3,
});

const METRIC_LABELS_AR = Object.freeze({
  wfa: "الوزن للعمر (Weight-for-Age)",
  lfa: "الطول للعمر (Length-for-Age)",
  hfa: "الطول للعمر (Height-for-Age)",
  wfl: "الوزن بالنسبة للطول (Weight-for-Length)",
  bmifa: "مؤشر كتلة الجسم (BMI-for-Age)",
  hcfa: "محيط الرأس (Head Circumference)",
});

const METRIC_LABELS_EN = Object.freeze({
  wfa: "Weight-for-Age (WFA)",
  lfa: "Length-for-Age (LFA)",
  hfa: "Height-for-Age (HFA)",
  wfl: "Weight-for-Length (WFL)",
  bmifa: "BMI-for-Age",
  hcfa: "Head Circumference-for-Age (HCFA)",
});

function roundTo(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function diffDays(earlierIso, laterIso) {
  const t1 = parseIsoDateUTC(earlierIso);
  const t2 = parseIsoDateUTC(laterIso);
  if (t1 === null || t2 === null) return null;
  return Math.round((t2 - t1) / MS_PER_DAY);
}

export function getPercentileBandIndex(percentile) {
  if (!Number.isFinite(percentile)) return null;
  for (let i = 0; i < MAJOR_PERCENTILE_LINES.length; i += 1) {
    if (percentile < MAJOR_PERCENTILE_LINES[i]) return i;
  }
  return MAJOR_PERCENTILE_LINES.length;
}

function getHeightMetricEntry(metrics) {
  if (!metrics) return null;
  if (metrics.hfa) return { key: "hfa", metric: metrics.hfa };
  if (metrics.lfa) return { key: "lfa", metric: metrics.lfa };
  return null;
}

function getProportionMetricEntry(metrics) {
  if (!metrics) return null;
  if (metrics.bmifa) return { key: "bmifa", metric: metrics.bmifa };
  if (metrics.wfl) return { key: "wfl", metric: metrics.wfl };
  return null;
}

export function getHighestSeverity(alerts) {
  if (!Array.isArray(alerts) || alerts.length === 0) return "normal";
  let highest = "normal";
  for (const a of alerts) {
    const sev = a && a.severity ? a.severity : "info";
    if ((SEVERITY_RANK[sev] ?? 0) > (SEVERITY_RANK[highest] ?? 0)) highest = sev;
  }
  return highest;
}

function sortAndDedupeAlerts(alerts) {
  const seen = new Set();
  const unique = [];
  for (const alert of alerts) {
    if (!alert) continue;
    const key = `${alert.code || ""}::${alert.metric || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(alert);
  }
  return unique.sort((a, b) => (SEVERITY_RANK[b.severity] ?? 0) - (SEVERITY_RANK[a.severity] ?? 0));
}

// 1. Growth Velocity
export function computeVelocity(prev, curr) {
  const rPrev = prev && prev.record ? prev.record : prev;
  const rCurr = curr && curr.record ? curr.record : curr;

  if (!rPrev || !rCurr || !rPrev.date || !rCurr.date) {
    return {
      delta_days: null,
      weight_gain_g_per_day: null,
      weight_gain_kg_per_year: null,
      weight_status: "NO_PRIOR_RECORD",
      height_gain_cm_per_year: null,
      height_gain_cm_per_month: null,
      height_status: "NO_PRIOR_RECORD",
      hc_gain_cm_per_month: null,
      hc_status: "NO_PRIOR_RECORD",
      note_ar: "يلزم قياسان على الأقل لحساب معدل النمو.",
      note_en: "At least two measurements are needed to calculate growth velocity.",
    };
  }

  const deltaDays = diffDays(rPrev.date, rCurr.date);
  if (deltaDays === null || deltaDays <= 0) {
    return {
      delta_days: deltaDays,
      weight_gain_g_per_day: null,
      weight_gain_kg_per_year: null,
      weight_status: "INSUFFICIENT_INTERVAL",
      height_gain_cm_per_year: null,
      height_gain_cm_per_month: null,
      height_status: "INSUFFICIENT_INTERVAL",
      hc_gain_cm_per_month: null,
      hc_status: "INSUFFICIENT_INTERVAL",
      note_ar: "يلزم فاصل زمني كافٍ لحساب المعدل.",
      note_en: "A sufficient interval between visits is needed to calculate velocity.",
    };
  }

  let weightGainGPerDay = null;
  let weightGainKgPerYear = null;
  let weightStatus = "MISSING_DATA";

  const wPrev = Number(rPrev.weight_kg);
  const wCurr = Number(rCurr.weight_kg);
  if (
    rPrev.weight_kg !== null && rPrev.weight_kg !== undefined &&
    rCurr.weight_kg !== null && rCurr.weight_kg !== undefined &&
    Number.isFinite(wPrev) && Number.isFinite(wCurr) && wPrev > 0 && wCurr > 0
  ) {
    if (deltaDays < VELOCITY_MIN_DAYS.WEIGHT) {
      weightStatus = "INSUFFICIENT_INTERVAL";
    } else {
      const deltaKg = wCurr - wPrev;
      weightGainGPerDay = roundTo((deltaKg * 1000) / deltaDays, 1);
      weightGainKgPerYear = roundTo((deltaKg * DAYS_PER_YEAR) / deltaDays, 2);
      weightStatus = "COMPUTED";
    }
  }

  let heightGainCmPerYear = null;
  let heightGainCmPerMonth = null;
  let heightStatus = "MISSING_DATA";

  const hPrev = Number(rPrev.length_height_cm);
  const hCurr = Number(rCurr.length_height_cm);
  if (
    rPrev.length_height_cm !== null && rPrev.length_height_cm !== undefined &&
    rCurr.length_height_cm !== null && rCurr.length_height_cm !== undefined &&
    Number.isFinite(hPrev) && Number.isFinite(hCurr) && hPrev > 0 && hCurr > 0
  ) {
    if (deltaDays < VELOCITY_MIN_DAYS.HEIGHT) {
      heightStatus = "INSUFFICIENT_INTERVAL";
    } else {
      const deltaCm = hCurr - hPrev;
      heightGainCmPerYear = roundTo((deltaCm * DAYS_PER_YEAR) / deltaDays, 2);
      heightGainCmPerMonth = roundTo((deltaCm * DAYS_PER_MONTH) / deltaDays, 2);
      heightStatus = "COMPUTED";
    }
  }

  let hcGainCmPerMonth = null;
  let hcStatus = "MISSING_DATA";

  const hcPrev = Number(rPrev.head_circumference_cm);
  const hcCurr = Number(rCurr.head_circumference_cm);
  if (
    rPrev.head_circumference_cm !== null && rPrev.head_circumference_cm !== undefined &&
    rCurr.head_circumference_cm !== null && rCurr.head_circumference_cm !== undefined &&
    Number.isFinite(hcPrev) && Number.isFinite(hcCurr) && hcPrev > 0 && hcCurr > 0
  ) {
    if (deltaDays < VELOCITY_MIN_DAYS.HC) {
      hcStatus = "INSUFFICIENT_INTERVAL";
    } else {
      const deltaHc = hcCurr - hcPrev;
      hcGainCmPerMonth = roundTo((deltaHc * DAYS_PER_MONTH) / deltaDays, 2);
      hcStatus = "COMPUTED";
    }
  }

  let noteAr = null;
  let noteEn = null;
  if (
    weightStatus === "INSUFFICIENT_INTERVAL" ||
    heightStatus === "INSUFFICIENT_INTERVAL" ||
    hcStatus === "INSUFFICIENT_INTERVAL"
  ) {
    noteAr = "يلزم فاصل زمني كافٍ لحساب المعدل (14 يومًا للوزن و30 يومًا للطول ومحيط الرأس).";
    noteEn = "Sufficient interval required for velocity (≥ 14 days for weight; ≥ 30 days for height & head circumference).";
  }

  return {
    delta_days: deltaDays,
    weight_gain_g_per_day: weightGainGPerDay,
    weight_gain_kg_per_year: weightGainKgPerYear,
    weight_status: weightStatus,
    height_gain_cm_per_year: heightGainCmPerYear,
    height_gain_cm_per_month: heightGainCmPerMonth,
    height_status: heightStatus,
    hc_gain_cm_per_month: hcGainCmPerMonth,
    hc_status: hcStatus,
    note_ar: noteAr,
    note_en: noteEn,
  };
}

// 2. Reference Thresholds & Disproportion
export function evaluateThresholds(metrics, ageMonths = null) {
  const alerts = [];
  if (!metrics || typeof metrics !== "object") return alerts;

  const fmtP = (m) => (m.percentile !== null ? `${roundTo(m.percentile, 1)}th` : "—");
  const fmtZ = (m) =>
    m.z_score !== null ? `${m.z_score > 0 ? "+" : ""}${roundTo(m.z_score, 2)}` : "—";

  // 1) WFA
  const wfa = metrics.wfa;
  if (wfa && wfa.z_score !== null && wfa.percentile !== null && !wfa.out_of_range) {
    if (wfa.percentile < ALERT_THRESHOLDS.LOW_ALERT_PCT || wfa.z_score < ALERT_THRESHOLDS.LOW_ALERT_Z) {
      alerts.push({
        code: "WFA_BELOW_3RD",
        severity: "alert",
        metric: "wfa",
        title_ar: "الوزن أقل من النطاق المعتاد للعمر (أقل من 3rd)",
        title_en: "Weight Below Typical Range (< 3rd Percentile)",
        detail_ar: `الوزن للعمر (${wfa.value} kg) يقع عند ${fmtP(wfa)} (Z-score = ${fmtZ(wfa)})، وهو أقل من النطاق المعتاد للعمر. تأكد أولاً من دقة الميزان والقياس، ثم اعرض المنحنى على طبيب الأطفال في الزيارة القادمة للاطمئنان على التغذية ومسار النمو.`,
        detail_en: `Weight-for-Age (${wfa.value} kg) is at the ${fmtP(wfa)} percentile (Z = ${fmtZ(wfa)}), below the typical range for age. Double-check scale accuracy first, then share the growth curve with your pediatrician at your next visit.`,
        under_2y_reassurance: false,
      });
    } else if (wfa.percentile < ALERT_THRESHOLDS.LOW_WATCH_PCT) {
      alerts.push({
        code: "WFA_BORDERLINE_LOW",
        severity: "watch",
        metric: "wfa",
        title_ar: "الوزن في النطاق المنخفض الحدي (3rd–10th Percentile)",
        title_en: "Borderline Low Weight-for-Age (3rd–10th Percentile)",
        detail_ar: `الوزن للعمر (${wfa.value} kg) يقع عند ${fmtP(wfa)} (Z-score = ${fmtZ(wfa)}). قد يكون طبيعيًا لبنية الطفل إذا كان مستقرًا على نفس المسار، ويُفضَّل متابعته دوريًا.`,
        detail_en: `Weight-for-Age (${wfa.value} kg) is at the ${fmtP(wfa)} percentile (Z = ${fmtZ(wfa)}). This can be normal for a lean build if tracking steadily; monitor periodically.`,
        under_2y_reassurance: false,
      });
    }
  }

  // 2) LFA / HFA
  const heightEntry = getHeightMetricEntry(metrics);
  if (
    heightEntry &&
    heightEntry.metric.z_score !== null &&
    heightEntry.metric.percentile !== null &&
    !heightEntry.metric.out_of_range
  ) {
    const hm = heightEntry.metric;
    const hKey = heightEntry.key;
    if (hm.percentile < ALERT_THRESHOLDS.LOW_ALERT_PCT || hm.z_score < ALERT_THRESHOLDS.LOW_ALERT_Z) {
      alerts.push({
        code: "HEIGHT_BELOW_3RD",
        severity: "alert",
        metric: hKey,
        title_ar: "الطول أقل من النطاق المعتاد للعمر (أقل من 3rd)",
        title_en: "Height Below Typical Range (< 3rd Percentile)",
        detail_ar: `الطول للعمر (${hm.value} cm) يقع عند ${fmtP(hm)} (Z-score = ${fmtZ(hm)}). تأكد أولاً من دقة وضعية القياس (بدون حذاء ومستقيم الظهر)، وقارنه بطول الأبوين؛ واعرض المسار على طبيب الأطفال عند الاستمرار.`,
        detail_en: `Length/Height-for-Age (${hm.value} cm) is at the ${fmtP(hm)} percentile (Z = ${fmtZ(hm)}). Compare against Mid-Parental Height and discuss with a pediatrician if persistent.`,
        under_2y_reassurance: false,
      });
    } else if (hm.percentile < ALERT_THRESHOLDS.LOW_WATCH_PCT) {
      alerts.push({
        code: "HEIGHT_BORDERLINE_LOW",
        severity: "watch",
        metric: hKey,
        title_ar: "الطول في النطاق المنخفض الحدي (3rd–10th Percentile)",
        title_en: "Borderline Low Length/Height (3rd–10th Percentile)",
        detail_ar: `الطول للعمر (${hm.value} cm) يقع عند ${fmtP(hm)} (Z-score = ${fmtZ(hm)}). يُنصح بمتابعة معدل زيادة الطول ومقارنته بالطول العائلي المستهدف.`,
        detail_en: `Length/Height-for-Age (${hm.value} cm) is at the ${fmtP(hm)} percentile (Z = ${fmtZ(hm)}). Track linear growth velocity alongside Mid-Parental Height.`,
        under_2y_reassurance: false,
      });
    }
  }

  // 3) WFL or BMIFA
  const propEntry = getProportionMetricEntry(metrics);
  if (
    propEntry &&
    propEntry.metric.z_score !== null &&
    propEntry.metric.percentile !== null &&
    !propEntry.metric.out_of_range
  ) {
    const pm = propEntry.metric;
    const pKey = propEntry.key;
    const isBmi = pKey === "bmifa";
    const unit = isBmi ? "kg/m²" : "kg";
    const labelAr = isBmi ? "مؤشر كتلة الجسم (BMI-for-Age)" : "الوزن بالنسبة للطول (Weight-for-Length)";
    const labelEn = isBmi ? "BMI-for-Age" : "Weight-for-Length";

    if (
      pm.percentile >= ALERT_THRESHOLDS.OBESITY_ALERT_PCT ||
      pm.z_score > ALERT_THRESHOLDS.OBESITY_ALERT_Z
    ) {
      alerts.push({
        code: isBmi ? "BMI_ABOVE_95TH" : "WFL_ABOVE_95TH",
        severity: "alert",
        metric: pKey,
        title_ar: isBmi
          ? "مؤشر كتلة الجسم أعلى من النطاق المعتاد (≥ 95th)"
          : "ارتفاع الوزن بالنسبة للطول (≥ 95th Percentile)",
        title_en: isBmi
          ? "BMI Above Typical Range (≥ 95th Percentile)"
          : "High Weight-for-Length (≥ 95th Percentile)",
        detail_ar: `${labelAr} (${pm.value} ${unit}) يقع عند ${fmtP(pm)} (Z-score = ${fmtZ(pm)}). يُنصح بمراجعة نمط التغذية والنشاط مع طبيب الأطفال.`,
        detail_en: `${labelEn} (${pm.value} ${unit}) is at the ${fmtP(pm)} percentile (Z = ${fmtZ(pm)}). Consider reviewing diet and activity patterns with a pediatrician.`,
        under_2y_reassurance: false,
      });
    } else if (pm.percentile >= ALERT_THRESHOLDS.OVERWEIGHT_WATCH_PCT) {
      alerts.push({
        code: isBmi ? "BMI_OVERWEIGHT_85_95" : "WFL_OVERWEIGHT_85_95",
        severity: "watch",
        metric: pKey,
        title_ar: isBmi
          ? "زيادة وزن حدية (BMI بين 85th–95th — Overweight Range)"
          : "ميل لزيادة الوزن بالنسبة للطول (85th–95th Percentile)",
        title_en: isBmi
          ? "Overweight Range BMI (85th–95th Percentile)"
          : "Elevated Weight-for-Length (85th–95th Percentile)",
        detail_ar: `${labelAr} (${pm.value} ${unit}) يقع عند ${fmtP(pm)} (Z-score = ${fmtZ(pm)}). يُفضَّل متابعة المسار وتنظيم العادات الغذائية.`,
        detail_en: `${labelEn} (${pm.value} ${unit}) is at the ${fmtP(pm)} percentile (Z = ${fmtZ(pm)}). Monitor the trend and encourage balanced nutrition.`,
        under_2y_reassurance: false,
      });
    } else if (
      pm.percentile < ALERT_THRESHOLDS.LOW_ALERT_PCT ||
      pm.z_score < ALERT_THRESHOLDS.LOW_ALERT_Z
    ) {
      alerts.push({
        code: isBmi ? "BMI_BELOW_3RD" : "WFL_BELOW_3RD",
        severity: "alert",
        metric: pKey,
        title_ar: isBmi
          ? "الوزن بالنسبة للطول أقل من المعتاد (BMI < 3rd)"
          : "انخفاض الوزن بالنسبة للطول (أقل من 3rd Percentile)",
        title_en: isBmi
          ? "BMI Below Typical Range (< 3rd Percentile)"
          : "Low Weight-for-Length (< 3rd Percentile)",
        detail_ar: `${labelAr} (${pm.value} ${unit}) يقع عند ${fmtP(pm)} (Z-score = ${fmtZ(pm)}). يُنصح بتقييم التغذية مع طبيب الأطفال.`,
        detail_en: `${labelEn} (${pm.value} ${unit}) is at the ${fmtP(pm)} percentile (Z = ${fmtZ(pm)}). Nutritional evaluation with a pediatrician is recommended.`,
        under_2y_reassurance: false,
      });
    } else if (pm.percentile < ALERT_THRESHOLDS.LOW_WATCH_PCT) {
      alerts.push({
        code: isBmi ? "BMI_BORDERLINE_LOW" : "WFL_BORDERLINE_LOW",
        severity: "watch",
        metric: pKey,
        title_ar: isBmi
          ? "مؤشر كتلة الجسم في النطاق المنخفض الحدي (3rd–10th)"
          : "الوزن بالنسبة للطول في النطاق المنخفض الحدي (3rd–10th)",
        title_en: isBmi
          ? "Borderline Low BMI-for-Age (3rd–10th Percentile)"
          : "Borderline Low Weight-for-Length (3rd–10th Percentile)",
        detail_ar: `${labelAr} (${pm.value} ${unit}) يقع عند ${fmtP(pm)} (Z-score = ${fmtZ(pm)}). يُنصح بالمتابعة الدورية للتأكد من استقرار المسار.`,
        detail_en: `${labelEn} (${pm.value} ${unit}) is at the ${fmtP(pm)} percentile (Z = ${fmtZ(pm)}). Follow up periodically to confirm steady tracking.`,
        under_2y_reassurance: false,
      });
    }
  }

  // 4) HCFA
  const hcfa = metrics.hcfa;
  if (hcfa && hcfa.z_score !== null && hcfa.percentile !== null && !hcfa.out_of_range) {
    if (hcfa.percentile < ALERT_THRESHOLDS.HC_LOW_ALERT_PCT || hcfa.z_score < -ALERT_THRESHOLDS.HC_EXTREME_Z) {
      alerts.push({
        code: "HCFA_BELOW_3RD",
        severity: "alert",
        metric: "hcfa",
        title_ar: "محيط الرأس أقل من النطاق المعتاد (أقل من 3rd)",
        title_en: "Low Head Circumference (< 3rd Percentile)",
        detail_ar: `محيط الرأس (${hcfa.value} cm) يقع عند ${fmtP(hcfa)} (Z-score = ${fmtZ(hcfa)}). يُنصح بمراجعة طبيب الأطفال وإعادة القياس بدقة للتأكيد.`,
        detail_en: `Head circumference (${hcfa.value} cm) is at the ${fmtP(hcfa)} percentile (Z = ${fmtZ(hcfa)}). Re-measure carefully and review with a pediatrician.`,
        under_2y_reassurance: false,
      });
    } else if (hcfa.percentile > ALERT_THRESHOLDS.HC_HIGH_ALERT_PCT || hcfa.z_score > ALERT_THRESHOLDS.HC_EXTREME_Z) {
      alerts.push({
        code: "HCFA_ABOVE_97TH",
        severity: "alert",
        metric: "hcfa",
        title_ar: "محيط الرأس أعلى من النطاق المعتاد (أعلى من 97th)",
        title_en: "High Head Circumference (> 97th Percentile)",
        detail_ar: `محيط الرأس (${hcfa.value} cm) يقع عند ${fmtP(hcfa)} (Z-score = ${fmtZ(hcfa)}). قد يكون سمة عائلية طبيعية، ولكن يُنصح بتقييمه مع طبيب الأطفال ومتابعة سرعة زيادته.`,
        detail_en: `Head circumference (${hcfa.value} cm) is at the ${fmtP(hcfa)} percentile (Z = ${fmtZ(hcfa)}). Often familial, yet clinical review and tracking growth rate with a pediatrician are advised.`,
        under_2y_reassurance: false,
      });
    }
  }

  // 5) Disproportion
  if (
    wfa && wfa.z_score !== null && !wfa.out_of_range &&
    heightEntry && heightEntry.metric.z_score !== null && !heightEntry.metric.out_of_range
  ) {
    const zDiff = wfa.z_score - heightEntry.metric.z_score;
    if (Math.abs(zDiff) >= ALERT_THRESHOLDS.DISPROPORTION_DELTA_Z_MIN - 1e-9) {
      const directionAr =
        zDiff > 0 ? "الوزن أعلى بشكل ملحوظ مقارنة بالطول" : "الوزن أقل بشكل ملحوظ مقارنة بالطول";
      const directionEn =
        zDiff > 0 ? "Weight is notably higher relative to height" : "Weight is notably lower relative to height";
      const refIdx = ageMonths !== null && ageMonths < TRANSITION_AGE_MONTHS ? "Weight-for-Length" : "BMI-for-Age";
      alerts.push({
        code: "WEIGHT_HEIGHT_DISPROPORTION",
        severity: "alert",
        metric: propEntry ? propEntry.key : "wfa",
        title_ar: "فرق واضح بين مسار الوزن والطول",
        title_en: "Weight-to-Height Disproportion",
        detail_ar: `${directionAr} (فرق Z-score = ${roundTo(Math.abs(zDiff), 2)} بين الوزن والطول). يُنصح بمراجعة منحنى ${refIdx} مع طبيب الأطفال.`,
        detail_en: `${directionEn} (|ΔZ| = ${roundTo(Math.abs(zDiff), 2)} between weight and height). Review the ${refIdx} curve with your pediatrician.`,
        under_2y_reassurance: false,
      });
    }
  }

  return alerts;
}

// 3. Crossing Percentiles
export function detectCrossingPercentiles(
  prevMetric,
  currMetric,
  ageMonths,
  standardSwitched = false,
  metricKey = "wfa"
) {
  if (
    !prevMetric || !currMetric ||
    prevMetric.z_score === null || currMetric.z_score === null ||
    prevMetric.percentile === null || currMetric.percentile === null ||
    prevMetric.out_of_range || currMetric.out_of_range
  ) {
    return null;
  }

  const switched =
    Boolean(standardSwitched) ||
    (prevMetric.standard && currMetric.standard && prevMetric.standard !== currMetric.standard);

  if (switched) {
    return {
      code: "STANDARD_SWITCH_24M",
      severity: "info",
      metric: metricKey,
      title_ar: "الانتقال من معيار WHO إلى CDC عند عمر سنتين",
      title_en: "WHO to CDC Standard Transition at 24 Months",
      detail_ar:
        "تم التحول تلقائيًا من معيار WHO (أقل من سنتين — طول مستلقيًا) إلى معيار CDC 2000 (من سنتين لـ 18 سنة — طول واقفًا). حدوث فرق بسيط في الـ Percentile عند هذه النقطة أمر طبيعي ومتوقع ولا يُحتسب كعبور منحنيات.",
      detail_en:
        "Automatically switched from WHO 2006 (< 2y, recumbent length) to CDC 2000 (2–18y, standing height). A small percentile shift at 24 months is expected and not flagged as crossing percentiles.",
      under_2y_reassurance: false,
      meta: {
        previous_standard: prevMetric.standard || "WHO_2006",
        current_standard: currMetric.standard || "CDC_2000",
      },
    };
  }

  const prevBand = getPercentileBandIndex(prevMetric.percentile);
  const currBand = getPercentileBandIndex(currMetric.percentile);
  const linesCrossed = prevBand !== null && currBand !== null ? Math.abs(currBand - prevBand) : 0;
  const deltaZ = currMetric.z_score - prevMetric.z_score;
  const absDeltaZ = Math.abs(deltaZ);

  const triggered =
    linesCrossed >= ALERT_THRESHOLDS.CROSSING_LINES_MIN ||
    absDeltaZ >= ALERT_THRESHOLDS.CROSSING_DELTA_Z_MIN - 1e-9;

  if (!triggered) return null;

  const isDown = deltaZ < 0;
  const isUnder2y = Number.isFinite(ageMonths) && ageMonths < TRANSITION_AGE_MONTHS;
  const labelAr = METRIC_LABELS_AR[metricKey] || metricKey.toUpperCase();
  const labelEn = METRIC_LABELS_EN[metricKey] || metricKey.toUpperCase();
  const prevP = roundTo(prevMetric.percentile, 1);
  const currP = roundTo(currMetric.percentile, 1);
  const deltaZSign = deltaZ > 0 ? "+" : "";
  const deltaZText = `${deltaZSign}${roundTo(deltaZ, 2)}`;

  const crossingAr =
    linesCrossed >= ALERT_THRESHOLDS.CROSSING_LINES_MIN
      ? `عبور ${linesCrossed} خطوط مئوية (${prevP}th ← ${currP}th، ΔZ = ${deltaZText})`
      : `تغير ملحوظ في المسار (${prevP}th ← ${currP}th، ΔZ = ${deltaZText})`;
  const crossingEn =
    linesCrossed >= ALERT_THRESHOLDS.CROSSING_LINES_MIN
      ? `crossed ${linesCrossed} major percentile lines (${prevP}th → ${currP}th, ΔZ = ${deltaZText})`
      : `notable trajectory shift (${prevP}th → ${currP}th, ΔZ = ${deltaZText})`;

  if (isUnder2y) {
    return {
      code: isDown ? "CROSSING_PERCENTILES_DOWN" : "CROSSING_PERCENTILES_UP",
      severity: "info",
      metric: metricKey,
      title_ar: `${isDown ? "هبوط في المسار المئوي" : "صعود في المسار المئوي"} خلال أول سنتين — ${labelAr}`,
      title_en: `${isDown ? "Downward" : "Upward"} Percentile Shift Under 2 Years — ${labelEn}`,
      detail_ar: `رُصد ${crossingAr}. خلال أول سنتين من العمر يُعد تغير المسار المئوي أمرًا شائعًا وطبيعيًا في كثير من الأحيان (Catch-up / Catch-down growth) بينما يستقر الطفل على مساره الجيني؛ يُفضَّل فقط تأكيد الاستقرار في القياس القادم.`,
      detail_en: `Detected ${crossingEn}. Under 24 months, percentile shifting is frequently physiological (catch-up or catch-down growth) as infants settle onto their genetic channel; confirm stability at the next visit.`,
      under_2y_reassurance: true,
      meta: {
        lines_crossed: linesCrossed,
        delta_z: roundTo(deltaZ, 3),
        previous_percentile: prevP,
        current_percentile: currP,
      },
    };
  }

  if (isDown) {
    return {
      code: "CROSSING_PERCENTILES_DOWN",
      severity: "alert",
      metric: metricKey,
      title_ar: `انخفاض ملحوظ في المسار — ${labelAr}`,
      title_en: `Downward Percentile Crossing — ${labelEn}`,
      detail_ar: `رُصد ${crossingAr}. بعد عمر السنتين يُتوقع ثبات الطفل تقريبًا على نفس القناة المئوية، لذا يُنصح بمراجعة هذا التراجع مع طبيب الأطفال خاصة إذا تكرر في القياس التالي.`,
      detail_en: `Detected ${crossingEn}. After 2 years of age, children typically track steadily along a percentile channel; clinical review with a pediatrician is advised, especially if confirmed on repeat measurement.`,
      under_2y_reassurance: false,
      meta: {
        lines_crossed: linesCrossed,
        delta_z: roundTo(deltaZ, 3),
        previous_percentile: prevP,
        current_percentile: currP,
      },
    };
  }

  const isWeightOrBmi = metricKey === "wfa" || metricKey === "bmifa" || metricKey === "wfl";
  const isHc = metricKey === "hcfa";
  return {
    code: "CROSSING_PERCENTILES_UP",
    severity: isHc ? "alert" : isWeightOrBmi ? "watch" : "info",
    metric: metricKey,
    title_ar: isWeightOrBmi
      ? `صعود سريع عبر المنحنيات — ${labelAr}`
      : isHc
        ? `تسارع في نمو محيط الرأس — ${labelAr}`
        : `تسارع صعودي في الطول — ${labelAr}`,
    title_en: isWeightOrBmi
      ? `Rapid Upward Percentile Crossing — ${labelEn}`
      : isHc
        ? `Accelerated Head Circumference Crossing — ${labelEn}`
        : `Upward Height Acceleration — ${labelEn}`,
    detail_ar: isWeightOrBmi
      ? `رُصد ${crossingAr}. يُنصح بمتابعة توازن الوزن مع الطول (BMI-for-Age) وتنظيم العادات الغذائية.`
      : isHc
        ? `رُصد ${crossingAr} في محيط الرأس. يُنصح بإعادة القياس بدقة ومراجعة طبيب الأطفال.`
        : `رُصد ${crossingAr}. قد يعكس طفرة نمو طبيعية (Growth Spurt)؛ يُنصح بمقارنته بعمر البلوغ والطول العائلي المستهدف.`,
    detail_en: isWeightOrBmi
      ? `Detected ${crossingEn}. Monitor BMI-for-Age balance and healthy nutrition habits.`
      : isHc
        ? `Detected ${crossingEn} in head circumference. Re-measure accurately and review with a pediatrician.`
        : `Detected ${crossingEn}. May reflect a physiological growth spurt; interpret alongside pubertal timing and Mid-Parental Height.`,
    under_2y_reassurance: false,
    meta: {
      lines_crossed: linesCrossed,
      delta_z: roundTo(deltaZ, 3),
      previous_percentile: prevP,
      current_percentile: currP,
    },
  };
}

// 4. Velocity & Plateau Detection
function getWeightExpectation(ageMonths) {
  if (ageMonths < 3) return { minGPerDay: 15, plateauDays: 30 };
  if (ageMonths < 6) return { minGPerDay: 10, plateauDays: 45 };
  if (ageMonths < 12) return { minGPerDay: 5, plateauDays: 60 };
  if (ageMonths < 24) return { minGPerDay: 3, plateauDays: 90 };
  return { minGPerDay: null, plateauDays: 180 };
}

function getHeightExpectation(ageMonths, sex) {
  const adultCutoffMonths = sex === "female" ? 192 : 204;
  if (ageMonths >= adultCutoffMonths) return { minCmPerYear: null, plateauDays: null };
  if (ageMonths < 12) return { minCmPerYear: 12.0, plateauDays: 90 };
  if (ageMonths < 24) return { minCmPerYear: 7.0, plateauDays: 120 };
  if (ageMonths < 144) return { minCmPerYear: 4.5, plateauDays: 180 };
  return { minCmPerYear: null, plateauDays: 240 };
}

export function detectPlateau(series, sex = null) {
  const alerts = [];
  if (!Array.isArray(series) || series.length < 2) return alerts;

  const weightPoints = series.filter(
    (p) => p && p.is_valid && p.record && Number.isFinite(Number(p.record.weight_kg)) && Number(p.record.weight_kg) > 0
  );
  if (weightPoints.length >= 2) {
    const latestW = weightPoints[weightPoints.length - 1];
    const prevW = weightPoints[weightPoints.length - 2];
    const deltaDays = diffDays(prevW.date, latestW.date);

    if (deltaDays !== null && deltaDays >= VELOCITY_MIN_DAYS.WEIGHT) {
      const wPrev = Number(prevW.record.weight_kg);
      const wCurr = Number(latestW.record.weight_kg);
      const deltaKg = wCurr - wPrev;
      const pctChange = (deltaKg / wPrev) * 100;
      const gPerDay = (deltaKg * 1000) / deltaDays;
      const ageM = latestW.age_months_effective ?? 0;
      const { minGPerDay, plateauDays } = getWeightExpectation(ageM);

      if (pctChange <= -5.0) {
        alerts.push({
          code: "WEIGHT_LOSS_SIGNIFICANT",
          severity: "alert",
          metric: "wfa",
          title_ar: "فقدان وزن ملحوظ مقارنة بالقياس السابق",
          title_en: "Significant Weight Loss Since Last Visit",
          detail_ar: `انخفض الوزن بمقدار ${roundTo(Math.abs(deltaKg), 2)} kg (${roundTo(Math.abs(pctChange), 1)}%) خلال ${deltaDays} يومًا (${wPrev} kg ← ${wCurr} kg). يُنصح بمراجعة طبيب الأطفال إذا لم يكن مرتبطًا بوعكة صحية عابرة.`,
          detail_en: `Weight decreased by ${roundTo(Math.abs(deltaKg), 2)} kg (${roundTo(Math.abs(pctChange), 1)}%) over ${deltaDays} days (${wPrev} kg → ${wCurr} kg). Consult a pediatrician if not explained by a brief acute illness.`,
          under_2y_reassurance: false,
        });
      } else if (deltaKg < -0.05 && pctChange <= -2.0) {
        alerts.push({
          code: "WEIGHT_LOSS_MILD",
          severity: "watch",
          metric: "wfa",
          title_ar: "انخفاض طفيف في الوزن مقارنة بالقياس السابق",
          title_en: "Mild Weight Decrease",
          detail_ar: `انخفض الوزن بمقدار ${roundTo(Math.abs(deltaKg), 2)} kg (${roundTo(Math.abs(pctChange), 1)}%) خلال ${deltaDays} يومًا. يُفضَّل إعادة الوزن بعد أسبوعين للتأكد من استئناف الزيادة.`,
          detail_en: `Weight decreased by ${roundTo(Math.abs(deltaKg), 2)} kg (${roundTo(Math.abs(pctChange), 1)}%) over ${deltaDays} days. Re-weigh in 2 weeks to confirm resumed gain.`,
          under_2y_reassurance: false,
        });
      } else if (deltaDays >= plateauDays && deltaKg <= 0.05) {
        alerts.push({
          code: "WEIGHT_PLATEAU",
          severity: "watch",
          metric: "wfa",
          title_ar: "ثبات في الوزن لفترة ملحوظة (Weight Plateau)",
          title_en: "Prolonged Weight Plateau",
          detail_ar: `لم يسجل الوزن زيادة تُذكر (+${roundTo(Math.max(0, deltaKg), 2)} kg) خلال ${deltaDays} يومًا (${prevW.date} ← ${latestW.date}). يُنصح بمتابعة التغذية وإعادة التقييم.`,
          detail_en: `Minimal weight gain (+${roundTo(Math.max(0, deltaKg), 2)} kg) over ${deltaDays} days (${prevW.date} → ${latestW.date}). Review intake and follow up.`,
          under_2y_reassurance: false,
        });
      } else if (minGPerDay !== null && gPerDay < minGPerDay) {
        alerts.push({
          code: "SLOW_WEIGHT_VELOCITY",
          severity: "watch",
          metric: "wfa",
          title_ar: "بطء معدل زيادة الوزن بالنسبة للعمر",
          title_en: "Slow Weight Gain Velocity for Age",
          detail_ar: `معدل زيادة الوزن هو ${roundTo(gPerDay, 1)} جم/يوم خلال ${deltaDays} يومًا، وهو أقل من المعدل المعتاد لهذا العمر (≥ ${minGPerDay} جم/يوم تقريبًا). يُفضَّل المتابعة مع القياس القادم.`,
          detail_en: `Weight velocity is ${roundTo(gPerDay, 1)} g/day over ${deltaDays} days, below the typical rate for this age (≈ ≥ ${minGPerDay} g/day). Monitor at next reading.`,
          under_2y_reassurance: false,
        });
      }
    }
  }

  const heightPoints = series.filter(
    (p) => p && p.is_valid && p.record && Number.isFinite(Number(p.record.length_height_cm)) && Number(p.record.length_height_cm) > 0
  );
  if (heightPoints.length >= 2) {
    const latestH = heightPoints[heightPoints.length - 1];
    const ageM = latestH.age_months_effective ?? 0;
    const hKey = ageM < TRANSITION_AGE_MONTHS ? "lfa" : "hfa";
    const { minCmPerYear, plateauDays } = getHeightExpectation(ageM, sex);

    if (plateauDays !== null) {
      const anchorH =
        [...heightPoints]
          .slice(0, -1)
          .reverse()
          .find((p) => {
            const d = diffDays(p.date, latestH.date);
            return d !== null && d >= VELOCITY_MIN_DAYS.LINEAR_VELOCITY_ALERT;
          }) || null;

      if (anchorH) {
        const spanDays = diffDays(anchorH.date, latestH.date);
        const hOld = Number(anchorH.record.length_height_cm);
        const hCurr = Number(latestH.record.length_height_cm);
        const deltaCm = hCurr - hOld;
        const cmPerYear = (deltaCm * DAYS_PER_YEAR) / spanDays;

        if (spanDays >= plateauDays && deltaCm <= 0.2) {
          alerts.push({
            code: "HEIGHT_PLATEAU",
            severity: "watch",
            metric: hKey,
            title_ar: "ثبات في الطول لفترة ممتدة (Height Plateau)",
            title_en: "Extended Height Plateau",
            detail_ar: `الزيادة المسجلة في الطول هي ${roundTo(deltaCm, 1)} cm فقط خلال ${spanDays} يومًا (${anchorH.date} ← ${latestH.date}). يُنصح بمراجعة دقة القياس والمتابعة مع طبيب الأطفال.`,
            detail_en: `Only ${roundTo(deltaCm, 1)} cm linear gain recorded over ${spanDays} days (${anchorH.date} → ${latestH.date}). Verify measurement technique and follow up with a pediatrician.`,
            under_2y_reassurance: false,
          });
        } else if (minCmPerYear !== null && cmPerYear < minCmPerYear) {
          alerts.push({
            code: "SLOW_HEIGHT_VELOCITY",
            severity: "watch",
            metric: hKey,
            title_ar: "بطء معدل زيادة الطول (Slow Growth Velocity)",
            title_en: "Slow Linear Growth Velocity",
            detail_ar: `معدل النمو الطولي المحسوب هو ${roundTo(cmPerYear, 1)} سم/سنة خلال ${spanDays} يومًا، وهو أبطأ من المعدل المتوقع لهذا العمر (≥ ${minCmPerYear} سم/سنة تقريبًا). يُنصح بمتابعة القياس خلال 3–6 أشهر.`,
            detail_en: `Linear growth velocity is ${roundTo(cmPerYear, 1)} cm/year over ${spanDays} days, slower than expected for age (≈ ≥ ${minCmPerYear} cm/year). Follow up in 3–6 months.`,
            under_2y_reassurance: false,
          });
        }
      }
    }
  }

  return alerts;
}

// 5. Combined Alert Evaluator & Full Child Series Analyzer
export function evaluateAlerts(currentPoint, previousPoint = null) {
  if (!currentPoint || !currentPoint.is_valid) return [];
  const alerts = [];
  const ageM = currentPoint.age_months_effective;
  alerts.push(...evaluateThresholds(currentPoint.metrics, ageM));

  if (previousPoint && previousPoint.is_valid) {
    const standardSwitched =
      previousPoint.reference_standard === "WHO_2006" &&
      currentPoint.reference_standard === "CDC_2000";

    if (previousPoint.metrics.wfa && currentPoint.metrics.wfa) {
      const cWfa = detectCrossingPercentiles(previousPoint.metrics.wfa, currentPoint.metrics.wfa, ageM, standardSwitched, "wfa");
      if (cWfa) alerts.push(cWfa);
    }

    const prevH = getHeightMetricEntry(previousPoint.metrics);
    const currH = getHeightMetricEntry(currentPoint.metrics);
    if (prevH && currH) {
      const cHeight = detectCrossingPercentiles(prevH.metric, currH.metric, ageM, standardSwitched, currH.key);
      if (cHeight) alerts.push(cHeight);
    }

    if (previousPoint.metrics.wfl && currentPoint.metrics.wfl) {
      const cWfl = detectCrossingPercentiles(previousPoint.metrics.wfl, currentPoint.metrics.wfl, ageM, false, "wfl");
      if (cWfl) alerts.push(cWfl);
    }
    if (previousPoint.metrics.bmifa && currentPoint.metrics.bmifa) {
      const cBmi = detectCrossingPercentiles(previousPoint.metrics.bmifa, currentPoint.metrics.bmifa, ageM, false, "bmifa");
      if (cBmi) alerts.push(cBmi);
    }
    if (previousPoint.metrics.hcfa && currentPoint.metrics.hcfa) {
      const cHc = detectCrossingPercentiles(previousPoint.metrics.hcfa, currentPoint.metrics.hcfa, ageM, false, "hcfa");
      if (cHc) alerts.push(cHc);
    }
  }

  return sortAndDedupeAlerts(alerts);
}

function computeMetricTrend(prevMetric, currMetric) {
  if (
    !prevMetric || !currMetric ||
    prevMetric.z_score === null || currMetric.z_score === null ||
    prevMetric.out_of_range || currMetric.out_of_range
  ) {
    return null;
  }
  if (prevMetric.standard && currMetric.standard && prevMetric.standard !== currMetric.standard) {
    return {
      direction: "stable",
      delta_z: roundTo(currMetric.z_score - prevMetric.z_score, 2),
      delta_percentile:
        prevMetric.percentile !== null && currMetric.percentile !== null
          ? roundTo(currMetric.percentile - prevMetric.percentile, 1)
          : null,
      standard_switched: true,
    };
  }
  const dz = currMetric.z_score - prevMetric.z_score;
  const dp =
    prevMetric.percentile !== null && currMetric.percentile !== null
      ? roundTo(currMetric.percentile - prevMetric.percentile, 1)
      : null;

  let direction = "stable";
  if (dz >= 0.15) direction = "up";
  else if (dz <= -0.15) direction = "down";

  return { direction, delta_z: roundTo(dz, 2), delta_percentile: dp, standard_switched: false };
}

export function analyzeChildSeries(child, measurements = [], options = {}) {
  if (!child || typeof child !== "object") {
    throw new Error("ملف الطفل غير صالح لتحليل السلسلة الزمنية.");
  }
  const tables = options.tablesOverride || getReferenceTables();
  if (!tables) {
    throw new Error("الجداول المرجعية WHO/CDC غير محمّلة بعد. يجب استدعاء loadReferenceTables() أولاً.");
  }

  const mph = computeMidParentalHeight(child.sex, child.father_height_cm, child.mother_height_cm);

  const sortedRecords = (Array.isArray(measurements) ? measurements : [])
    .filter((rec) => rec && !rec.deleted && parseIsoDateUTC(rec.date) !== null)
    .sort((a, b) => {
      const dateCmp = String(a.date).localeCompare(String(b.date));
      if (dateCmp !== 0) return dateCmp;
      return String(a.created_at || "").localeCompare(String(b.created_at || ""));
    });

  const points = [];
  let lastValidWeightPoint = null;
  let lastValidHeightPoint = null;
  let lastValidPropPoint = null;
  let lastValidHcPoint = null;

  for (let i = 0; i < sortedRecords.length; i += 1) {
    const rec = sortedRecords[i];
    const age = computeAges(child.birth_date, rec.date, child.gestational_age_weeks);
    const evaluated = evaluateMeasurement(child, rec, age, tables);

    const prevOverall = points.length > 0 ? points[points.length - 1] : null;
    const baseVel = computeVelocity(prevOverall, rec);
    const weightVel = lastValidWeightPoint ? computeVelocity(lastValidWeightPoint, rec) : baseVel;
    const heightVel = lastValidHeightPoint ? computeVelocity(lastValidHeightPoint, rec) : baseVel;
    const hcVel = lastValidHcPoint ? computeVelocity(lastValidHcPoint, rec) : baseVel;

    const velocity = {
      delta_days: baseVel.delta_days,
      weight_delta_days: weightVel.delta_days,
      weight_gain_g_per_day: weightVel.weight_gain_g_per_day,
      weight_gain_kg_per_year: weightVel.weight_gain_kg_per_year,
      weight_status: weightVel.weight_status,
      height_delta_days: heightVel.delta_days,
      height_gain_cm_per_year: heightVel.height_gain_cm_per_year,
      height_gain_cm_per_month: heightVel.height_gain_cm_per_month,
      height_status: heightVel.height_status,
      hc_delta_days: hcVel.delta_days,
      hc_gain_cm_per_month: hcVel.hc_gain_cm_per_month,
      hc_status: hcVel.hc_status,
      note_ar: weightVel.note_ar || heightVel.note_ar || hcVel.note_ar || baseVel.note_ar || null,
      note_en: weightVel.note_en || heightVel.note_en || hcVel.note_en || baseVel.note_en || null,
    };

    const point = {
      measurement_id: evaluated.measurement_id,
      date: rec.date,
      record: rec,
      age,
      is_valid: evaluated.is_valid,
      error_code: evaluated.error_code,
      age_months_chronological: evaluated.age_months_chronological,
      age_months_effective: evaluated.age_months_effective,
      corrected_age_applied: evaluated.corrected_age_applied,
      reference_standard: evaluated.reference_standard,
      metrics: evaluated.metrics,
      velocity,
      trends: { wfa: null, height: null, proportion: null, hcfa: null },
      alerts: [],
      highest_severity: "normal",
    };

    if (point.is_valid) {
      const pointAlerts = [...evaluateThresholds(point.metrics, point.age_months_effective)];

      if (point.metrics.wfa && lastValidWeightPoint) {
        const switched =
          lastValidWeightPoint.reference_standard === "WHO_2006" &&
          point.reference_standard === "CDC_2000";
        const a = detectCrossingPercentiles(lastValidWeightPoint.metrics.wfa, point.metrics.wfa, point.age_months_effective, switched, "wfa");
        if (a) pointAlerts.push(a);
        point.trends.wfa = computeMetricTrend(lastValidWeightPoint.metrics.wfa, point.metrics.wfa);
      }

      const currH = getHeightMetricEntry(point.metrics);
      if (currH && lastValidHeightPoint) {
        const prevH = getHeightMetricEntry(lastValidHeightPoint.metrics);
        const switched =
          lastValidHeightPoint.reference_standard === "WHO_2006" &&
          point.reference_standard === "CDC_2000";
        if (prevH) {
          const a = detectCrossingPercentiles(prevH.metric, currH.metric, point.age_months_effective, switched, currH.key);
          if (a) pointAlerts.push(a);
          point.trends.height = computeMetricTrend(prevH.metric, currH.metric);
        }
      }

      const currProp = getProportionMetricEntry(point.metrics);
      if (currProp && lastValidPropPoint) {
        const prevProp = getProportionMetricEntry(lastValidPropPoint.metrics);
        if (prevProp && prevProp.key === currProp.key) {
          const a = detectCrossingPercentiles(prevProp.metric, currProp.metric, point.age_months_effective, false, currProp.key);
          if (a) pointAlerts.push(a);
          point.trends.proportion = computeMetricTrend(prevProp.metric, currProp.metric);
        }
      }

      if (point.metrics.hcfa && lastValidHcPoint) {
        const a = detectCrossingPercentiles(lastValidHcPoint.metrics.hcfa, point.metrics.hcfa, point.age_months_effective, false, "hcfa");
        if (a) pointAlerts.push(a);
        point.trends.hcfa = computeMetricTrend(lastValidHcPoint.metrics.hcfa, point.metrics.hcfa);
      }

      point.alerts = sortAndDedupeAlerts(pointAlerts);
      point.highest_severity = getHighestSeverity(point.alerts);

      if (point.metrics.wfa && !point.metrics.wfa.out_of_range) lastValidWeightPoint = point;
      if (currH && !currH.metric.out_of_range) lastValidHeightPoint = point;
      if (currProp && !currProp.metric.out_of_range) lastValidPropPoint = point;
      if (point.metrics.hcfa && !point.metrics.hcfa.out_of_range) lastValidHcPoint = point;
    }

    points.push(point);
  }

  const plateauAlerts = detectPlateau(points, child.sex);
  const latestPoint = points.length > 0 ? points[points.length - 1] : null;

  if (latestPoint && plateauAlerts.length > 0) {
    latestPoint.alerts = sortAndDedupeAlerts([...latestPoint.alerts, ...plateauAlerts]);
    latestPoint.highest_severity = getHighestSeverity(latestPoint.alerts);
  }

  const activeAlerts = latestPoint ? latestPoint.alerts : [];
  const overallStatus = getHighestSeverity(activeAlerts);

  return {
    child_id: child.id || null,
    child,
    mid_parental_height: mph,
    total_measurements: points.length,
    points,
    latest_point: latestPoint,
    latest_weight_point: lastValidWeightPoint,
    latest_height_point: lastValidHeightPoint,
    latest_proportion_point: lastValidPropPoint,
    latest_hc_point: lastValidHcPoint,
    active_alerts: activeAlerts,
    overall_status: overallStatus,
    summary_trends: latestPoint
      ? latestPoint.trends
      : { wfa: null, height: null, proportion: null, hcfa: null },
  };
}

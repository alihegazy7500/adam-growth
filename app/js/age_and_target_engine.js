/**
 * Task 4: Age, Preterm Corrected Age & Mid-Parental Target Height Engine
 * File: app/js/age_and_target_engine.js
 *
 * Stateless demographic and clinical preparatory calculations independent of LMS tables:
 *  - Exact UTC calendar day & decimal-month chronological age
 *  - Automatic Corrected Age for preterm infants (GA < 37 weeks) strictly under 24 months
 *  - Safe clamping & flagging for pre-term negative corrected age (PRE_TERM_NEGATIVE_AGE)
 *  - Tanner Mid-Parental Height (target ± 8.5 cm) for male/female children
 *
 * Pure ES6 Module — Zero external dependencies.
 */

export const DAYS_PER_MONTH = 30.4375; // Exact average Gregorian month (365.25 / 12)
export const PRETERM_CUTOFF_WEEKS = 37;
export const FULL_TERM_WEEKS = 40;
export const CORRECTED_AGE_MAX_MONTHS = 24.0;
export const MAX_SUPPORTED_AGE_MONTHS = 216.0; // 18 years
export const MPH_RANGE_MARGIN_CM = 8.5;

const MS_PER_DAY = 86400000;

/**
 * Parse a strict YYYY-MM-DD date string into a UTC timestamp (ms at 00:00:00Z).
 * Returns null if the format or calendar date is invalid (e.g., 2025-02-30).
 *
 * @param {string} isoDate
 * @returns {number|null}
 */
export function parseIsoDateUTC(isoDate) {
  if (typeof isoDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) {
    return null;
  }
  const [y, m, d] = isoDate.trim().split("-").map(Number);
  const ts = Date.UTC(y, m - 1, d);
  const dt = new Date(ts);
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return ts;
}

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
 * Compute exact chronological age and, when applicable, preterm corrected age.
 *
 * Rules:
 *  - Uses UTC midnight arithmetic so local timezones/DST never cause off-by-one day errors.
 *  - Decimal months = days / 30.4375 (consistent with WHO/CDC LMS conversion).
 *  - Corrected age is applied ONLY when:
 *      gestationalAgeWeeks is finite, < 37 (and >= 22), AND chronological_months < 24.0.
 *  - Formula: corrected_days = chronological_days - round((40 - GA) * 7).
 *  - If corrected_days < 0 (measurement before 40w postmenstrual term), clamps
 *    effective_days & effective_months to 0 and sets pre_term_negative_age = true
 *    (flag: "PRE_TERM_NEGATIVE_AGE").
 *
 * @param {string} birthDate - ISO YYYY-MM-DD
 * @param {string} measurementDate - ISO YYYY-MM-DD
 * @param {number|string|null|undefined} [gestationalAgeWeeks=null]
 * @returns {Object}
 */
export function computeAges(birthDate, measurementDate, gestationalAgeWeeks = null) {
  const birthTs = parseIsoDateUTC(birthDate);
  const measTs = parseIsoDateUTC(measurementDate);

  if (birthTs === null || measTs === null) {
    return {
      is_valid: false,
      error_code: "INVALID_DATE",
      chronological_days: null,
      chronological_months: null,
      corrected_days: null,
      corrected_months: null,
      raw_corrected_days: null,
      effective_days: null,
      effective_months: null,
      is_preterm: false,
      gestational_age_weeks: null,
      prematurity_weeks: 0,
      corrected_age_applied: false,
      correction_stopped_at_24m: false,
      pre_term_negative_age: false,
      status_flags: ["INVALID_DATE"],
      exceeds_18y: false,
    };
  }

  const chronologicalDays = Math.round((measTs - birthTs) / MS_PER_DAY);
  if (chronologicalDays < 0) {
    return {
      is_valid: false,
      error_code: "DATE_BEFORE_BIRTH",
      chronological_days: chronologicalDays,
      chronological_months: null,
      corrected_days: null,
      corrected_months: null,
      raw_corrected_days: null,
      effective_days: null,
      effective_months: null,
      is_preterm: false,
      gestational_age_weeks: null,
      prematurity_weeks: 0,
      corrected_age_applied: false,
      correction_stopped_at_24m: false,
      pre_term_negative_age: false,
      status_flags: ["DATE_BEFORE_BIRTH"],
      exceeds_18y: false,
    };
  }

  const chronologicalMonthsExact = chronologicalDays / DAYS_PER_MONTH;

  // Parse optional gestational age
  let ga = null;
  if (gestationalAgeWeeks !== null && gestationalAgeWeeks !== undefined && gestationalAgeWeeks !== "") {
    const parsedGa = Number(gestationalAgeWeeks);
    if (Number.isFinite(parsedGa) && parsedGa >= 22 && parsedGa <= 45) {
      ga = roundTo(parsedGa, 1);
    }
  }

  const isPreterm = ga !== null && ga < PRETERM_CUTOFF_WEEKS;
  const prematurityWeeks = isPreterm ? roundTo(FULL_TERM_WEEKS - ga, 1) : 0;
  const prematurityDays = isPreterm ? Math.round(prematurityWeeks * 7) : 0;

  let correctedAgeApplied = false;
  let correctionStoppedAt24m = false;
  let preTermNegativeAge = false;
  let rawCorrectedDays = null;
  let correctedDays = null;
  let correctedMonthsExact = null;
  let effectiveDays = chronologicalDays;
  let effectiveMonthsExact = chronologicalMonthsExact;
  const statusFlags = [];

  if (isPreterm) {
    if (chronologicalMonthsExact < CORRECTED_AGE_MAX_MONTHS) {
      correctedAgeApplied = true;
      rawCorrectedDays = chronologicalDays - prematurityDays;
      if (rawCorrectedDays < 0) {
        preTermNegativeAge = true;
        statusFlags.push("PRE_TERM_NEGATIVE_AGE");
        correctedDays = 0;
        correctedMonthsExact = 0;
      } else {
        correctedDays = rawCorrectedDays;
        correctedMonthsExact = correctedDays / DAYS_PER_MONTH;
      }
      effectiveDays = correctedDays;
      effectiveMonthsExact = correctedMonthsExact;
    } else {
      correctionStoppedAt24m = true;
      statusFlags.push("CORRECTION_STOPPED_AT_24M");
    }
  }

  const exceeds18y = effectiveMonthsExact > MAX_SUPPORTED_AGE_MONTHS;
  if (exceeds18y) {
    statusFlags.push("AGE_EXCEEDS_18Y");
  }

  return {
    is_valid: true,
    error_code: null,
    chronological_days: chronologicalDays,
    chronological_months: roundTo(chronologicalMonthsExact, 3),
    corrected_days: correctedDays,
    corrected_months: correctedMonthsExact !== null ? roundTo(correctedMonthsExact, 3) : null,
    raw_corrected_days: rawCorrectedDays,
    effective_days: effectiveDays,
    effective_months: roundTo(effectiveMonthsExact, 3),
    is_preterm: isPreterm,
    gestational_age_weeks: ga,
    prematurity_weeks: prematurityWeeks,
    corrected_age_applied: correctedAgeApplied,
    correction_stopped_at_24m: correctionStoppedAt24m,
    pre_term_negative_age: preTermNegativeAge,
    status_flags: statusFlags,
    exceeds_18y: exceeds18y,
  };
}

/**
 * Compute Tanner Mid-Parental Target Height (adult target height ± 8.5 cm).
 *
 * Formulas:
 *  - Male:   (father_height_cm + mother_height_cm + 13) / 2
 *  - Female: (father_height_cm + mother_height_cm - 13) / 2
 *
 * Returns null safely if sex is invalid or either parent's height is missing/non-positive.
 *
 * @param {"male"|"female"} sex
 * @param {number|string|null|undefined} fatherHeightCm
 * @param {number|string|null|undefined} motherHeightCm
 * @returns {Object|null}
 */
export function computeMidParentalHeight(sex, fatherHeightCm, motherHeightCm) {
  if (sex !== "male" && sex !== "female") {
    return null;
  }
  if (
    fatherHeightCm === null ||
    fatherHeightCm === undefined ||
    fatherHeightCm === "" ||
    motherHeightCm === null ||
    motherHeightCm === undefined ||
    motherHeightCm === ""
  ) {
    return null;
  }

  const father = Number(fatherHeightCm);
  const mother = Number(motherHeightCm);
  if (
    !Number.isFinite(father) ||
    !Number.isFinite(mother) ||
    father <= 0 ||
    mother <= 0
  ) {
    return null;
  }

  const sexOffset = sex === "male" ? 13 : -13;
  const targetCm = (father + mother + sexOffset) / 2;
  const minCm = targetCm - MPH_RANGE_MARGIN_CM;
  const maxCm = targetCm + MPH_RANGE_MARGIN_CM;

  return {
    sex,
    father_height_cm: roundTo(father, 1),
    mother_height_cm: roundTo(mother, 1),
    target_cm: roundTo(targetCm, 1),
    min_cm: roundTo(minCm, 1),
    max_cm: roundTo(maxCm, 1),
    margin_cm: MPH_RANGE_MARGIN_CM,
  };
}

/**
 * Format an age in decimal months into a clear Arabic display label for UI cards & tooltips.
 * Examples: "14 يوم" (< 1m), "6.5 شهر" (< 24m), "3 سنة و 4 شهر" (>= 24m).
 *
 * @param {number|null|undefined} ageMonths
 * @param {number|null|undefined} [ageDays=null]
 * @returns {string}
 */
export function formatAgeArabic(ageMonths, ageDays = null) {
  if (ageMonths === null || ageMonths === undefined || !Number.isFinite(ageMonths) || ageMonths < 0) {
    return "—";
  }
  const days =
    ageDays !== null && ageDays !== undefined && Number.isFinite(ageDays)
      ? Math.round(ageDays)
      : Math.round(ageMonths * DAYS_PER_MONTH);

  if (days < 30) {
    return days === 0 ? "حديث الولادة (0 يوم)" : `${days} يوم`;
  }
  if (ageMonths < 24) {
    const roundedM = roundTo(ageMonths, 1);
    return `${roundedM} شهر`;
  }
  const totalWholeMonths = Math.floor(ageMonths + 1e-9);
  const years = Math.floor(totalWholeMonths / 12);
  const remMonths = totalWholeMonths % 12;
  if (remMonths === 0) {
    return `${years} سنة`;
  }
  return `${years} سنة و ${remMonths} شهر`;
}

/**
 * Format an age in decimal months into a clear English display label for bilingual UI.
 * Examples: "Newborn (0 d)", "15 days", "6.5 mo", "3 yr 4 mo".
 *
 * @param {number|null|undefined} ageMonths
 * @param {number|null|undefined} [ageDays=null]
 * @returns {string}
 */
export function formatAgeEnglish(ageMonths, ageDays = null) {
  if (ageMonths === null || ageMonths === undefined || !Number.isFinite(ageMonths) || ageMonths < 0) {
    return "—";
  }
  const days =
    ageDays !== null && ageDays !== undefined && Number.isFinite(ageDays)
      ? Math.round(ageDays)
      : Math.round(ageMonths * DAYS_PER_MONTH);

  if (days < 30) {
    return days === 0 ? "Newborn (0 d)" : `${days} ${days === 1 ? "day" : "days"}`;
  }
  if (ageMonths < 24) {
    const roundedM = roundTo(ageMonths, 1);
    return `${roundedM} mo`;
  }
  const totalWholeMonths = Math.floor(ageMonths + 1e-9);
  const years = Math.floor(totalWholeMonths / 12);
  const remMonths = totalWholeMonths % 12;
  if (remMonths === 0) {
    return `${years} yr`;
  }
  return `${years} yr ${remMonths} mo`;
}

/**
 * Format an age cleanly in either Arabic ("ar") or English ("en").
 *
 * @param {number|null|undefined} ageMonths
 * @param {number|null|undefined} [ageDays=null]
 * @param {"ar"|"en"} [lang="ar"]
 * @returns {string}
 */
export function formatAge(ageMonths, ageDays = null, lang = "ar") {
  return lang === "en"
    ? formatAgeEnglish(ageMonths, ageDays)
    : formatAgeArabic(ageMonths, ageDays);
}

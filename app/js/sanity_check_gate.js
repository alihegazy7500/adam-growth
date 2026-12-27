/**
 * Task 6 (Bilingual AR/EN): Pre-Save Input Sanity Check Gate
 * File: app/js/sanity_check_gate.js
 *
 * Prevents common measurement and typing mistakes without locking out legitimate
 * clinical edge cases. Emits both Arabic (`*_ar`) and English (`*_en`) messages.
 *
 * Pure ES6 Module — Zero external dependencies.
 */

import { parseIsoDateUTC } from "./age_and_target_engine.js";
import { evaluateMeasurement, getReferenceTables } from "./lms_calculator.js";

export const SANITY_THRESHOLDS = Object.freeze({
  MAX_ALLOWED_HEIGHT_DROP_CM: 1.0,
  RAPID_WEIGHT_WINDOW_DAYS: 14,
  RAPID_WEIGHT_CHANGE_PCT: 15.0,
  EXTREME_Z_SCORE_ABS: 5.0,
  MAX_REASONABLE_WEIGHT_KG: 250.0,
  MAX_REASONABLE_HEIGHT_CM: 250.0,
  MAX_REASONABLE_HC_CM: 80.0,
});

const MS_PER_DAY = 86400000;

const METRIC_LABELS_AR = Object.freeze({
  wfa: "الوزن للعمر (Weight-for-Age)",
  lfa: "الطول مستلقيًا للعمر (Length-for-Age)",
  hfa: "الطول واقفًا للعمر (Height-for-Age)",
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

export function getLocalTodayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function inspectOptionalMetricInput(raw, maxVal) {
  if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "")) {
    return { provided: false, valid: true, value: null };
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return { provided: true, valid: false, value: null, reason: "NOT_A_NUMBER" };
  }
  if (num <= 0) {
    return { provided: true, valid: false, value: null, reason: "NON_POSITIVE" };
  }
  if (num > maxVal) {
    return { provided: true, valid: false, value: null, reason: "EXCEEDS_MAX" };
  }
  return { provided: true, valid: true, value: num };
}

function roundTo(num, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

function diffDaysIso(dateA, dateB) {
  const tsA = parseIsoDateUTC(dateA);
  const tsB = parseIsoDateUTC(dateB);
  if (tsA === null || tsB === null) return null;
  return Math.round((tsA - tsB) / MS_PER_DAY);
}

export function runSanityChecks(
  candidateRecord,
  existingRecords = [],
  child = null,
  evaluatedMetrics = null,
  options = {}
) {
  const blocking = [];
  const warnings = [];
  let sameDateRecords = [];

  if (!candidateRecord || typeof candidateRecord !== "object") {
    blocking.push({
      code: "INVALID_RECORD",
      field: "record",
      title_ar: "بيانات القياس غير صالحة",
      title_en: "Invalid Measurement Record",
      message_ar: "تعذر قراءة بيانات القياس المُدخلة.",
      message_en: "Could not read the submitted measurement data.",
    });
    return {
      can_save: false,
      requires_confirmation: false,
      blocking,
      warnings,
      same_date_records: sameDateRecords,
      checked_at: new Date().toISOString(),
    };
  }

  // 1. Hard Blocking Checks
  const dateStr = typeof candidateRecord.date === "string" ? candidateRecord.date.trim() : "";
  const candTs = parseIsoDateUTC(dateStr);
  const todayIso =
    typeof options.todayIso === "string" && parseIsoDateUTC(options.todayIso) !== null
      ? options.todayIso
      : getLocalTodayIso();
  const todayTs = parseIsoDateUTC(todayIso);

  if (candTs === null) {
    blocking.push({
      code: "INVALID_DATE",
      field: "date",
      title_ar: "تاريخ القياس غير صالح",
      title_en: "Invalid Measurement Date",
      message_ar: "يرجى إدخال تاريخ قياس صحيح بصيغة YYYY-MM-DD.",
      message_en: "Please enter a valid date in YYYY-MM-DD format.",
    });
  } else {
    if (todayTs !== null && candTs > todayTs) {
      blocking.push({
        code: "DATE_IN_FUTURE",
        field: "date",
        title_ar: "تاريخ في المستقبل",
        title_en: "Future Date Not Allowed",
        message_ar: `تاريخ القياس (${dateStr}) لا يمكن أن يكون بعد تاريخ اليوم (${todayIso}).`,
        message_en: `Measurement date (${dateStr}) cannot be in the future (after ${todayIso}).`,
        meta: { date: dateStr, today: todayIso },
      });
    }

    if (child && typeof child.birth_date === "string") {
      const birthTs = parseIsoDateUTC(child.birth_date);
      if (birthTs !== null && candTs < birthTs) {
        blocking.push({
          code: "DATE_BEFORE_BIRTH",
          field: "date",
          title_ar: "تاريخ القياس قبل الميلاد",
          title_en: "Date Precedes Date of Birth",
          message_ar: `تاريخ القياس (${dateStr}) يسبق تاريخ ميلاد الطفل (${child.birth_date}).`,
          message_en: `Measurement date (${dateStr}) is earlier than the child's birth date (${child.birth_date}).`,
          meta: { date: dateStr, birth_date: child.birth_date },
        });
      }
    }
  }

  const wCheck = inspectOptionalMetricInput(
    candidateRecord.weight_kg,
    SANITY_THRESHOLDS.MAX_REASONABLE_WEIGHT_KG
  );
  const hCheck = inspectOptionalMetricInput(
    candidateRecord.length_height_cm,
    SANITY_THRESHOLDS.MAX_REASONABLE_HEIGHT_CM
  );
  const hcCheck = inspectOptionalMetricInput(
    candidateRecord.head_circumference_cm,
    SANITY_THRESHOLDS.MAX_REASONABLE_HC_CM
  );

  if (!wCheck.valid) {
    blocking.push({
      code: wCheck.reason === "EXCEEDS_MAX" ? "VALUE_OUT_OF_BOUNDS" : "NON_POSITIVE_VALUE",
      field: "weight_kg",
      title_ar: "قيمة الوزن غير صالحة",
      title_en: "Invalid Weight Value",
      message_ar:
        wCheck.reason === "EXCEEDS_MAX"
          ? `قيمة الوزن تتجاوز الحد الأقصى المسموح (${SANITY_THRESHOLDS.MAX_REASONABLE_WEIGHT_KG} kg).`
          : "يجب أن يكون الوزن رقمًا موجبًا أكبر من الصفر.",
      message_en:
        wCheck.reason === "EXCEEDS_MAX"
          ? `Weight exceeds the maximum supported limit (${SANITY_THRESHOLDS.MAX_REASONABLE_WEIGHT_KG} kg).`
          : "Weight must be a positive number greater than zero.",
    });
  }

  if (!hCheck.valid) {
    blocking.push({
      code: hCheck.reason === "EXCEEDS_MAX" ? "VALUE_OUT_OF_BOUNDS" : "NON_POSITIVE_VALUE",
      field: "length_height_cm",
      title_ar: "قيمة الطول غير صالحة",
      title_en: "Invalid Length / Height Value",
      message_ar:
        hCheck.reason === "EXCEEDS_MAX"
          ? `قيمة الطول تتجاوز الحد الأقصى المسموح (${SANITY_THRESHOLDS.MAX_REASONABLE_HEIGHT_CM} cm).`
          : "يجب أن يكون الطول رقمًا موجبًا أكبر من الصفر.",
      message_en:
        hCheck.reason === "EXCEEDS_MAX"
          ? `Height exceeds the maximum supported limit (${SANITY_THRESHOLDS.MAX_REASONABLE_HEIGHT_CM} cm).`
          : "Length/Height must be a positive number greater than zero.",
    });
  }

  if (!hcCheck.valid) {
    blocking.push({
      code: hcCheck.reason === "EXCEEDS_MAX" ? "VALUE_OUT_OF_BOUNDS" : "NON_POSITIVE_VALUE",
      field: "head_circumference_cm",
      title_ar: "قيمة محيط الرأس غير صالحة",
      title_en: "Invalid Head Circumference Value",
      message_ar:
        hcCheck.reason === "EXCEEDS_MAX"
          ? `قيمة محيط الرأس تتجاوز الحد الأقصى المسموح (${SANITY_THRESHOLDS.MAX_REASONABLE_HC_CM} cm).`
          : "يجب أن يكون محيط الرأس رقمًا موجبًا أكبر من الصفر.",
      message_en:
        hcCheck.reason === "EXCEEDS_MAX"
          ? `Head circumference exceeds the maximum supported limit (${SANITY_THRESHOLDS.MAX_REASONABLE_HC_CM} cm).`
          : "Head circumference must be a positive number greater than zero.",
    });
  }

  if (!wCheck.provided && !hCheck.provided && !hcCheck.provided) {
    blocking.push({
      code: "EMPTY_MEASUREMENT",
      field: "measurement",
      title_ar: "لم يتم إدخال أي قياس",
      title_en: "No Measurement Entered",
      message_ar: "يرجى إدخال قيمة واحدة على الأقل (الوزن أو الطول أو محيط الرأس).",
      message_en: "Please enter at least one measurement (Weight, Length/Height, or Head Circumference).",
    });
  }

  if (blocking.length > 0) {
    return {
      can_save: false,
      requires_confirmation: false,
      blocking,
      warnings,
      same_date_records: sameDateRecords,
      checked_at: new Date().toISOString(),
    };
  }

  // 2. Chronological Context
  const candidateId = candidateRecord.id || null;
  const activeOthers = (Array.isArray(existingRecords) ? existingRecords : [])
    .filter((rec) => {
      if (!rec || rec.deleted) return false;
      if (candidateId && rec.id === candidateId) return false;
      return parseIsoDateUTC(rec.date) !== null;
    })
    .sort((a, b) => {
      const cmp = String(a.date).localeCompare(String(b.date));
      if (cmp !== 0) return cmp;
      return String(a.created_at || "").localeCompare(String(b.created_at || ""));
    });

  // 3. Same Date Warning
  sameDateRecords = activeOthers.filter((rec) => rec.date === dateStr);
  if (sameDateRecords.length > 0) {
    warnings.push({
      code: "SAME_DATE_RECORD",
      field: "date",
      title_ar: "يوجد قياس مسجّل في نفس التاريخ",
      title_en: "Existing Reading on Same Date",
      message_ar: `يوجد بالفعل ${sameDateRecords.length} قياس مسجّل بتاريخ (${dateStr}). يمكنك تعديل القياس الموجود أو التأكيد لحفظ هذا القياس كإدخال مستقل.`,
      message_en: `There is already ${sameDateRecords.length} reading recorded on (${dateStr}). You can edit the existing record or confirm to save this as a separate entry.`,
      meta: {
        date: dateStr,
        existing_ids: sameDateRecords.map((r) => r.id).filter(Boolean),
      },
    });
  }

  // 4. Height Drop / Backdated Inconsistency Warning
  if (hCheck.provided && hCheck.value !== null) {
    const prevWithHeight = [...activeOthers]
      .reverse()
      .find(
        (rec) =>
          rec.date < dateStr &&
          Number.isFinite(Number(rec.length_height_cm)) &&
          Number(rec.length_height_cm) > 0
      );

    if (prevWithHeight) {
      const prevH = Number(prevWithHeight.length_height_cm);
      const dropCm = prevH - hCheck.value;
      if (dropCm > SANITY_THRESHOLDS.MAX_ALLOWED_HEIGHT_DROP_CM + 1e-9) {
        warnings.push({
          code: "HEIGHT_DROP",
          field: "length_height_cm",
          title_ar: "الطول أقل من القراءة السابقة",
          title_en: "Height Lower Than Previous Reading",
          message_ar: `الطول المُدخل (${roundTo(hCheck.value, 1)} cm) أقل من القراءة السابقة بتاريخ ${prevWithHeight.date} (${roundTo(prevH, 1)} cm) بمقدار ${roundTo(dropCm, 1)} cm (الحد المسموح لاختلاف القياس أو الانتقال للوقوف هو ${SANITY_THRESHOLDS.MAX_ALLOWED_HEIGHT_DROP_CM} cm). هل الرقم صحيح؟`,
          message_en: `Entered height (${roundTo(hCheck.value, 1)} cm) is ${roundTo(dropCm, 1)} cm lower than the previous reading on ${prevWithHeight.date} (${roundTo(prevH, 1)} cm), exceeding the ${SANITY_THRESHOLDS.MAX_ALLOWED_HEIGHT_DROP_CM} cm tolerance. Is this value accurate?`,
          meta: {
            previous_date: prevWithHeight.date,
            previous_cm: prevH,
            current_cm: hCheck.value,
            drop_cm: roundTo(dropCm, 2),
          },
        });
      }
    }

    const nextWithHeight = activeOthers.find(
      (rec) =>
        rec.date > dateStr &&
        Number.isFinite(Number(rec.length_height_cm)) &&
        Number(rec.length_height_cm) > 0
    );

    if (nextWithHeight) {
      const nextH = Number(nextWithHeight.length_height_cm);
      const excessCm = hCheck.value - nextH;
      if (excessCm > SANITY_THRESHOLDS.MAX_ALLOWED_HEIGHT_DROP_CM + 1e-9) {
        warnings.push({
          code: "HEIGHT_HIGHER_THAN_LATER",
          field: "length_height_cm",
          title_ar: "الطول أكبر من قراءة أحدث تاريخًا",
          title_en: "Height Exceeds Later Reading",
          message_ar: `الطول المُدخل (${roundTo(hCheck.value, 1)} cm) أكبر من قراءة أحدث بتاريخ ${nextWithHeight.date} (${roundTo(nextH, 1)} cm) بمقدار ${roundTo(excessCm, 1)} cm. يرجى مراجعة الرقم أو التاريخ.`,
          message_en: `Entered height (${roundTo(hCheck.value, 1)} cm) is ${roundTo(excessCm, 1)} cm taller than a newer reading on ${nextWithHeight.date} (${roundTo(nextH, 1)} cm). Please double-check the value or date.`,
          meta: {
            later_date: nextWithHeight.date,
            later_cm: nextH,
            current_cm: hCheck.value,
            excess_cm: roundTo(excessCm, 2),
          },
        });
      }
    }
  }

  // 5. Rapid Weight Change Warning
  if (wCheck.provided && wCheck.value !== null) {
    const nearbyWeightRecords = activeOthers
      .filter(
        (rec) =>
          Number.isFinite(Number(rec.weight_kg)) &&
          Number(rec.weight_kg) > 0 &&
          Math.abs(diffDaysIso(dateStr, rec.date) ?? Infinity) <
            SANITY_THRESHOLDS.RAPID_WEIGHT_WINDOW_DAYS
      )
      .sort((a, b) => {
        const dA = Math.abs(diffDaysIso(dateStr, a.date) ?? Infinity);
        const dB = Math.abs(diffDaysIso(dateStr, b.date) ?? Infinity);
        return dA - dB;
      });

    for (const neighbor of nearbyWeightRecords) {
      const refWeight = Number(neighbor.weight_kg);
      const absDays = Math.abs(diffDaysIso(dateStr, neighbor.date) ?? 0);
      const pctChange = ((wCheck.value - refWeight) / refWeight) * 100;

      if (Math.abs(pctChange) > SANITY_THRESHOLDS.RAPID_WEIGHT_CHANGE_PCT + 1e-9) {
        const directionAr = pctChange > 0 ? "زيادة" : "نقص";
        const directionEn = pctChange > 0 ? "gain" : "loss";
        warnings.push({
          code: "RAPID_WEIGHT_CHANGE",
          field: "weight_kg",
          title_ar: "تغير مفاجئ في الوزن خلال فترة قصيرة",
          title_en: "Rapid Weight Change Over Short Interval",
          message_ar: `يوجد ${directionAr} في الوزن بنسبة ${roundTo(Math.abs(pctChange), 1)}% (${roundTo(refWeight, 2)} kg ← ${roundTo(wCheck.value, 2)} kg) خلال ${absDays} يوم مقارنة بقياس ${neighbor.date}. هل الرقم صحيح؟`,
          message_en: `Detected a ${roundTo(Math.abs(pctChange), 1)}% weight ${directionEn} (${roundTo(refWeight, 2)} kg → ${roundTo(wCheck.value, 2)} kg) over ${absDays} day(s) compared to ${neighbor.date}. Is this accurate?`,
          meta: {
            reference_date: neighbor.date,
            reference_kg: refWeight,
            current_kg: wCheck.value,
            delta_days: absDays,
            percent_change: roundTo(pctChange, 2),
          },
        });
        break;
      }
    }
  }

  // 6. Extreme Anthropometric Value (|Z-score| > 5.0)
  let evalObj = evaluatedMetrics;
  if (!evalObj && child && child.sex && child.birth_date && getReferenceTables()) {
    try {
      evalObj = evaluateMeasurement(child, {
        ...candidateRecord,
        date: dateStr,
        weight_kg: wCheck.value,
        length_height_cm: hCheck.value,
        head_circumference_cm: hcCheck.value,
      });
    } catch {
      evalObj = null;
    }
  }

  if (evalObj && evalObj.metrics && typeof evalObj.metrics === "object") {
    const metricKeys = ["wfa", "lfa", "hfa", "wfl", "bmifa", "hcfa"];
    for (const key of metricKeys) {
      const m = evalObj.metrics[key];
      if (!m || m.z_score === null || !Number.isFinite(m.z_score)) continue;
      if (Math.abs(m.z_score) > SANITY_THRESHOLDS.EXTREME_Z_SCORE_ABS + 1e-9) {
        const labelAr = METRIC_LABELS_AR[key] || key.toUpperCase();
        const labelEn = METRIC_LABELS_EN[key] || key.toUpperCase();
        const sign = m.z_score > 0 ? "+" : "";
        warnings.push({
          code: "EXTREME_Z_SCORE",
          field: key,
          title_ar: "قيمة خارج المدى الفسيولوجي المعتاد للعمر",
          title_en: "Extreme Value Outside Typical Range",
          message_ar: `مؤشر ${labelAr} سجّل قيمة متطرفة جدًا (Z-score = ${sign}${roundTo(m.z_score, 2)}، خارج ±${SANITY_THRESHOLDS.EXTREME_Z_SCORE_ABS}). يُرجى التأكد من وحدة القياس (kg / cm) ومن صحة الرقم قبل الحفظ.`,
          message_en: `${labelEn} produced an extreme Z-score (${sign}${roundTo(m.z_score, 2)}, beyond ±${SANITY_THRESHOLDS.EXTREME_Z_SCORE_ABS}). Please verify the units (kg / cm) and value before saving.`,
          meta: {
            metric: key,
            value: m.value,
            z_score: m.z_score,
            standard: m.standard || evalObj.reference_standard || null,
          },
        });
      }
    }
  }

  return {
    can_save: true,
    requires_confirmation: warnings.length > 0,
    blocking,
    warnings,
    same_date_records: sameDateRecords,
    checked_at: new Date().toISOString(),
  };
}

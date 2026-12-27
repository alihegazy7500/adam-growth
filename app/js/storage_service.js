/**
 * Task 3: Local Persistent Storage Service (IndexedDB)
 * File: app/js/storage_service.js
 *
 * Manages ChildProfile records (unlimited active profiles per updated requirement),
 * MeasurementRecord entries, soft-delete tombstones (for Smart Merge compatibility),
 * app metadata/preferences, and automatic pre-replace recovery snapshots.
 *
 * Pure ES6 Module — Zero external dependencies.
 */

export const SCHEMA_VERSION = "1.0.0";
export const APP_ID = "child-growth-tracker";
export const DB_NAME = "AdamGrowthPublicDB";
export const DB_VERSION = 1;

const STORE_CHILDREN = "children";
const STORE_MEASUREMENTS = "measurements";
const STORE_META = "meta";
const KEY_PRE_REPLACE_SNAPSHOT = "auto_pre_replace_backup";

let _dbInstance = null;
let _activeDbName = DB_NAME;

/**
 * Custom structured storage error for deterministic UI handling.
 */
export class StorageError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "StorageError";
    this.code = code;
  }
}

/**
 * Generate a standards-compliant UUID v4 with safe fallbacks for older WebViews.
 * @returns {string}
 */
export function generateUUID() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  // Last-resort RFC4122-shaped fallback
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Current UTC ISO-8601 timestamp string.
 * @returns {string}
 */
function nowIso() {
  return new Date().toISOString();
}

/**
 * Validate YYYY-MM-DD calendar date format.
 * @param {unknown} value
 * @returns {boolean}
 */
function isValidIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Coerce optional positive finite numeric field to number or null.
 * @param {unknown} value
 * @param {string} fieldName
 * @param {number} [minVal=0]
 * @param {number} [maxVal=Infinity]
 * @returns {number|null}
 */
function parseOptionalPositiveNumber(value, fieldName, minVal = 0, maxVal = Infinity) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= minVal || num > maxVal) {
    throw new StorageError(
      "INVALID_NUMBER",
      `قيمة الحقل (${fieldName}) غير صالحة.`
    );
  }
  return Math.round(num * 1000) / 1000;
}

/**
 * Wrap an IDBRequest into a Promise.
 * @template T
 * @param {IDBRequest<T>} request
 * @returns {Promise<T>}
 */
function reqToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed"));
  });
}

/**
 * Wait for an IDBTransaction to complete cleanly.
 * @param {IDBTransaction} tx
 * @returns {Promise<void>}
 */
function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted"));
  });
}

/**
 * Initialize and open the IndexedDB database.
 * Safe to call repeatedly; returns cached open handle unless dbName changes.
 *
 * @param {string} [dbName=DB_NAME]
 * @returns {Promise<IDBDatabase>}
 */
export async function initDB(dbName = DB_NAME) {
  if (typeof indexedDB === "undefined") {
    throw new StorageError(
      "INDEXEDDB_UNAVAILABLE",
      "المتصفح الحالي لا يدعم التخزين المحلي IndexedDB."
    );
  }

  if (_dbInstance && _activeDbName === dbName) {
    return _dbInstance;
  }

  if (_dbInstance && _activeDbName !== dbName) {
    closeDB();
  }

  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const database = event.target.result;

      if (!database.objectStoreNames.contains(STORE_CHILDREN)) {
        const childStore = database.createObjectStore(STORE_CHILDREN, { keyPath: "id" });
        childStore.createIndex("deleted", "deleted", { unique: false });
        childStore.createIndex("updated_at", "updated_at", { unique: false });
      }

      if (!database.objectStoreNames.contains(STORE_MEASUREMENTS)) {
        const measStore = database.createObjectStore(STORE_MEASUREMENTS, { keyPath: "id" });
        measStore.createIndex("child_id", "child_id", { unique: false });
        measStore.createIndex("date", "date", { unique: false });
        measStore.createIndex("deleted", "deleted", { unique: false });
        measStore.createIndex("updated_at", "updated_at", { unique: false });
      }

      if (!database.objectStoreNames.contains(STORE_META)) {
        database.createObjectStore(STORE_META, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Failed to open IndexedDB"));
    request.onblocked = () =>
      reject(
        new StorageError(
          "DB_BLOCKED",
          "قاعدة البيانات مفتوحة في تبويب آخر. أغلق التبويبات الأخرى وأعد المحاولة."
        )
      );
  });

  db.onversionchange = () => {
    db.close();
    if (_dbInstance === db) {
      _dbInstance = null;
    }
  };

  _dbInstance = db;
  _activeDbName = dbName;
  return db;
}

/**
 * Close the currently open IndexedDB handle (useful for clean testing/resets).
 */
export function closeDB() {
  if (_dbInstance) {
    _dbInstance.close();
    _dbInstance = null;
  }
}

/**
 * Request persistent storage permission from the browser/WebView to prevent
 * automatic eviction of offline data. Fails silently if unsupported.
 *
 * @returns {Promise<{ supported: boolean, persisted: boolean }>}
 */
export async function requestPersistentStorage() {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.storage &&
      typeof navigator.storage.persist === "function"
    ) {
      const already =
        typeof navigator.storage.persisted === "function"
          ? await navigator.storage.persisted()
          : false;
      if (already) {
        return { supported: true, persisted: true };
      }
      const granted = await navigator.storage.persist();
      return { supported: true, persisted: Boolean(granted) };
    }
  } catch {
    // Intentionally ignore storage persistence errors on restricted WebViews
  }
  return { supported: false, persisted: false };
}

// ---------------------------------------------------------------------------
// Children CRUD (Unlimited Active Profiles)
// ---------------------------------------------------------------------------

/**
 * Retrieve all active (non-deleted) child profiles sorted by creation date ascending.
 * @returns {Promise<Array<Object>>}
 */
export async function getActiveChildren() {
  const all = await getAllChildren(false);
  return all;
}

/**
 * Retrieve child profiles, optionally including soft-deleted tombstones (for backup/merge).
 * @param {boolean} [includeDeleted=false]
 * @returns {Promise<Array<Object>>}
 */
export async function getAllChildren(includeDeleted = false) {
  const db = await initDB(_activeDbName);
  const tx = db.transaction(STORE_CHILDREN, "readonly");
  const rows = await reqToPromise(tx.objectStore(STORE_CHILDREN).getAll());
  await txDone(tx);

  const filtered = includeDeleted ? rows : rows.filter((c) => !c.deleted);
  return filtered.sort((a, b) =>
    String(a.created_at || "").localeCompare(String(b.created_at || ""))
  );
}

/**
 * Fetch a single child profile by UUID.
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export async function getChildById(id) {
  if (!id) return null;
  const db = await initDB(_activeDbName);
  const tx = db.transaction(STORE_CHILDREN, "readonly");
  const record = await reqToPromise(tx.objectStore(STORE_CHILDREN).get(id));
  await txDone(tx);
  return record || null;
}

/**
 * Normalize and validate a ChildProfile object before persistence.
 * @param {Object} input
 * @param {Object|null} existing
 * @returns {Object}
 */
function normalizeChildProfile(input, existing = null) {
  if (!input || typeof input !== "object") {
    throw new StorageError("INVALID_CHILD", "بيانات ملف الطفل غير صالحة.");
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) {
    throw new StorageError("MISSING_NAME", "اسم الطفل مطلوب.");
  }

  if (input.sex !== "male" && input.sex !== "female") {
    throw new StorageError("INVALID_SEX", "يجب تحديد الجنس (ذكر أو أنثى).");
  }

  if (!isValidIsoDate(input.birth_date)) {
    throw new StorageError("INVALID_BIRTH_DATE", "تاريخ الميلاد غير صالح (YYYY-MM-DD).");
  }

  const gestationalAge = parseOptionalPositiveNumber(
    input.gestational_age_weeks,
    "gestational_age_weeks",
    21,
    45
  );
  const fatherHeight = parseOptionalPositiveNumber(
    input.father_height_cm,
    "father_height_cm",
    80,
    250
  );
  const motherHeight = parseOptionalPositiveNumber(
    input.mother_height_cm,
    "mother_height_cm",
    80,
    250
  );

  const timestamp = nowIso();
  return {
    id: (existing && existing.id) || (typeof input.id === "string" && input.id.trim()) || generateUUID(),
    name,
    sex: input.sex,
    birth_date: input.birth_date,
    gestational_age_weeks: gestationalAge,
    father_height_cm: fatherHeight,
    mother_height_cm: motherHeight,
    notes: typeof input.notes === "string" ? input.notes.trim() : "",
    created_at: (existing && existing.created_at) || input.created_at || timestamp,
    updated_at: timestamp,
    deleted: Boolean(input.deleted ?? false),
  };
}

/**
 * Create or update a child profile (no artificial cap on number of children).
 * @param {Object} childInput
 * @returns {Promise<Object>}
 */
export async function saveChild(childInput) {
  const db = await initDB(_activeDbName);
  const existing = childInput && childInput.id ? await getChildById(childInput.id) : null;
  const record = normalizeChildProfile(childInput, existing);

  const tx = db.transaction(STORE_CHILDREN, "readwrite");
  tx.objectStore(STORE_CHILDREN).put(record);
  await txDone(tx);
  return record;
}

/**
 * Soft-delete a child profile and all associated measurements atomically
 * so Smart Merge propagates deletions cleanly across family devices.
 *
 * @param {string} id
 * @returns {Promise<{ child: Object|null, deletedMeasurementsCount: number }>}
 */
export async function softDeleteChild(id) {
  if (!id) {
    return { child: null, deletedMeasurementsCount: 0 };
  }
  const db = await initDB(_activeDbName);
  const tx = db.transaction([STORE_CHILDREN, STORE_MEASUREMENTS], "readwrite");
  const childStore = tx.objectStore(STORE_CHILDREN);
  const measStore = tx.objectStore(STORE_MEASUREMENTS);

  const existing = await reqToPromise(childStore.get(id));
  if (!existing) {
    await txDone(tx);
    return { child: null, deletedMeasurementsCount: 0 };
  }

  const timestamp = nowIso();
  const updatedChild = {
    ...existing,
    deleted: true,
    updated_at: timestamp,
  };
  childStore.put(updatedChild);

  const childMeas = await reqToPromise(measStore.index("child_id").getAll(id));
  let deletedCount = 0;
  for (const m of childMeas) {
    if (!m.deleted) {
      measStore.put({
        ...m,
        deleted: true,
        updated_at: timestamp,
      });
      deletedCount += 1;
    }
  }

  await txDone(tx);
  return { child: updatedChild, deletedMeasurementsCount: deletedCount };
}

// ---------------------------------------------------------------------------
// Measurements CRUD
// ---------------------------------------------------------------------------

/**
 * Retrieve measurements for a given child, always sorted chronologically ascending.
 * @param {string} childId
 * @param {boolean} [includeDeleted=false]
 * @returns {Promise<Array<Object>>}
 */
export async function getMeasurements(childId, includeDeleted = false) {
  if (!childId) return [];
  const db = await initDB(_activeDbName);
  const tx = db.transaction(STORE_MEASUREMENTS, "readonly");
  const rows = await reqToPromise(
    tx.objectStore(STORE_MEASUREMENTS).index("child_id").getAll(childId)
  );
  await txDone(tx);

  const filtered = includeDeleted ? rows : rows.filter((m) => !m.deleted);
  return filtered.sort((a, b) => {
    const dateCmp = String(a.date || "").localeCompare(String(b.date || ""));
    if (dateCmp !== 0) return dateCmp;
    return String(a.created_at || "").localeCompare(String(b.created_at || ""));
  });
}

/**
 * Retrieve all measurements across all children (used by Backup/Export/Merge).
 * @param {boolean} [includeDeleted=false]
 * @returns {Promise<Array<Object>>}
 */
export async function getAllMeasurements(includeDeleted = false) {
  const db = await initDB(_activeDbName);
  const tx = db.transaction(STORE_MEASUREMENTS, "readonly");
  const rows = await reqToPromise(tx.objectStore(STORE_MEASUREMENTS).getAll());
  await txDone(tx);

  const filtered = includeDeleted ? rows : rows.filter((m) => !m.deleted);
  return filtered.sort((a, b) => {
    const dateCmp = String(a.date || "").localeCompare(String(b.date || ""));
    if (dateCmp !== 0) return dateCmp;
    return String(a.created_at || "").localeCompare(String(b.created_at || ""));
  });
}

/**
 * Fetch a single measurement record by UUID.
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export async function getMeasurementById(id) {
  if (!id) return null;
  const db = await initDB(_activeDbName);
  const tx = db.transaction(STORE_MEASUREMENTS, "readonly");
  const record = await reqToPromise(tx.objectStore(STORE_MEASUREMENTS).get(id));
  await txDone(tx);
  return record || null;
}

/**
 * Normalize and validate a MeasurementRecord before persistence.
 * Partial measurements are allowed as long as at least one anthropometric field is supplied.
 *
 * @param {Object} input
 * @param {Object|null} existing
 * @returns {Object}
 */
function normalizeMeasurementRecord(input, existing = null) {
  if (!input || typeof input !== "object") {
    throw new StorageError("INVALID_MEASUREMENT", "بيانات القياس غير صالحة.");
  }

  const childId = typeof input.child_id === "string" ? input.child_id.trim() : "";
  if (!childId) {
    throw new StorageError("MISSING_CHILD_ID", "يجب ربط القياس بملف طفل محدد.");
  }

  if (!isValidIsoDate(input.date)) {
    throw new StorageError("INVALID_DATE", "تاريخ القياس غير صالح (YYYY-MM-DD).");
  }

  const weightKg = parseOptionalPositiveNumber(input.weight_kg, "weight_kg", 0, 250);
  const lengthHeightCm = parseOptionalPositiveNumber(
    input.length_height_cm,
    "length_height_cm",
    0,
    250
  );
  const headCircumferenceCm = parseOptionalPositiveNumber(
    input.head_circumference_cm,
    "head_circumference_cm",
    0,
    80
  );

  if (weightKg === null && lengthHeightCm === null && headCircumferenceCm === null) {
    throw new StorageError(
      "EMPTY_MEASUREMENT",
      "يجب إدخال قياس واحد على الأقل (الوزن أو الطول أو محيط الرأس)."
    );
  }

  let posture = input.height_posture ?? null;
  if (lengthHeightCm === null) {
    posture = null;
  } else if (posture !== null && posture !== "recumbent" && posture !== "standing") {
    throw new StorageError(
      "INVALID_POSTURE",
      "وضعية قياس الطول يجب أن تكون recumbent أو standing."
    );
  }

  const timestamp = nowIso();
  return {
    id: (existing && existing.id) || (typeof input.id === "string" && input.id.trim()) || generateUUID(),
    child_id: childId,
    date: input.date,
    weight_kg: weightKg,
    length_height_cm: lengthHeightCm,
    height_posture: posture,
    head_circumference_cm: headCircumferenceCm,
    context_note: typeof input.context_note === "string" ? input.context_note.trim() : "",
    sanity_override_confirmed: Boolean(input.sanity_override_confirmed ?? false),
    created_at: (existing && existing.created_at) || input.created_at || timestamp,
    updated_at: timestamp,
    deleted: Boolean(input.deleted ?? false),
  };
}

/**
 * Create or update a measurement record.
 * Verifies the referenced child profile exists and is active.
 *
 * @param {Object} recordInput
 * @returns {Promise<Object>}
 */
export async function saveMeasurement(recordInput) {
  const db = await initDB(_activeDbName);
  const existing = recordInput && recordInput.id ? await getMeasurementById(recordInput.id) : null;
  const record = normalizeMeasurementRecord(recordInput, existing);

  const parentChild = await getChildById(record.child_id);
  if (!parentChild || parentChild.deleted) {
    throw new StorageError("CHILD_NOT_FOUND", "ملف الطفل المرتبط بالقياس غير موجود أو محذوف.");
  }

  const tx = db.transaction(STORE_MEASUREMENTS, "readwrite");
  tx.objectStore(STORE_MEASUREMENTS).put(record);
  await txDone(tx);
  return record;
}

/**
 * Soft-delete a single measurement record while preserving its tombstone for Smart Merge.
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export async function softDeleteMeasurement(id) {
  if (!id) return null;
  const db = await initDB(_activeDbName);
  const tx = db.transaction(STORE_MEASUREMENTS, "readwrite");
  const store = tx.objectStore(STORE_MEASUREMENTS);
  const existing = await reqToPromise(store.get(id));
  if (!existing) {
    await txDone(tx);
    return null;
  }

  const updated = {
    ...existing,
    deleted: true,
    updated_at: nowIso(),
  };
  store.put(updated);
  await txDone(tx);
  return updated;
}

// ---------------------------------------------------------------------------
// Metadata, Preferences & Pre-Replace Recovery Snapshots
// ---------------------------------------------------------------------------

/**
 * Read a metadata or preference entry by key.
 * @param {string} key
 * @param {*} [defaultValue=null]
 * @returns {Promise<*>}
 */
export async function getMeta(key, defaultValue = null) {
  const db = await initDB(_activeDbName);
  const tx = db.transaction(STORE_META, "readonly");
  const entry = await reqToPromise(tx.objectStore(STORE_META).get(key));
  await txDone(tx);
  return entry ? entry.value : defaultValue;
}

/**
 * Write a metadata or preference entry.
 * @param {string} key
 * @param {*} value
 * @returns {Promise<void>}
 */
export async function setMeta(key, value) {
  const db = await initDB(_activeDbName);
  const tx = db.transaction(STORE_META, "readwrite");
  tx.objectStore(STORE_META).put({
    key,
    value,
    updated_at: nowIso(),
  });
  await txDone(tx);
}

/**
 * Export full raw state (children + measurements) for backup or recovery snapshots.
 * @param {boolean} [includeDeleted=true]
 * @returns {Promise<{ children: Array<Object>, measurements: Array<Object> }>}
 */
export async function exportRawState(includeDeleted = true) {
  const [children, measurements] = await Promise.all([
    getAllChildren(includeDeleted),
    getAllMeasurements(includeDeleted),
  ]);
  return { children, measurements };
}

/**
 * Save an automatic pre-replace recovery snapshot into the meta store
 * before executing a destructive Replace All import.
 *
 * @param {Object} [payload] Optional pre-built snapshot; if omitted, captures current DB state.
 * @returns {Promise<Object>}
 */
export async function savePreReplaceSnapshot(payload = null) {
  const snapshotData = payload || (await exportRawState(true));
  const envelope = {
    schema_version: SCHEMA_VERSION,
    app_id: APP_ID,
    saved_at: nowIso(),
    children: Array.isArray(snapshotData.children) ? snapshotData.children : [],
    measurements: Array.isArray(snapshotData.measurements) ? snapshotData.measurements : [],
  };
  await setMeta(KEY_PRE_REPLACE_SNAPSHOT, envelope);
  return envelope;
}

/**
 * Inspect whether an automatic pre-replace recovery snapshot exists.
 * @returns {Promise<Object|null>}
 */
export async function getPreReplaceSnapshot() {
  return getMeta(KEY_PRE_REPLACE_SNAPSHOT, null);
}

/**
 * Atomically replace all children and measurements in IndexedDB.
 * Used by both restorePreReplaceSnapshot() and Task 9's Replace All import.
 *
 * @param {Array<Object>} children
 * @param {Array<Object>} measurements
 * @returns {Promise<{ childrenCount: number, measurementsCount: number }>}
 */
export async function bulkReplaceAll(children, measurements) {
  if (!Array.isArray(children) || !Array.isArray(measurements)) {
    throw new StorageError("INVALID_BULK_PAYLOAD", "بيانات الاستبدال غير صالحة.");
  }
  const db = await initDB(_activeDbName);
  const tx = db.transaction([STORE_CHILDREN, STORE_MEASUREMENTS], "readwrite");
  const childStore = tx.objectStore(STORE_CHILDREN);
  const measStore = tx.objectStore(STORE_MEASUREMENTS);

  childStore.clear();
  measStore.clear();

  for (const child of children) {
    childStore.put(child);
  }
  for (const meas of measurements) {
    measStore.put(meas);
  }

  await txDone(tx);
  return {
    childrenCount: children.length,
    measurementsCount: measurements.length,
  };
}

/**
 * Atomically upsert merged children and measurements into IndexedDB.
 * Used by Task 9's Smart Merge import.
 *
 * @param {Array<Object>} children
 * @param {Array<Object>} measurements
 * @returns {Promise<{ childrenUpserted: number, measurementsUpserted: number }>}
 */
export async function bulkUpsertRecords(children, measurements) {
  if (!Array.isArray(children) || !Array.isArray(measurements)) {
    throw new StorageError("INVALID_BULK_PAYLOAD", "بيانات الدمج غير صالحة.");
  }
  const db = await initDB(_activeDbName);
  const tx = db.transaction([STORE_CHILDREN, STORE_MEASUREMENTS], "readwrite");
  const childStore = tx.objectStore(STORE_CHILDREN);
  const measStore = tx.objectStore(STORE_MEASUREMENTS);

  for (const child of children) {
    childStore.put(child);
  }
  for (const meas of measurements) {
    measStore.put(meas);
  }

  await txDone(tx);
  return {
    childrenUpserted: children.length,
    measurementsUpserted: measurements.length,
  };
}

/**
 * Restore the last saved automatic pre-replace recovery snapshot atomically.
 * @returns {Promise<{ restored: boolean, saved_at?: string, childrenCount?: number, measurementsCount?: number }>}
 */
export async function restorePreReplaceSnapshot() {
  const snapshot = await getPreReplaceSnapshot();
  if (!snapshot) {
    return { restored: false };
  }
  const counts = await bulkReplaceAll(snapshot.children || [], snapshot.measurements || []);
  return {
    restored: true,
    saved_at: snapshot.saved_at,
    ...counts,
  };
}

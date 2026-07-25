// ============================================================================
// FILE: Minda_backend/src/services/sapMasterData.service.js   (NEW FILE)
// ============================================================================
//  >>> EDIT THESE IN .env (defaults below are the live JPM values you shared) <<<
//
//    SAP_ODATA_BASE_URL = https://vhjayps4ci.sap.jpmgroup.co.in:44300
//    SAP_ODATA_USER     = jfe01
//    SAP_ODATA_PASSWORD = jfe@12345
//    SAP_MASTER_SYNC_HOURS = 12          (auto pull interval)
//    SAP_ODATA_TLS_INSECURE = true       (SAP cert is self-signed on :44300)
//
//  Endpoints pulled (server-side, needs VPN/route to SAP):
//    /sap/opu/odata/sap/ZEMPLOYE_CDS/ZEMPLOYE?$format=json
//    /sap/opu/odata/sap/ZMATERIAL_MASTER_CDS/ZMATERIAL_MASTER?$format=json
//    /sap/opu/odata/sap/ZPLANT_MASTER_CDS/ZPLANT_MASTER?$format=json
//
//  Design (why it works with OR without VPN):
//    * PULL  : this server calls SAP OData on a 12h timer. If VPN is up -> cache
//              refreshes. If VPN is down -> pull fails softly, old cache stays,
//              autosuggest keeps working. Nothing breaks.
//    * PUSH  : SAP side can also POST the same JSON to our PUBLIC endpoint
//              /api/v1/sap-master/ingest (x-api-key auth). Our server is on the
//              public internet, so they don't need VPN to reach us. Data lands
//              in the same cache tables either way.
//    * READ  : autosuggest endpoints only read MSSQL cache. Zero SAP dependency.
// ============================================================================
import axios from "axios";
import https from "https";
import { Op } from "sequelize";
import { sequelize } from "../sequelize.js";
import { config } from "../config.js";
import { logger } from "../utils/logger.js";
import {
  SapEmployeeModel,
  SapMaterialModel,
  SapPlantModel,
  SapSyncRunModel,
} from "../models/sapMasterData.model.js";
import { BadRequestError } from "../utils/errorHandler.js";
import { PlantModel } from "../models/plant.modal.js";

// ---------------------------------------------------------------------------
// OData paths (relative to SAP_ODATA_BASE_URL) — change here if SAP renames CDS
// ---------------------------------------------------------------------------
const ODATA_PATHS = {
  EMPLOYEE: "/sap/opu/odata/sap/ZEMPLOYE_CDS/ZEMPLOYE?$format=json",
  MATERIAL: "/sap/opu/odata/sap/ZMATERIAL_MASTER_CDS/ZMATERIAL_MASTER?$format=json",
  PLANT: "/sap/opu/odata/sap/ZPLANT_MASTER_CDS/ZPLANT_MASTER?$format=json",
};

const CHUNK = 200; // bulkCreate batch size (MSSQL 2100-param limit safe)

// SAP portal uses a self-signed cert on :44300 — same as Thunder Client's
// "SSL verification off". SAP_ODATA_TLS_INSECURE=true (default) skips cert check.
const insecure = String(config.SAP_ODATA_TLS_INSECURE ?? "true").toLowerCase() === "true";
const sapAgent = new https.Agent({ rejectUnauthorized: !insecure, keepAlive: true });

const sapHttp = axios.create({
  baseURL: config.SAP_ODATA_BASE_URL,
  httpsAgent: sapAgent,
  auth: { username: config.SAP_ODATA_USER, password: config.SAP_ODATA_PASSWORD },
  timeout: 1000 * 60 * 5, // material master is ~87 MB — give it 5 min
  maxContentLength: Infinity,
  maxBodyLength: Infinity,
  headers: { Accept: "application/json" },
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
/** SAP OData v2 date "/Date(1712707200000)/" -> JS Date (or null). */
export const parseODataDate = (v) => {
  if (!v) return null;
  if (v instanceof Date) return v;
  const m = /\/Date\((-?\d+)([+-]\d{4})?\)\//.exec(String(v));
  if (m) return new Date(Number(m[1]));
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Accepts full OData body ({d:{results:[]}}) or a plain array. */
const extractResults = (body) => {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.d?.results)) return body.d.results;
  if (Array.isArray(body?.results)) return body.results;
  if (Array.isArray(body?.data)) return body.data;
  return [];
};

const chunked = (arr, size) => {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
};

const logRun = async (entity, mode, status, rows, message = null) => {
  try {
    await SapSyncRunModel.create({ entity, mode, status, rows, message });
  } catch (e) {
    logger.error(`sapSyncRun log failed: ${e.message}`);
  }
};

// ---------------------------------------------------------------------------
// Row mappers: SAP field names -> local columns
// ---------------------------------------------------------------------------
const mapEmployee = (r, source) => ({
  emp_code: String(r.EMP_CODE ?? r.emp_code ?? "").trim(),
  emp_name: String(r.EMP_NAME ?? r.emp_name ?? "").trim(),
  company_code: r.COMPANY_CODE ?? r.company_code ?? null,
  source,
  synced_at: new Date(),
});

const mapMaterial = (r, source) => ({
  material_code: String(r.MATERIAL_CODE ?? r.material_code ?? "").trim(),
  plant: String(r.PLANT ?? r.plant ?? "").trim(),
  material_description: r.MATERIAL_DESCRIPTION ?? r.material_description ?? null,
  material_type: r.MATERIAL_TYPE ?? r.material_type ?? null,
  hsn_code: r.HSN_CODE ?? r.hsn_code ?? null,
  uom: r.UOM ?? r.uom ?? null,
  storage_location: r.STORAGE_LOCATION ?? r.storage_location ?? null,
  created_on: parseODataDate(r.CREATED_ON ?? r.created_on),
  created_by: r.CREATED_BY ?? r.created_by ?? null,
  changed_on: parseODataDate(r.CHANGE_ON ?? r.changed_on),
  changed_by: r.CHANGE_BY ?? r.changed_by ?? null,
  source,
  synced_at: new Date(),
});

const mapPlant = (r, source) => ({
  plant_code: String(r.PLANT_CODE ?? r.plant_code ?? "").trim(),
  plant_name1: r.PLANT_NAME1 ?? r.plant_name1 ?? null,
  plant_name2: r.PLANT_NAME2 ?? r.plant_name2 ?? null,
  plant_address: r.PLANT_ADDRESS ?? r.plant_address ?? null,
  pincode: r.PINCODE ?? r.pincode ?? null,
  search_term: r.SEARCH_TERM ?? r.search_term ?? null,
  source,
  synced_at: new Date(),
});

const ENTITY_DEFS = {
  EMPLOYEE: {
    model: SapEmployeeModel,
    map: mapEmployee,
    table: "sap_employees",
    stage: "sap_employees_stage",
    pk: ["emp_code"],
    cols: ["emp_code", "emp_name", "company_code", "source", "synced_at", "createdAt", "updatedAt"],
  },
  MATERIAL: {
    model: SapMaterialModel,
    map: mapMaterial,
    table: "sap_materials",
    stage: "sap_materials_stage",
    pk: ["material_code", "plant"],
    cols: [
      "material_code", "plant", "material_description", "material_type",
      "hsn_code", "uom", "storage_location", "created_on", "created_by",
      "changed_on", "changed_by", "source", "synced_at", "createdAt", "updatedAt",
    ],
  },
  PLANT: {
    model: SapPlantModel,
    map: mapPlant,
    table: "sap_plants",
    stage: "sap_plants_stage",
    pk: ["plant_code"],
    cols: [
      "plant_code", "plant_name1", "plant_name2", "plant_address",
      "pincode", "search_term", "source", "synced_at", "createdAt", "updatedAt",
    ],
  },
};

/** Detect entity from a sample row's keys (used when PUSH body has no `entity`). */
export const detectEntity = (row) => {
  if (!row || typeof row !== "object") return null;
  const keys = Object.keys(row).map((k) => k.toUpperCase());
  if (keys.includes("EMP_CODE")) return "EMPLOYEE";
  if (keys.includes("MATERIAL_CODE")) return "MATERIAL";
  if (keys.includes("PLANT_CODE") && keys.includes("PLANT_NAME1")) return "PLANT";
  return null;
};

// ---------------------------------------------------------------------------
// UPSERT — shared by PULL and PUSH.
//
// MSSQL does NOT support sequelize's `updateOnDuplicate`, so we do it the SQL
// Server way: bulk-load the batch into a staging table, then one MERGE into the
// target. Fast enough for the ~120k-row material master, and atomic per batch.
//
// MSSQL caps a statement at 2100 parameters, so INSERT batches are sized to
// floor(2000 / column_count) rows.
// ---------------------------------------------------------------------------

// One MERGE at a time per entity — the staging table is shared, so concurrent
// runs (12h worker + a manual /sap-master/sync) must not interleave.
const entityLocks = {};
const withEntityLock = async (entity, fn) => {
  const prev = entityLocks[entity] || Promise.resolve();
  let release;
  entityLocks[entity] = new Promise((r) => (release = r));
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
  }
};

export const upsertSapRows = async (entity, rawRows, source = "PUSH") => {
  const def = ENTITY_DEFS[entity];
  if (!def) throw new BadRequestError(`Unknown entity '${entity}'`, "upsertSapRows()");

  const now = new Date();

  // Dedupe on the primary key inside the batch — SAP sends the same material
  // for several plants, and MERGE errors if the source has duplicate keys.
  const seen = new Map();
  for (const r of rawRows) {
    const mapped = def.map(r, source);
    if (!def.pk.every((k) => mapped[k])) continue; // skip rows missing PK values
    mapped.createdAt = now;
    mapped.updatedAt = now;
    seen.set(def.pk.map((k) => mapped[k]).join("||"), mapped); // last one wins
  }
  const rows = [...seen.values()];
  if (!rows.length) return { received: rawRows.length, upserted: 0 };

  const { table, stage, cols, pk } = def;
  const nonPk = cols.filter((c) => !pk.includes(c) && c !== "createdAt");
  const batchSize = Math.max(1, Math.floor(2000 / cols.length));

  return withEntityLock(entity, async () => {
    // 1. Empty the staging table.
    await sequelize.query(`TRUNCATE TABLE [${stage}];`);

    // 2. Bulk-load this batch into staging (parameterised, chunked).
    const colList = cols.map((c) => `[${c}]`).join(", ");
    for (const batch of chunked(rows, batchSize)) {
      const values = [];
      const params = [];
      for (const row of batch) {
        values.push(`(${cols.map(() => "?").join(", ")})`);
        for (const c of cols) params.push(row[c] ?? null);
      }
      await sequelize.query(
        `INSERT INTO [${stage}] (${colList}) VALUES ${values.join(", ")};`,
        { replacements: params }
      );
    }

    // 3. One MERGE: update what exists, insert what doesn't.
    const onClause = pk.map((k) => `t.[${k}] = s.[${k}]`).join(" AND ");
    const setClause = nonPk.map((c) => `t.[${c}] = s.[${c}]`).join(", ");
    await sequelize.query(`
      MERGE [${table}] AS t
      USING [${stage}] AS s
        ON ${onClause}
      WHEN MATCHED THEN UPDATE SET ${setClause}
      WHEN NOT MATCHED THEN INSERT (${colList}) VALUES (${cols.map((c) => `s.[${c}]`).join(", ")});
    `);

    // 4. Leave staging empty so it never holds a stale copy of the data.
    await sequelize.query(`TRUNCATE TABLE [${stage}];`);

    return { received: rawRows.length, upserted: rows.length };
  });
};

// ---------------------------------------------------------------------------
// PULL — server calls SAP OData (works only when VPN/route to SAP is up).
// Fails SOFT: logs the error, keeps old cache, never throws to the caller
// unless `strict` (manual sync button) is requested.
// ---------------------------------------------------------------------------
export const pullEntityFromSap = async (entity) => {
  const path = ODATA_PATHS[entity];
  const started = Date.now();
  const res = await sapHttp.get(path);
  const rows = extractResults(res.data);
  const { upserted } = await upsertSapRows(entity, rows, "PULL");
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  logger.info(`SAP pull ${entity}: ${rows.length} rows -> ${upserted} upserted in ${secs}s`);
  await logRun(entity, "PULL", "OK", upserted);
  return { entity, fetched: rows.length, upserted, seconds: Number(secs) };
};

export const pullAllFromSap = async ({ strict = false } = {}) => {
  const results = {};
  for (const entity of Object.keys(ODATA_PATHS)) {
    try {
      results[entity] = await pullEntityFromSap(entity);
    } catch (e) {
      // Distinguish "couldn't reach SAP" from "reached SAP but the DB write
      // failed" — they need completely different fixes.
      const netCodes = ["ETIMEDOUT", "ECONNREFUSED", "ENOTFOUND", "EHOSTUNREACH", "ECONNRESET"];
      let msg;
      let where;
      if (e?.response) {
        msg = `HTTP ${e.response.status} ${e.response.statusText}`;
        where = "SAP rejected the request (check SAP_ODATA_USER / PASSWORD)";
      } else if (netCodes.includes(e?.code)) {
        msg = e.code;
        where = "SAP unreachable — VPN down or route blocked";
      } else {
        msg = e?.message || "unknown";
        where = "fetched from SAP but local DB write failed";
      }
      logger.error(`SAP pull ${entity} FAILED [${where}]: ${msg}`);
      await logRun(entity, "PULL", "FAILED", 0, msg);
      results[entity] = { entity, error: msg };
      if (strict) throw new BadRequestError(`SAP pull ${entity} failed: ${msg}`, "pullAllFromSap()");
    }
  }
  return results;
};

// ---------------------------------------------------------------------------
// PUSH ingest — SAP side POSTs data to our public server (no VPN needed).
// Body shapes accepted:
//   { entity: "EMPLOYEE"|"MATERIAL"|"PLANT", data: [ {...}, ... ] }
//   { d: { results: [ ... ] } }            <- raw OData body forwarded as-is
//   [ {...}, {...} ]                       <- bare array (entity auto-detected)
// ---------------------------------------------------------------------------
export const ingestPushedSapData = async (body, entityHint) => {
  const rows = extractResults(body?.data !== undefined ? body.data : body);
  if (!rows.length) {
    throw new BadRequestError(
      "No rows found. Send { entity, data: [...] } or the raw OData { d: { results: [...] } } body.",
      "ingestPushedSapData()"
    );
  }
  const entity = (body?.entity || entityHint || detectEntity(rows[0]) || "").toUpperCase();
  if (!ENTITY_DEFS[entity]) {
    throw new BadRequestError(
      "Could not detect entity. Pass entity=EMPLOYEE|MATERIAL|PLANT in body or query.",
      "ingestPushedSapData()"
    );
  }
  const result = await upsertSapRows(entity, rows, "PUSH");
  await logRun(entity, "PUSH", "OK", result.upserted);
  logger.info(`SAP push ingest ${entity}: received ${result.received}, upserted ${result.upserted}`);
  return { entity, ...result };
};

// ---------------------------------------------------------------------------
// AUTOSUGGEST search — reads local cache only. `q` matches code OR name.
// ---------------------------------------------------------------------------
const like = (q) => ({ [Op.like]: `%${q}%` });

export const searchEmployeesService = async ({ q = "", limit = 20 }) => {
  const take = Math.min(Number(limit) || 20, 50);
  const where = q
    ? { [Op.or]: [{ emp_code: like(q) }, { emp_name: like(q) }] }
    : {};
  const rows = await SapEmployeeModel.findAll({
    where, limit: take, order: [["emp_name", "ASC"]],
    attributes: ["emp_code", "emp_name", "company_code"],
  });
  // NOTE: SAP's employee master carries no plant, only COMPANY_CODE, so this
  // list cannot be plant-scoped the way materials/plants are.
  const data = rows.map((r) => ({
    value: r.emp_code,
    label: `${r.emp_name} (${r.emp_code})`,
    ...r.toJSON(),
  }));
  return { data, notice: null };
};

/**
 * The SAP plant codes this user is allowed to see = the plant_code of their
 * employee_plant + additional_plants. Returns [] if they have no plant mapped.
 * Admins bypass this entirely (the controller passes allowedPlants = null).
 */
export const resolveUserPlantCodes = async (currentUser) => {
  if (!currentUser) return [];
  const extra = Array.isArray(currentUser.additional_plants) ? currentUser.additional_plants : [];
  const ids = [currentUser.employee_plant, ...extra].filter(Boolean);
  if (!ids.length) return [];
  const rows = await PlantModel.findAll({
    where: { _id: { [Op.in]: ids } },
    attributes: ["plant_code"],
  });
  return [...new Set(rows.map((r) => (r.plant_code || "").trim()).filter(Boolean))];
};

/**
 * Material search.
 *
 * `allowedPlants` is the SECURITY boundary and is applied server-side:
 *   null  -> admin, no restriction
 *   []    -> user has no plant mapped to SAP; return nothing (not everything)
 *   [...] -> results are forced into these plant codes, whatever the client asks
 *
 * `plant` is the UX filter (the plant the operator picked on the form). It can
 * only ever narrow within allowedPlants — never widen past it.
 */
export const searchMaterialsService = async ({ q = "", plant, limit = 20, allowedPlants = null }) => {
  const take = Math.min(Number(limit) || 20, 50);
  const where = {};
  const scoped = Array.isArray(allowedPlants);

  if (scoped && allowedPlants.length === 0) {
    return {
      data: [],
      notice: "Your account has no plant mapped to SAP. Ask an admin to set the plant code.",
    };
  }

  const requested = plant ? String(plant).trim() : null;
  if (requested) {
    if (scoped && !allowedPlants.includes(requested)) {
      return { data: [], notice: "You do not have access to that plant." };
    }
    where.plant = requested;
  } else if (scoped) {
    where.plant = { [Op.in]: allowedPlants };
  }

  if (q) {
    where[Op.or] = [{ material_code: like(q) }, { material_description: like(q) }];
  }

  const rows = await SapMaterialModel.findAll({
    where, limit: take, order: [["material_code", "ASC"]],
    attributes: ["material_code", "plant", "material_description", "material_type", "hsn_code", "uom"],
  });

  const data = rows.map((r) => ({
    value: r.material_code,
    label: `${r.material_code} — ${r.material_description ?? ""}`.trim(),
    ...r.toJSON(),
  }));

  // Scoped, nothing found, and no search text -> almost always a code-mapping
  // problem rather than an empty master. Say so instead of showing "no results".
  const notice =
    scoped && data.length === 0 && !q
      ? `No SAP material found for your plant code(s): ${allowedPlants.join(", ")}. Check that these match SAP's plant codes.`
      : null;

  return { data, notice };
};

/** Plant search — same scoping rule as materials. */
export const searchPlantsService = async ({ q = "", limit = 20, allowedPlants = null }) => {
  const take = Math.min(Number(limit) || 20, 50);
  const scoped = Array.isArray(allowedPlants);

  if (scoped && allowedPlants.length === 0) {
    return {
      data: [],
      notice: "Your account has no plant mapped to SAP. Ask an admin to set the plant code.",
    };
  }

  const where = {};
  if (scoped) where.plant_code = { [Op.in]: allowedPlants };
  if (q) {
    where[Op.or] = [
      { plant_code: like(q) }, { plant_name1: like(q) },
      { plant_name2: like(q) }, { search_term: like(q) },
    ];
  }

  const rows = await SapPlantModel.findAll({
    where, limit: take, order: [["plant_code", "ASC"]],
    attributes: ["plant_code", "plant_name1", "plant_name2", "plant_address", "pincode", "search_term"],
  });

  const data = rows.map((r) => ({
    value: r.plant_code,
    label: `${r.plant_code} — ${r.plant_name1 ?? ""} ${r.plant_name2 ?? ""}`.trim(),
    ...r.toJSON(),
  }));

  return { data, notice: null };
};

// ---------------------------------------------------------------------------
// STATUS — cache counts + last sync run per entity (for the admin screen).
// ---------------------------------------------------------------------------
export const sapMasterStatusService = async () => {
  const [employees, materials, plants] = await Promise.all([
    SapEmployeeModel.count(),
    SapMaterialModel.count(),
    SapPlantModel.count(),
  ]);
  const lastRuns = await SapSyncRunModel.findAll({
    order: [["createdAt", "DESC"]], limit: 12, raw: true,
  });
  return { counts: { employees, materials, plants }, last_runs: lastRuns };
};

// ---------------------------------------------------------------------------
// Boot: ensure tables exist + add template_fields.fill_from column (idempotent,
// no migration file needed) + start the 12h auto-pull worker.
// ---------------------------------------------------------------------------
export const ensureSapMasterTables = async () => {
  await SapEmployeeModel.sync();
  await SapMaterialModel.sync();
  await SapPlantModel.sync();
  await SapSyncRunModel.sync();

  // Staging tables for the MERGE-based upsert (MSSQL has no updateOnDuplicate).
  // "SELECT TOP 0 * INTO" copies the exact column layout of the target table, so
  // they can never drift out of sync with the models.
  for (const [target, stage] of [
    ["sap_employees", "sap_employees_stage"],
    ["sap_materials", "sap_materials_stage"],
    ["sap_plants", "sap_plants_stage"],
  ]) {
    await sequelize.query(`
      IF OBJECT_ID('${stage}', 'U') IS NULL
        SELECT TOP 0 * INTO [${stage}] FROM [${target}];
    `);
  }

  // Indexes created here (not in the model `indexes` option) so the app's global
  // sequelize.sync() never tries to create a table and its indexes in one pass —
  // that combination fails on MSSQL. Each statement is guarded, so re-running is
  // a no-op.
  const idx = [
    ["IX_sap_employees_emp_name", "sap_employees", "emp_name"],
    ["IX_sap_materials_description", "sap_materials", "material_description"],
    ["IX_sap_materials_plant", "sap_materials", "plant"],
    ["IX_sap_plants_name1", "sap_plants", "plant_name1"],
    ["IX_sap_plants_search_term", "sap_plants", "search_term"],
  ];
  for (const [name, table, column] of idx) {
    try {
      await sequelize.query(`
        IF OBJECT_ID('${table}', 'U') IS NOT NULL
           AND COL_LENGTH('${table}', '${column}') IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = '${name}' AND object_id = OBJECT_ID('${table}'))
          CREATE INDEX [${name}] ON [${table}] ([${column}]);
      `);
    } catch (e) {
      // Index is a performance nicety, not a correctness requirement — never
      // let it block boot.
      logger.error(`SAP index ${name} skipped: ${e.message}`);
    }
  }

  // fill_from on template_fields: which SAP source auto-suggests this field.
  await sequelize.query(`
    IF COL_LENGTH('template_fields', 'fill_from') IS NULL
      ALTER TABLE template_fields ADD fill_from NVARCHAR(30) NULL;
  `);
  logger.info("SAP master tables ready (sap_employees / sap_materials / sap_plants) + template_fields.fill_from ensured.");
};

let workerStarted = false;
export const startSapMasterSyncWorker = () => {
  if (workerStarted) return;
  workerStarted = true;

  const hours = Number(config.SAP_MASTER_SYNC_HOURS) > 0 ? Number(config.SAP_MASTER_SYNC_HOURS) : 12;
  const intervalMs = hours * 60 * 60 * 1000;

  const run = async () => {
    try {
      await pullAllFromSap(); // soft-fail per entity inside
    } catch (e) {
      logger.error(`SAP master sync worker run failed: ${e.message}`);
    }
  };

  (async () => {
    try {
      await ensureSapMasterTables();
    } catch (e) {
      logger.error(`ensureSapMasterTables failed: ${e.message}`);
    }
    // First pull ~15s after boot (let DB/pool settle), then every N hours.
    setTimeout(run, 15 * 1000);
    setInterval(run, intervalMs);
    logger.info(`SAP master sync worker started (every ${hours}h; pull is soft-fail when VPN is down).`);
  })();
};
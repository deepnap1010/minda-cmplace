// ============================================================================
// FILE: Minda_backend/apply-sap-patch.mjs   (one-time helper — chalane ke baad delete kar sakte ho)
// ============================================================================
// Minda_backend folder se chalao:   node apply-sap-patch.mjs
//
// Ye 5 files ke SAP-related edits apply karta hai:
//   src/config.js                        (+ SAP_ODATA_* env reading)
//   src/routes.js                        (+ /sap-master mount)
//   src/server.js                        (+ startSapMasterSyncWorker)
//   src/models/templateField.model.js    (+ fill_from column)
//   src/services/templateMaster.service.js (fill_from save in add/update field)
//
// IDEMPOTENT hai — dobara chalao toh "already patched" bolega, kuch nahi todega.
// Har file ka .bak backup bhi banata hai.
// ============================================================================
import fs from "fs";

let failed = 0;

const patch = (path, edits, marker) => {
  if (!fs.existsSync(path)) {
    console.log(`❌ MISSING FILE: ${path}`);
    failed++;
    return;
  }
  let src = fs.readFileSync(path, "utf8");

  if (src.includes(marker)) {
    console.log(`⏭  already patched: ${path}`);
    return;
  }

  fs.writeFileSync(path + ".bak", src, "utf8");

  // File CRLF (Windows) me ho sakti hai — anchors ko uske line-ending me convert karo.
  const crlf = src.includes("\r\n");
  const fix = (s) => (crlf ? s.replace(/\r?\n/g, "\r\n") : s.replace(/\r\n/g, "\n"));

  for (const [rawFind, rawReplace] of edits) {
    const find = fix(rawFind);
    const replace = fix(rawReplace);
    if (!src.includes(find)) {
      console.log(`❌ ANCHOR NOT FOUND in ${path}\n     looking for: ${find.split("\n")[0].trim().slice(0, 70)}`);
      failed++;
      return;
    }
    src = src.replace(find, replace);
  }

  fs.writeFileSync(path, src, "utf8");
  console.log(`✅ patched: ${path}`);
};

// ---------------------------------------------------------------- config.js
patch(
  "src/config.js",
  [
    [
      "    SAP_SYNC_RETENTION_DAYS;",
      `    SAP_SYNC_RETENTION_DAYS;
    SAP_ODATA_BASE_URL;
    SAP_ODATA_USER;
    SAP_ODATA_PASSWORD;
    SAP_MASTER_SYNC_HOURS;
    SAP_ODATA_TLS_INSECURE;`,
    ],
    [
      "        this.SAP_SYNC_RETENTION_DAYS = process.env.SAP_SYNC_RETENTION_DAYS?.trim()",
      `        this.SAP_ODATA_BASE_URL = process.env.SAP_ODATA_BASE_URL?.trim() || "https://vhjayps4ci.sap.jpmgroup.co.in:44300";
        this.SAP_ODATA_USER = process.env.SAP_ODATA_USER?.trim() || "jfe01";
        this.SAP_ODATA_PASSWORD = process.env.SAP_ODATA_PASSWORD?.trim() || "jfe@12345";
        this.SAP_MASTER_SYNC_HOURS = process.env.SAP_MASTER_SYNC_HOURS?.trim() || "12";
        this.SAP_ODATA_TLS_INSECURE = process.env.SAP_ODATA_TLS_INSECURE?.trim() || "true";
        this.SAP_SYNC_RETENTION_DAYS = process.env.SAP_SYNC_RETENTION_DAYS?.trim()`,
    ],
  ],
  "SAP_ODATA_BASE_URL"
);

// ---------------------------------------------------------------- routes.js
patch(
  "src/routes.js",
  [
    [
      "import { syncFeedAccessLog } from './middleware/syncFeedAccessLog.js'",
      `import { syncFeedAccessLog } from './middleware/syncFeedAccessLog.js'

// SAP master-data cache (employees / materials / plants) — autosuggest + sync.
import SapMasterRoutes from './routes/sapMasterData.routes.js'
import { ingestSapPush } from './controller/sapMasterData.controller.js'`,
    ],
    [
      "routes.use('/sync', syncFeedAccessLog, sapSyncApiKey, TemplateSyncRoutes)",
      `routes.use('/sync', syncFeedAccessLog, sapSyncApiKey, TemplateSyncRoutes)

// SAP master data:
//  * /sap-master/ingest — SAP side PUSHES data here over the PUBLIC internet
//    (x-api-key auth). VPN not required to reach us.
//  * /sap-master/*      — UI autosuggest (login session) reads the local cache.
routes.post('/sap-master/ingest', sapSyncApiKey, ingestSapPush)
routes.use('/sap-master', Authorization, SapMasterRoutes)`,
    ],
  ],
  "sap-master"
);

// ---------------------------------------------------------------- server.js
patch(
  "src/server.js",
  [
    [
      'import { loadStages } from "./cng/cng.constants.js";',
      `import { loadStages } from "./cng/cng.constants.js";
import { startSapMasterSyncWorker } from "./services/sapMasterData.service.js";`,
    ],
    [
      "    startMachineHistoryWorker();",
      `    startMachineHistoryWorker();
    // SAP master-data cache: ensures sap_* tables + template_fields.fill_from,
    // then pulls Employee/Material/Plant every SAP_MASTER_SYNC_HOURS (default 12h).
    // Soft-fails when the VPN to SAP is down — cached data keeps serving autosuggest.
    startSapMasterSyncWorker();`,
    ],
  ],
  "startSapMasterSyncWorker"
);

// ------------------------------------------------- templateField.model.js
patch(
  "src/models/templateField.model.js",
  [
    [
      "    group_id: { type: DataTypes.UUID, allowNull: true },",
      `    // Which SAP master feeds this field's autosuggest on the fill/submission UI.
    // null = manual typing. Column is auto-added at boot by ensureSapMasterTables().
    fill_from: {
      type: DataTypes.STRING(30),
      allowNull: true,
      validate: { isIn: [["SAP_EMPLOYEE", "SAP_MATERIAL", "SAP_PLANT"]] },
    },
    group_id: { type: DataTypes.UUID, allowNull: true },`,
    ],
  ],
  "fill_from"
);

// --------------------------------------------- templateMaster.service.js
patch(
  "src/services/templateMaster.service.js",
  [
    [
      "export const addFieldToTemplateService = async (",
      `const FILL_FROM_SOURCES = ['SAP_EMPLOYEE', 'SAP_MATERIAL', 'SAP_PLANT']
const normalizeFillFrom = (v) => {
  const s = (v || '').toString().trim().toUpperCase()
  return FILL_FROM_SOURCES.includes(s) ? s : null
}

export const addFieldToTemplateService = async (`,
    ],
    [
      "    is_submission_only,\n  },\n) => {",
      "    is_submission_only,\n    fill_from,\n  },\n) => {",
    ],
    [
      "    is_submission_only: Boolean(is_submission_only),\n  })",
      "    is_submission_only: Boolean(is_submission_only),\n    fill_from: normalizeFillFrom(fill_from),\n  })",
    ],
    [
      "  { field_name, field_type, is_mandatory, dropdown_options, group_id, type, parent_id },",
      "  { field_name, field_type, is_mandatory, dropdown_options, group_id, type, parent_id, fill_from },",
    ],
    [
      "    parent_id,\n    group_id,\n    type,\n  })",
      "    parent_id,\n    group_id,\n    type,\n    fill_from: normalizeFillFrom(fill_from),\n  })",
    ],
  ],
  "normalizeFillFrom"
);

console.log(
  failed === 0
    ? "\n🎉 All done. Ab backend restart karo — 'SAP master tables ready...' line aani chahiye."
    : `\n⚠️  ${failed} file(s) failed. Upar ke messages dekho — un files ko zip se manually copy karna padega.`
);

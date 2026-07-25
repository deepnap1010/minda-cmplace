import { AsyncHandler } from "../../utils/asyncHandler.js";
import { ingestReading } from "../services/cng.service.js";

// POST /api/v1/cng/ingest — PLC / SAP machines push telemetry here. OPEN
// endpoint (no auth, no x-api-key) so any device on the network can post.
// Accepts a single reading, an array of readings, or { readings: [...] }.
//
// The readings object is DYNAMIC: whatever keys the PLC engineers send under
// `data` (or `values`/`payload`) are accepted verbatim and shown live. Both
// camelCase and snake_case keys work. Example body:
//   { "machineId":"TEST-PC-01", "machineName":"Pipe Cutting", "stageNo":1,
//     "timestamp":"2026-07-06T10:00:00Z", "data": { "Temp":220, "RPM":[1450,"rpm"] } }
export const ingest = AsyncHandler(async (req, res) => {
  const body = req.body || {};
  const list = Array.isArray(body) ? body : Array.isArray(body.readings) ? body.readings : [body];

  const results = [];
  for (const b of list) {
    results.push(
      await ingestReading({
        machineId: b.machineId || b.machine_id,
        machineName: b.machineName || b.machine_name || b.name || null,
        pipeId: b.pipeId || b.pipe_id || null,
        stageNo: b.stageNo ?? b.stage_no ?? null,
        stageName: b.stageName || b.stage_name || null,
        // dynamic readings — `data` is the PLC contract; values/payload accepted too
        values: b.data ?? b.values ?? b.payload ?? {},
        recordedAt: b.recordedAt || b.recorded_at || b.timestamp || null,
      })
    );
  }

  res.status(201).json({ message: `${results.length} reading(s) accepted`, data: results });
});

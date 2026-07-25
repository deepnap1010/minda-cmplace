// Minda_backend/src/controller/plcMachine.controller.js
import { AsyncHandler } from "../utils/asyncHandler.js";
import { PlcMachineModel } from "../models/plcMachine.model.js";
import { PlcDataModel } from "../models/plcData.model.js";

// Machine display names. Every report and dashboard identifies a machine by the
// raw device_id the PLC reports (JPM0100001); this is where that ID is given a
// name a person can read.

// GET /plc-machines — the naming table, plus any device_id seen in plc_data that
// has no row yet. Surfacing the unnamed ones matters: a new agent starts posting
// and the admin can name it here instead of first noticing an ID in a report.
export const getPlcMachines = AsyncHandler(async (_req, res) => {
  const [rows, seen] = await Promise.all([
    PlcMachineModel.findAll({ order: [["machine_label", "ASC"]] }),
    PlcDataModel.findAll({ attributes: ["device_id"], group: ["device_id"] }),
  ]);

  const known = new Set(rows.map((r) => r.device_id?.trim()?.toLowerCase()));
  const unnamed = seen
    .map((d) => d.device_id?.trim())
    .filter((id) => id && !known.has(id.toLowerCase()))
    .map((id) => ({ deviceId: id, machineLabel: null, lineNumber: null, active: true, isNamed: false }));

  const data = rows.map((r) => ({
    deviceId: r.device_id,
    machineLabel: r.machine_label,
    lineNumber: r.line_number,
    active: !!r.active,
    // The seed sets label = ID, so "named" means someone actually changed it.
    // Without this the admin cannot tell which machines still need a real name.
    isNamed: (r.machine_label || "").trim().toLowerCase() !== (r.device_id || "").trim().toLowerCase(),
  }));

  res.status(200).json({ message: "ok", data: [...data, ...unnamed] });
});

// PUT /plc-machines — name a machine. Body: { deviceId, machineLabel, lineNumber? }
export const setPlcMachine = AsyncHandler(async (req, res) => {
  const deviceId = String(req.body?.deviceId ?? "").trim();
  const machineLabel = String(req.body?.machineLabel ?? "").trim();
  const lineNumber = String(req.body?.lineNumber ?? "").trim() || null;

  if (!deviceId) {
    res.status(400).json({ message: "deviceId is required" });
    return;
  }
  // A blank label would leave the report with an empty cell where an ID used to
  // be — strictly worse than the ID. Reset by naming it back to the ID instead.
  if (!machineLabel) {
    res.status(400).json({ message: "machineLabel is required" });
    return;
  }

  const [row, created] = await PlcMachineModel.findOrCreate({
    where: { device_id: deviceId },
    defaults: { device_id: deviceId, machine_label: machineLabel, line_number: lineNumber },
  });
  if (!created) {
    row.machine_label = machineLabel;
    row.line_number = lineNumber;
    await row.save();
  }
  res.status(200).json({ message: "Machine name saved", deviceId, machineLabel, lineNumber });
});

// DELETE /plc-machines/:deviceId — drop the name; reports fall back to the ID.
export const deletePlcMachine = AsyncHandler(async (req, res) => {
  const n = await PlcMachineModel.destroy({ where: { device_id: req.params.deviceId } });
  res.status(200).json({ message: "Machine name removed", removed: n > 0 });
});
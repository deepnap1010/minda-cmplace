// Shift-start machine-validation checklists, per stage (from the process spec).
// Each item: { label, type: "bool" | "number", unit?, min?, max? }.
// A "number" item is in-spec when min <= value <= max.

const B = (label) => ({ label, type: "bool" });

// Stages 2 (Bottom Spinning) and 5 (Neck Spinning) share the same 10-point list.
const SPINNING = [
  B("Air, PNG, Oxygen & DA pressure down alarm if down"),
  B("Machine will not run if job temperature is below specification (Keyence interlocking)"),
  B("Roller operation counter with alarm"),
  B("Insert operation counter with alarm"),
  B("Vibration sensor for cutting torch working"),
  B("Reheating prevention (part ejection confirmation sensor)"),
  { label: "Job temperature when leaving IHF (pyrometer & Keyence)", type: "number", unit: "°C", min: 1000, max: 1200 },
  { label: "Job temperature when entering chuck (pyrometer & Keyence)", type: "number", unit: "°C", min: 900, max: 1000 },
  B("Magnetic reed switch for C.T. FRW/REV working"),
  B("Proximity sensor for job clamp/declamp working"),
];

// Stages 3 (Bottom Milling) and 4 (Sr. No. Marking) share the same 4-point list.
const GENERIC = [
  B("Machine guards in place and undamaged"),
  B("Fixture / clamp holding condition OK"),
  B("Tooling condition checked (wear / damage)"),
  B("Work area clean, no obstruction"),
];

export const STAGE_CHECKLISTS = {
  1: [
    B("Blade changing frequency counter with alarm"),
    B("Stopper implemented for pipe cutting length control"),
    B("Ensure sensor working condition after butting with stopper only"),
    B("Cutting torch centring"),
    { label: "Cutting torch distance", type: "number", unit: "mm", min: 0, max: 50 },
    B("Torch nozzle cleaning"),
  ],
  2: SPINNING,
  3: GENERIC,
  4: GENERIC,
  5: SPINNING,
};

export const checklistForStage = (stageNo) => STAGE_CHECKLISTS[Number(stageNo)] || [];

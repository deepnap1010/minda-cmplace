// Line-scoping helpers shared by the cut form + the per-stage selectors.
// A model/machine belongs to a line when its own `line` matches the selected
// line, OR it has no line (null/'' = shared, shows under every line). When no
// line is selected, everything is eligible.
export const belongsToLine = (item, line) =>
  !line || !item?.line || String(item.line) === String(line)

export const forLine = (items, line) => (items || []).filter((it) => belongsToLine(it, line))

// Only the active lines, as plain option strings, for a "Select line" dropdown.
export const activeLineNames = (lines) =>
  (lines || []).filter((l) => l.active !== false).map((l) => l.name)

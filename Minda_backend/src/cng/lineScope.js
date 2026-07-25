// Minda_backend/src/cng/lineScope.js
// WHICH LINES a CNG user is scoped to — the line-axis twin of operatorScope.js
// (which owns the stage axis). Pure functions, no DB: the caller loads the
// assignment rows once and passes the line names in, so a request can scope many
// lists without re-querying.
//
// THE RULE, in one place:
//   is_admin      -> 'all'   — an admin can never lock themselves out of the floor.
//   no rows       -> 'all'   — scoping is OPT-IN. Nothing changes for anyone until
//                              an admin actually assigns a line, so shipping this
//                              cannot blind an existing operator.
//   rows present  -> exactly those lines, regardless of role. The admin assigning
//                    a line IS the intent; a broad role must not silently widen it
//                    back, or the assignment would be decorative.
//
// Deliberately NOT mirrored from operatorStages(): a '/cng/live' role grant means
// "all STAGES" (supervisor), not "all lines". A supervisor assigned to Line 2
// supervises every station ON LINE 2 — that is the useful reading, and the only
// one that lets an admin scope a supervisor at all.

export const LINE_ALL = 'all'

// Normalize a line name for comparison — trims and case-folds, so "Line 1",
// "line 1" and " Line 1 " are one line. Display always uses the stored name.
const norm = (v) => String(v ?? '').trim().toLowerCase()

// user: the session user. assignedLines: string[] of cng_operator_line.line for
// that user (empty/undefined when none). Returns 'all' | string[] (stored names).
export const operatorLines = (user, assignedLines) => {
  if (user?.is_admin) return LINE_ALL
  const lines = (assignedLines || []).map((l) => String(l ?? '').trim()).filter(Boolean)
  if (!lines.length) return LINE_ALL
  // de-dupe case-insensitively but keep the first stored spelling for display
  const seen = new Set()
  const out = []
  for (const l of lines) {
    const k = norm(l)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(l)
  }
  return out
}

// May this scope see a resource carrying `line`?
// A NULL/blank line means "shared" (a model or machine that belongs to no single
// line) and stays visible to everyone — hiding shared kit would strand operators.
export const canSeeLine = (scope, line) => {
  if (scope === LINE_ALL) return true
  const ln = norm(line)
  if (!ln) return true // shared resource
  return Array.isArray(scope) && scope.some((l) => norm(l) === ln)
}

// Stricter form for WRITES (cutting a pipe onto a line, starting work on one).
// Here a blank line is NOT a free pass for a scoped operator: "no line" would
// otherwise be the hole that lets a Line-1 operator create unscoped work.
export const canWriteLine = (scope, line) => {
  if (scope === LINE_ALL) return true
  const ln = norm(line)
  if (!ln) return false
  return Array.isArray(scope) && scope.some((l) => norm(l) === ln)
}

// Human label for an operatorLines() result, for error messages.
export const linesLabel = (scope) =>
  scope === LINE_ALL ? 'all lines' : !scope?.length ? 'no line' : scope.join(', ')
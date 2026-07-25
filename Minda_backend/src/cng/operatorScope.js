// Which CNG stages a user is scoped to, derived from their role permissions.
//   "all"  -> admin, or a "/cng/live" grant (supervisor / all-stations access)
//   [n...] -> only these stage numbers, from "/cng/live/N" grants
// A single-stage operator (e.g. role has only "/cng/live/2") is scoped to [2],
// so they see only their own station's machines, queue, etc.
export const operatorStages = (u) => {
  if (u?.is_admin) return 'all'
  const perms = u?.userRole?.permissions || []
  if (perms.includes('/cng/live')) return 'all'
  const stages = perms
    .map((p) => /^\/cng\/live\/(\d+)$/.exec(String(p)))
    .filter(Boolean)
    .map((m) => Number(m[1]))
  return [...new Set(stages)].sort((a, b) => a - b)
}

// True when the user may see the given stage number.
export const canSeeStage = (u, stageNo) => {
  const stages = operatorStages(u)
  return stages === 'all' || (Array.isArray(stages) && stages.includes(Number(stageNo)))
}
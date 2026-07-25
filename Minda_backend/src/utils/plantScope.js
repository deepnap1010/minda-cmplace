// Minda_backend/src/utils/plantScope.js
// ============================================================================
// Plant-scoped admin authorization helpers (single source of truth).
//
//   super  -> is_admin           : global; may do everything, any plant.
//   plant  -> is_plant_admin      : may manage ONLY their own plant
//                                   (employee_plant); may not create admins or
//                                   touch other plants.
//   none   -> regular user        : may not manage accounts at all.
//
// Enforced on the BACKEND (controllers/services), so a plant admin cannot reach
// other plants even by calling the API directly.
// ============================================================================

export const userScope = (u) => {
  if (u?.is_admin) return { level: 'super', plantId: null }
  if (u?.is_plant_admin && u?.employee_plant) return { level: 'plant', plantId: String(u.employee_plant) }
  return { level: 'none', plantId: null }
}

// CENTRALIZED BY CLIENT POLICY (JP Minda): every account, role, department,
// company and plant is created by the SUPER ADMIN only. Plant admins keep their
// operational powers (CNG floor config, checklist export for their plant) but
// may no longer mint org structure. This file is the single source of truth for
// that policy — user.controller and role.controller both read these helpers, so
// flipping it here flips every endpoint that matters.

// May this user create/list/edit employee accounts at all? SUPER ONLY.
export const canManageEmployees = (u) => userScope(u).level === 'super'

// Org-structure writes (department / company / plant): SUPER ONLY.
export const isSuperAdmin = (u) => userScope(u).level === 'super'

// Plant filter to apply to employee queries: null = no filter (super admin),
// a plant id = restrict to that plant (plant admin). Regular users get their own
// plant too (harmless — they can't reach the manage endpoints anyway).
export const employeePlantFilter = (u) => {
  const s = userScope(u)
  return s.level === 'plant' ? s.plantId : null
}

// True when `actor` is allowed to act on the `target` user row.
//   super  -> anyone.
//   plant  -> only targets in the SAME plant, and never an admin
//             (super or plant admin) — plant admins can't manage admins.
export const canActOnUser = (actor, target) => {
  // Centralized: only the super admin acts on accounts. The plant-scoped branch
  // that used to live here is retired by client policy, not lost by accident.
  return userScope(actor).level === 'super' && !!target
}

// Sanitize a create/update payload for the given actor.
//   super  -> unchanged (may set is_admin / is_plant_admin / any plant).
//   plant  -> force employee_plant to their plant, force employee_company to
//             theirs, and STRIP any privilege-escalation fields.
export const scopeUserPayload = (actor, data = {}) => {
  // Defense in depth: even if a controller ever forgets the can-check, a
  // non-super payload dies here.
  return userScope(actor).level === 'super' ? { ...data } : null
}

// ---- Roles are plant-scoped the same way employees are ----

// May this user create/list/manage roles at all? (super or plant admin)
export const canManageRoles = canManageEmployees

// Plant filter for role queries: null (super = all) or the caller's plant id.
export const rolePlantFilter = employeePlantFilter

// May `actor` edit/delete the given `role` row?
//   super -> any role; plant -> only roles owned by their plant.
export const canActOnRole = (actor, role) => userScope(actor).level === 'super' && !!role

// Sanitize a role create/update payload: a plant admin's roles are stamped with
// their own plant/company; a super admin's payload is untouched.
export const scopeRolePayload = (actor, data = {}) =>
  userScope(actor).level === 'super' ? { ...data } : null
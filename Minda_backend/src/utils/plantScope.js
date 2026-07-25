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
// Super admin, or a plant admin acting inside their own plant. The plant branch
// was previously retired by policy; it is restored deliberately, and every rule
// below exists to make it safe rather than merely possible.
export const canManageEmployees = (u) => userScope(u).level !== 'none'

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
  if (!target) return false
  const s = userScope(actor)
  if (s.level === 'super') return true
  if (s.level !== 'plant') return false

  // Their own row is fine. Self-escalation is already impossible — the payload
  // sanitiser below strips is_admin / is_plant_admin / additional_plants and
  // stamps the plant, so there is nothing a plant admin can give themselves by
  // editing their own profile. Blocking it as well only meant they could not fix
  // their own name or email without calling a super admin, for no gain.
  const actorId = actor?._id ? String(actor._id) : null
  const targetId = target?._id ? String(target._id) : null
  const isSelf = !!actorId && !!targetId && actorId === targetId

  // Someone ELSE's admin account stays off limits. That is an account-takeover
  // route rather than an escalation one: change a peer admin's email, then run
  // password recovery to it. Nothing in the payload sanitiser prevents that,
  // so the row itself has to be refused.
  if (!isSelf && (target.is_admin || target.is_plant_admin)) return false
  if (isSelf) return true

  // Same plant, compared as strings: these are UUIDs that arrive as raw values
  // from the driver and as strings from JSON, and a loose == would treat two
  // different plants as equal if either side were ever null.
  const mine = s.plantId ? String(s.plantId) : null
  const theirs = target.employee_plant ? String(target.employee_plant) : null
  return !!mine && !!theirs && mine === theirs
}

// Sanitize a create/update payload for the given actor.
//   super  -> unchanged (may set is_admin / is_plant_admin / any plant).
//   plant  -> force employee_plant to their plant, force employee_company to
//             theirs, and STRIP any privilege-escalation fields.
export const scopeUserPayload = (actor, data = {}) => {
  const s = userScope(actor)
  if (s.level === 'super') return { ...data }
  // Defense in depth: even if a controller ever forgets the can-check, a payload
  // from someone with no scope dies here.
  if (s.level !== 'plant') return null

  const out = { ...data }
  // The privilege columns are not "validated" — they are REMOVED. Validating
  // invites the argument about which values are acceptable; there is no value a
  // plant admin may set here, so the fields never reach the update.
  delete out.is_admin
  delete out.is_plant_admin
  // additional_plants is the same escalation wearing different clothes: it grants
  // a user reach into plants the creator does not administer. registerUser's own
  // comment already said this field should be stripped — it never was.
  delete out.additional_plants
  // Plant and company are stamped, not accepted: this is what confines a plant
  // admin's reach. Without it they could create a user inside someone else's
  // plant, or move an existing one out of their own and then keep editing it.
  out.employee_plant = s.plantId
  if (actor?.employee_company) out.employee_company = actor.employee_company
  return out
}

// May `actor` put `role` on a user? Roles are the remaining escalation path:
// permissions live on the role, so assigning a role you do not own is the same
// as granting yourself its permissions. A plant admin may assign only roles
// stamped with their own plant — global roles (plant_id null) are the super
// admin's. Pure: the caller loads the role, so this stays testable and sync.
export const canAssignRole = (actor, role) => {
  const s = userScope(actor)
  if (s.level === 'super') return true
  if (s.level !== 'plant' || !role) return false

  // Their own plant's role: always fine.
  const mine = s.plantId ? String(s.plantId) : null
  const owner = role.plant_id ? String(role.plant_id) : null
  if (mine && owner && mine === owner) return true

  // Otherwise: any role is assignable EXCEPT one that hands out account
  // management the assigner does not hold.
  //
  // The previous rule here — "the role's permissions must be a subset of your
  // own" — was wrong, and wrong in the direction that breaks the normal case. It
  // treats "fewer permissions" as "less privileged", but page permissions are not
  // a hierarchy: an OPERATOR role carries /cng/live/3, which a plant admin does
  // not hold precisely because admins do not stand at stations. So the rule
  // blocked exactly the assignment the feature exists for, while allowing
  // anything the admin happened to share.
  //
  // What actually escalates is account management: /employee and /user-role are
  // the two pages that create accounts and mint roles, so granting them is
  // granting the power to grant. Everything else is operational, lives inside
  // the plant, and is plant-filtered at every read — handing an operator a
  // station is a plant admin's job, not a privilege leak.
  const ADMIN_PAGES = ['/employee', '/user-role', '/company', '/plant']
  const isAdminPage = (perm) => {
    const v = String(perm || '').trim().toLowerCase()
    return ADMIN_PAGES.some((a) => v === a || v.startsWith(`${a}/`))
  }
  const held = new Set(
    (Array.isArray(actor?.userRole?.permissions) ? actor.userRole.permissions : []).map((p) =>
      String(p).trim().toLowerCase(),
    ),
  )
  const wanted = Array.isArray(role?.permissions) ? role.permissions : []
  // Only the account-management ones have to be matched; the rest pass through.
  return wanted
    .filter(isAdminPage)
    .every((p) => held.has(String(p).trim().toLowerCase()))
}

// ---- Roles are plant-scoped the same way employees are ----

// May this user create/list/manage roles at all? (super or plant admin)
export const canManageRoles = canManageEmployees

// Plant filter for role queries: null (super = all) or the caller's plant id.
export const rolePlantFilter = employeePlantFilter

// May `actor` edit/delete the given `role` row?
//   super -> any role; plant -> only roles owned by their plant.
export const canActOnRole = (actor, role) => {
  if (!role) return false
  const s = userScope(actor)
  if (s.level === 'super') return true
  if (s.level !== 'plant') return false
  // Only roles this plant owns. A global role (plant_id null) is the super
  // admin's and stays read-only here — otherwise a plant admin could edit the
  // permissions of a role that other plants also use.
  const mine = s.plantId ? String(s.plantId) : null
  const owner = role.plant_id ? String(role.plant_id) : null
  return !!mine && !!owner && mine === owner
}

// Sanitize a role create/update payload: a plant admin's roles are stamped with
// their own plant/company; a super admin's payload is untouched.
export const scopeRolePayload = (actor, data = {}) => {
  const s = userScope(actor)
  if (s.level === 'super') return { ...data }
  if (s.level !== 'plant') return null
  // Stamped with the creator's plant, so a plant admin's roles can only ever be
  // assigned to users in that same plant (see canAssignRole). Permissions are
  // page-level and every data read is still plant-filtered underneath, so a role
  // cannot widen what its holder can actually see.
  return { ...data, plant_id: s.plantId, company_id: actor?.employee_company ?? null }
}
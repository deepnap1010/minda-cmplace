export const isAdminUser = (user) =>
  user?.is_admin === true ||
  user?.is_admin === 1 ||
  user?.is_admin === "1" ||
  user?.isAdmin === true ||
  String(user?.userRole?.name || "").toLowerCase() === "admin";

// A compliance admin: full compliance privileges (like the super admin, but
// scoped to the compliance module). Granted by giving a user a role named
// "Compliance Admin" (or "Compliance Manager"). Super admins always qualify.
// Recognised by role NAME so the super admin can simply create + assign the
// role — no per-page permission checkboxes needed.
export const isComplianceAdmin = (user) => {
  if (isAdminUser(user)) return true;
  const roleName = String(user?.userRole?.name || "").trim().toLowerCase();
  return roleName === "compliance admin" || roleName === "compliance manager";
};

// A plant-scoped admin: manages only their own plant (employee_plant). Ranks
// below the super admin (never both). Backend enforces the real boundary; this
// just drives what the UI shows/pre-fills.
export const isPlantAdmin = (user) =>
  !isAdminUser(user) &&
  (user?.is_plant_admin === true || user?.is_plant_admin === 1 || user?.is_plant_admin === "1") &&
  !!user?.employee_plant;

// The single plant a plant admin manages (else null).
export const scopedPlantId = (user) => (isPlantAdmin(user) ? user?.employee_plant || null : null);

// Extra routes a plant admin may open on top of any role permissions.
// They manage their plant's operators (/employee) and the roles to assign them (/user-role).
export const PLANT_ADMIN_ROUTES = ["/employee", "/user-role"];

export const getUserPermissions = (user) => {
  const perms = user?.userRole?.permissions;
  if (Array.isArray(perms)) return perms;
  if (typeof perms === "string") {
    try {
      return JSON.parse(perms);
    } catch {
      return [];
    }
  }
  return [];
};

const ROLE_PERMISSION_PATH_MAP = {
  Dashboard: "/",
  "User Role": "/user-role",
  Employee: "/employee",
  Company: "/company",
  "Plant Name": "/plant-name",
  Part: "/parts",
  Process: "/process",
  "Check Item": "/checkitem",
  "Inspection Data": "/checkitem-data",
  "Assembly Line": "/assembly-line",
  "Assembly Line Status": "/assembly-line-status",
  "Assigned Assembly Lines": "/assigned-assembly-lines",
  "Daily Assembly Check": "/daily-assembly-check",
  "Assembly Line Error": "/assembly-line/error",
  "Manage Template": "/template-master",
  "Template Status": "/template-status",
  "Template Approval": "/template-approve-reject",
  "Template Report": "/template-report",
  "Form Submission": "/form-submission",
  "Manage Release Group": "/release-group",
  "Manage Workflow": "/workflow",
  "Manage Documents": "/document-management",
  "My Templates": "/assigned-templates",
  "Plc Dashboard": "/plc-data/dashboard",
  "PLC Dashboard": "/plc-data/dashboard",
  "Plc-Dashboard": "/plc-data/dashboard",
  "Live Data": "/plc-data/live",
  "Live-Data": "/plc-data/live",
  "PLC Live Data": "/plc-data/live",
  Stoppage: "/plc-data/stoppage",
  Report: "/plc-data/report",
  "QC Check": "/plc-data/qc-check",
};

export const getPermissionPaths = (user) => {
  const permissionList = getUserPermissions(user);

  const normalizePermissionKey = (value) =>
    String(value)
      .trim()
      .toLowerCase()
      .replace(/[_\-\s]+/g, " ")
      .replace(/\s+/g, " ");

  const paths = permissionList
    .map((item) => {
      if (typeof item !== "string") return "";
      const value = item.trim();
      if (!value) return "";
      if (value.startsWith("/")) return value;

      return (
        ROLE_PERMISSION_PATH_MAP[value] ||
        ROLE_PERMISSION_PATH_MAP[normalizePermissionKey(value)] ||
        ""
      );
    })
    .filter(Boolean);

  // A stage-scoped Live Processing grant ("/cng/live/N") also lights up the
  // single "/cng/live" sidebar item (which matches child paths exactly).
  if (paths.some((p) => /^\/cng\/live\/\d+$/.test(p))) paths.push("/cng/live");

  return [...new Set(paths)];
};

export const getDefaultHomePath = (user) => {
  if (isAdminUser(user)) return "/";
  if (isPlantAdmin(user)) return "/employee";
  const permissions = getUserPermissions(user);
  const first = permissions.find((p) => typeof p === "string" && p.startsWith("/"));
  if (!first) return "/";
  // stage-scoped Live Processing ("/cng/live/N") -> the real /cng/live route
  return /^\/cng\/live\/\d+$/.test(first) ? "/cng/live" : first;
};

// Can this user open `path`? Exact match, except a stage-scoped Live Processing
// grant ("/cng/live/N") also opens the shared "/cng/live" route.
export const hasRouteAccess = (permissions, path) => {
  if (permissions.includes(path)) return true;
  if (path === "/cng/live") return permissions.some((p) => typeof p === "string" && p.startsWith("/cng/live"));
  return false;
};

// Which CNG Live-Processing stages may this user operate?
//   "all"  -> admin, or a "/cng/live" (all-stages) grant
//   [n...] -> only these 1-based stages ("/cng/live/N" grants)
//   []     -> no Live-Processing access
export const cngAllowedStages = (user) => {
  if (isAdminUser(user)) return "all";
  const perms = getUserPermissions(user);
  if (perms.includes("/cng/live")) return "all";
  const stages = perms
    .map((p) => (typeof p === "string" ? /^\/cng\/live\/(\d+)$/.exec(p) : null))
    .filter(Boolean)
    .map((m) => Number(m[1]));
  return [...new Set(stages)].sort((a, b) => a - b);
};
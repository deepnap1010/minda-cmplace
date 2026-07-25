// Minda_backend/src/utils/userSerializer.js
export const serializeUser = (user) => {
  const u = user?.toJSON ? user.toJSON() : { ...user };
  // Both admin flags are normalised the same way, and NOT with a bare Boolean():
  // the driver can hand these back as 1/0 or as the strings "1"/"0", and
  // Boolean("0") is TRUE — which would silently promote a regular operator to
  // plant admin everywhere these flags are read. is_plant_admin was previously
  // left un-normalised entirely, so it carried whatever shape the driver chose
  // straight into every permission check.
  const flag = (v) => v === true || v === 1 || v === "1";
  u.is_admin = flag(u.is_admin);
  u.is_plant_admin = flag(u.is_plant_admin);
  u.terminate = u.terminate === true || u.terminate === 1 || u.terminate === "1";
  if (u.userRole) {
    let perms = u.userRole.permissions;
    if (typeof perms === "string") {
      try {
        perms = JSON.parse(perms);
      } catch {
        perms = [];
      }
    }
    u.userRole.permissions = Array.isArray(perms) ? perms : [];
  }
  return u;
};
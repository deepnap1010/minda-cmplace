import { AsyncHandler } from "../utils/asyncHandler.js";
import {
  createRoleService,
  deleteRoleService,
  findRoleBuName,
  getAllRoleService,
  getRolesListService,
  getRoleByIdService,
  searchRoleByName,
  updateRoleService,
} from "../services/role.service.js";
import { StatusCodes } from "http-status-codes";
import { BadRequestError, UnAuthorizedError } from "../utils/errorHandler.js";
import { cacheDelByPrefix, getOrSetJSON } from "../utils/redisCache.js";
import { canManageRoles, rolePlantFilter, scopeRolePayload, canActOnRole } from "../utils/plantScope.js";

const ROLES_CACHE_PREFIX = "roles:";
// cache-key segment so a plant admin's scoped list never leaks to another scope
const scopeKey = (u) => rolePlantFilter(u) || "all";

export const createRole = AsyncHandler(async (req, res) => {
  if (!canManageRoles(req.currentUser)) {
    throw new UnAuthorizedError("You are not allowed to create roles", "createRole() method error");
  }
  // a plant admin's role is stamped with their plant/company
  const data = scopeRolePayload(req.currentUser, req.body);
  if (!data) {
    throw new UnAuthorizedError("You are not allowed to create roles", "createRole() method error");
  }

  const find = await findRoleBuName(data.name);
  if (find) {
    throw new BadRequestError("Role already exists", "createRole() method error");
  }
  const role = await createRoleService(data);
  await cacheDelByPrefix(ROLES_CACHE_PREFIX);

  res.status(201).json({
    success: true,
    message: "Role created successfully",
    data: role,
  });
});

export const getRolesList = AsyncHandler(async (req, res) => {
  let { page, limit } = req.query;
  page = parseInt(page) || 1;
  limit = parseInt(limit) || 10;
  const skip = (page - 1) * limit;
  // a plant admin only sees their own plant's roles (derived from the token)
  const plantId = rolePlantFilter(req.currentUser);
  const cacheKey = `${ROLES_CACHE_PREFIX}list:${scopeKey(req.currentUser)}:${page}:${limit}`;

  const { data: result } = await getOrSetJSON(cacheKey, 300, () =>
    getRolesListService(skip, limit, plantId)
  );

  res.status(StatusCodes.OK).json({ data: result });
});

export const updateRoleList = AsyncHandler(async (req, res) => {
  const { id } = req.params;
  // a plant admin may only edit roles owned by their own plant
  if (!canManageRoles(req.currentUser)) {
    throw new UnAuthorizedError("You are not allowed to edit roles", "updateRoleList() method error");
  }
  const existing = await getRoleByIdService(id);
  if (!existing) {
    throw new BadRequestError("Role does not ", "updateRoleList() method error");
  }
  if (!canActOnRole(req.currentUser, existing)) {
    throw new UnAuthorizedError("You are not allowed to edit this role", "updateRoleList() method error");
  }
  const data = scopeRolePayload(req.currentUser, req.body);
  const result = await updateRoleService(id, data);
  if (!result) {
    throw new BadRequestError("Role does not ", "updateRoleList() method error");
  }

  await cacheDelByPrefix(ROLES_CACHE_PREFIX);

  res.status(StatusCodes.OK).json({
    messgae: "Role updated successfully",
    data: result,
  });
});

export const DeleteRoleList = AsyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!canManageRoles(req.currentUser)) {
    throw new UnAuthorizedError("You are not allowed to delete roles", "DeleteRoleList() method error");
  }
  const existing = await getRoleByIdService(id);
  if (existing && !canActOnRole(req.currentUser, existing)) {
    throw new UnAuthorizedError("You are not allowed to delete this role", "DeleteRoleList() method error");
  }
  const result = await deleteRoleService(id);
  if (!result) {
    throw new BadRequestError("Role not found", "DeleteRoleList() method error");
  }

  await cacheDelByPrefix(ROLES_CACHE_PREFIX);

  res.status(StatusCodes.OK).json({
    message: "Role deleted successfully",
    data: result,
  });
});

export const searchRoleData = AsyncHandler(async (req, res) => {
  let { name, limit, page } = req.query;
  limit = parseInt(limit) || 10;
  page = parseInt(page) || 1;
  const skip = (page - 1) * limit;
  const result = await searchRoleByName(name.trim(), skip, limit, rolePlantFilter(req.currentUser));
  res.status(StatusCodes.OK).json({ data: result });
});

// Used by the employee "Role" dropdown — a plant admin only gets their plant's roles.
export const getAllRoleData = AsyncHandler(async (req, res) => {
  const plantId = rolePlantFilter(req.currentUser);
  const cacheKey = `${ROLES_CACHE_PREFIX}all:${scopeKey(req.currentUser)}`;

  const { data } = await getOrSetJSON(cacheKey, 300, () => getAllRoleService(plantId));

  res.status(StatusCodes.OK).json({ data });
});

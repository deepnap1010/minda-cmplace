import { Navigate, useLocation } from "react-router-dom";
import PageLoader from "../Components/PageLoader";
import {
  getDefaultHomePath,
  getUserPermissions,
  hasRouteAccess,
  isAdminUser,
  isPlantAdmin,
  PLANT_ADMIN_ROUTES,
} from "../utils/auth";

const ProtectedRoute = ({ user, isLoading, isFetching, children }) => {
  const location = useLocation();

  if (isLoading || (isFetching && !user)) {
    return <PageLoader />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (isAdminUser(user)) {
    return children;
  }

  const permissions = getUserPermissions(user);
  const currentPath = location.pathname;

  if (currentPath === "/") {
    return children;
  }

  // A plant admin may open their dedicated routes (Employee) on top of any role
  // permissions. Note: the previous "empty permissions => full access" fallback
  // was removed — a role with no permissions now grants no extra routes.
  const plantAdminAllowed =
    isPlantAdmin(user) &&
    PLANT_ADMIN_ROUTES.some((r) => currentPath === r || currentPath.startsWith(r + "/"));

  const hasAccess = plantAdminAllowed || hasRouteAccess(permissions, currentPath);

  if (!hasAccess) {
    const redirectPath = getDefaultHomePath(user);
    if (redirectPath !== currentPath) {
      return <Navigate to={redirectPath} replace />;
    }
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;

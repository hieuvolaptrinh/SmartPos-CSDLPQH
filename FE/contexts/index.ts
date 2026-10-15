// Auth Context
export { AuthProvider, useAuthContext } from "./auth-context";
export type { User } from "./auth-context";

// Auth hooks
export { useAuth, useLogin, useLogout } from "@/hooks/useAuth";
export {
  useUser,
  useIsAdmin,
  useIsStaff,
  useHasRole,
  useCanManage,
} from "@/hooks/useUser";

// Auth route guards
export { ProtectedRoute } from "@/components/common/ProtectedRoute";
export { PublicRoute } from "@/components/common/PublicRoute";


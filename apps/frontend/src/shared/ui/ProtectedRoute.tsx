import { Navigate, Outlet } from 'react-router-dom';
import { useUser } from '@entities/model-user';
import { hasAllCapabilities, type Capability } from '@sistema-monitoreo/shared-contracts';
import {
  hasPermission,
  getDefaultLandingPage,
  ROLE_PERMISSIONS,
  type MenuItem,
} from '@shared/constants/roles';

interface ProtectedRouteProps {
  /** Ítem de menú que da acceso a la ruta. */
  permission?: MenuItem;
  /**
   * Capacidad que además exige la ruta, la misma que pide el backend. Sirve para
   * las pantallas de escritura dentro de un ítem que otros roles ven de solo
   * lectura. Como `useCan`, esto no es seguridad: evita entrar por URL a un
   * formulario que terminaría en 403.
   */
  capability?: Capability;
}

export const ProtectedRoute = ({ permission, capability }: ProtectedRouteProps) => {
  const { user, isAuthenticated } = useUser();

  // Sin sesión o con un rol inválido → al login (evita crashes y bucles de redirección)
  if (!isAuthenticated || !user || !ROLE_PERMISSIONS[user.role]) {
    return <Navigate to="/login" replace />;
  }

  const sinPermiso = permission !== undefined && !hasPermission(user.role, permission);
  const sinCapacidad =
    capability !== undefined && !hasAllCapabilities(user.permissions, [capability]);

  if (sinPermiso || sinCapacidad) {
    const landing = getDefaultLandingPage(user.role);
    return <Navigate to={landing} replace />;
  }

  return <Outlet />;
};

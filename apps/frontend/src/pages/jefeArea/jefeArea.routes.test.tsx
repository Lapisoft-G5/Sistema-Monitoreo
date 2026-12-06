import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Capability, RoleCode } from '@sistema-monitoreo/shared-contracts';

/**
 * Las rutas de crear, editar y asignar personal exigen `docentes:write`, la
 * capacidad que pide el backend. El subdirector solo tiene `docentes:read`: sin
 * este guarda entraba por URL a formularios que terminaban en 403.
 *
 * Las páginas son `lazy`; la redirección ocurre antes de cargarlas.
 */

const { estado } = vi.hoisted(() => ({
  estado: {
    user: null as { role: string; permissions: string[] } | null,
    isAuthenticated: true,
  },
}));

vi.mock('@entities/model-user', () => ({ useUser: () => estado }));

const { adminRoutes } = await import('./jefeArea.routes');

const RUTAS_DE_ESCRITURA = [
  '/instituciones/docentes/nuevo',
  '/instituciones/docentes/d-1/editar',
  '/instituciones/subdirectores/nuevo',
  '/instituciones/subdirectores/registrar',
  '/instituciones/subdirectores/d-1/editar',
  '/instituciones/coordinadores/nuevo',
  '/instituciones/coordinadores/registrar',
  '/instituciones/coordinadores/d-1/editar',
  '/instituciones/jefes-taller/nuevo',
  '/instituciones/jefes-taller/registrar',
  '/instituciones/jefes-taller/d-1/editar',
];

const PERMISOS_DE_LECTURA = [Capability.DOCENTES_READ];

const navegar = (ruta: string) => {
  const router = createMemoryRouter(
    [...adminRoutes, { path: '/dashboard', element: <p>DASHBOARD</p> }],
    { initialEntries: [ruta] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

beforeEach(() => {
  estado.isAuthenticated = true;
});

describe('rutas de escritura de personal de I.E.', () => {
  it.each(RUTAS_DE_ESCRITURA)('el subdirector (solo lectura) no entra a %s', (ruta) => {
    estado.user = { role: RoleCode.SUBDIRECTOR, permissions: PERMISOS_DE_LECTURA };
    const router = navegar(ruta);

    expect(screen.getByText('DASHBOARD')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/dashboard');
  });

  it('el subdirector sigue entrando a las vistas de lectura', () => {
    estado.user = { role: RoleCode.SUBDIRECTOR, permissions: PERMISOS_DE_LECTURA };
    const router = navegar('/instituciones/docentes');

    expect(router.state.location.pathname).toBe('/instituciones/docentes');
  });

  it('el director de I.E. (con docentes:write) entra a asignar', () => {
    estado.user = {
      role: RoleCode.DIRECTOR_INSTITUCION,
      permissions: [Capability.DOCENTES_READ, Capability.DOCENTES_WRITE],
    };
    const router = navegar('/instituciones/subdirectores/nuevo');

    expect(router.state.location.pathname).toBe('/instituciones/subdirectores/nuevo');
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Capability, RoleCode } from '@sistema-monitoreo/shared-contracts';

/**
 * Registrar y asignar personal exigen `docentes:write`. El subdirector solo
 * tiene `docentes:read`: sin esto veía botones que terminaban en 403.
 */

const { estado } = vi.hoisted(() => ({
  estado: { role: 'director_institucion', permissions: [] as string[] },
}));

vi.mock('@entities/model-user', () => ({
  useUser: () => ({
    user: {
      role: estado.role,
      permissions: estado.permissions,
      institucion: 'ie-1',
      institucionNombre: 'I.E. Uno',
      nombres: 'Ana',
      apellidos: 'Perez',
    },
  }),
}));

vi.mock('@features/docentes/docente-service', () => ({
  fetchDocentes: vi.fn().mockResolvedValue([]),
}));

const { CoordinadoresPage } = await import('./CoordinadoresPage');
const { DocentesPage } = await import('./DocentesPage');

const montar = (pagina: React.ReactElement) => render(<MemoryRouter>{pagina}</MemoryRouter>);

beforeEach(() => {
  estado.role = RoleCode.DIRECTOR_INSTITUCION;
  estado.permissions = [Capability.DOCENTES_READ, Capability.DOCENTES_WRITE];
});

describe('DocenteListPageBase: acciones de escritura', () => {
  it('con docentes:write muestra registrar y asignar', async () => {
    montar(<CoordinadoresPage />);

    expect(await screen.findByText('Asignar Coordinador')).toBeInTheDocument();
    expect(screen.getByText('Registrar nuevo')).toBeInTheDocument();
  });

  it('el subdirector (solo lectura) no ve registrar ni asignar', async () => {
    estado.role = RoleCode.SUBDIRECTOR;
    estado.permissions = [Capability.DOCENTES_READ];
    montar(<CoordinadoresPage />);

    expect(await screen.findByText('Gestión de Coordinadores Pedagógicos')).toBeInTheDocument();
    expect(screen.queryByText('Asignar Coordinador')).not.toBeInTheDocument();
    expect(screen.queryByText('Registrar nuevo')).not.toBeInTheDocument();
  });

  it('el subdirector tampoco ve «Registrar Docente»', async () => {
    estado.role = RoleCode.SUBDIRECTOR;
    estado.permissions = [Capability.DOCENTES_READ];
    montar(<DocentesPage />);

    expect(await screen.findByText('Gestión de Docentes')).toBeInTheDocument();
    expect(screen.queryByText('Registrar Docente')).not.toBeInTheDocument();
  });
});

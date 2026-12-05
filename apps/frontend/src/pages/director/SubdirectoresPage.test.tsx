import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Capability, RoleCode } from '@sistema-monitoreo/shared-contracts';

const { estado } = vi.hoisted(() => ({
  estado: { role: 'director_institucion', permissions: [] as string[] },
}));

vi.mock('@entities/model-user', () => ({
  useUser: () => ({
    user: {
      role: estado.role,
      permissions: estado.permissions,
      institucion: 'ie-123',
      institucionNombre: 'I.E. Juan Bustamante',
      institucionNivel: 'Secundaria',
      nombres: 'Director',
      apellidos: 'Prueba',
    },
  }),
}));

vi.mock('@features/docentes/docente-service', () => ({
  fetchDocentes: vi.fn().mockResolvedValue([
    {
      id: 'doc-sub-1',
      nombres: 'MARCIA',
      apellidos: 'ZAPANA YERBA',
      dni: '29533362',
      cargo: 'Subdirector',
      institucionId: 'ie-123',
      nivelEducativo: 'Secundaria',
      condicion: 'Encargado',
      activo: true,
      cargosList: [{ id: 'c-1', nombre: 'Subdirector', fechaFin: null, esPrincipal: true }],
    },
  ]),
}));

vi.mock('@features/institutions/institution-service', () => ({
  fetchInstituciones: vi.fn().mockResolvedValue([
    { id: 'ie-123', nombre: 'I.E. Juan Bustamante' },
  ]),
}));

const { SubdirectoresPage } = await import('./SubdirectoresPage');

const montar = () =>
  render(
    <MemoryRouter>
      <SubdirectoresPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  estado.role = RoleCode.DIRECTOR_INSTITUCION;
  estado.permissions = [Capability.DOCENTES_READ, Capability.DOCENTES_WRITE];
});

describe('SubdirectoresPage', () => {
  it('renderiza el título y las acciones de asignar y registrar subdirector', async () => {
    montar();

    expect(await screen.findByText('Gestión de Subdirectores')).toBeInTheDocument();
    expect(screen.getByText('Asignar Subdirector')).toBeInTheDocument();
    expect(screen.getByText('Registrar nuevo')).toBeInTheDocument();
    expect(await screen.findByText('I.E. Juan Bustamante')).toBeInTheDocument();
    expect(screen.getByText('Subdirector de Secundaria')).toBeInTheDocument();
  });

  it('sin docentes:write no ofrece registrar ni asignar', async () => {
    estado.role = RoleCode.SUBDIRECTOR;
    estado.permissions = [Capability.DOCENTES_READ];
    montar();

    expect(await screen.findByText('Gestión de Subdirectores')).toBeInTheDocument();
    expect(await screen.findByText('I.E. Juan Bustamante')).toBeInTheDocument();
    expect(screen.queryByText('Asignar Subdirector')).not.toBeInTheDocument();
    expect(screen.queryByText('Registrar nuevo')).not.toBeInTheDocument();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * Pantalla «Nueva plantilla» de una persona de I.E. sin cupos aprobados.
 *
 * Se ofrece «Gestionar Solicitudes de Fichas Personalizadas», pero esa ruta exige
 * un permiso que el subdirector no tiene en su menú: el enlace lo llevaba a una
 * pantalla a la que no puede entrar.
 */

const { usuario } = vi.hoisted(() => ({ usuario: { role: 'director_institucion' } }));

vi.mock('@entities/model-user', () => ({
  useUser: () => ({ user: usuario, isAuthenticated: true }),
}));
vi.mock('@shared/auth', () => ({ useScope: () => ({}) }));
vi.mock('@features/solicitudes-plantilla', () => ({
  useCuposDePlantilla: () => ({ data: [] }),
}));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({}) }));
vi.mock('@widgets/plantillas', () => ({ PlantillaForm: () => <div>formulario</div> }));
vi.mock('@entities/model-plantillas/api/plantillas.api', () => ({ plantillasApi: {} }));
vi.mock('@entities/model-lemas', () => ({ lemasApi: {} }));

const { PlantillaCreatePage } = await import('./PlantillaCreatePage');

const renderizar = () =>
  render(
    <MemoryRouter>
      <PlantillaCreatePage />
    </MemoryRouter>,
  );

describe('PlantillaCreatePage sin cupos aprobados', () => {
  beforeEach(() => {
    usuario.role = 'director_institucion';
  });

  it('al director se le ofrece gestionar sus solicitudes', () => {
    renderizar();

    expect(screen.getByText(/Gestionar Solicitudes de Fichas Personalizadas/)).toBeTruthy();
  });

  it('al subdirector no, porque su menú no tiene esa ruta', () => {
    usuario.role = 'subdirector';
    renderizar();

    expect(screen.queryByText(/Gestionar Solicitudes de Fichas Personalizadas/)).toBeNull();
  });
});

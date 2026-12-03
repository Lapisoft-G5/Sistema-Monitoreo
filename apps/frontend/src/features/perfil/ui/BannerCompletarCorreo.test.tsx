import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BannerCompletarCorreo } from './BannerCompletarCorreo';

const usePerfilMock = vi.fn();
vi.mock('../api/use-perfil', () => ({
  usePerfil: (...args: unknown[]) => usePerfilMock(...args),
}));

const renderBanner = (ruta = '/') =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <BannerCompletarCorreo />
    </MemoryRouter>,
  );

describe('BannerCompletarCorreo', () => {
  beforeEach(() => {
    usePerfilMock.mockReset();
  });

  it.each([null, '', '   '])('se muestra con correo %j', (correo) => {
    usePerfilMock.mockReturnValue({ isLoading: false, data: { correo } });
    renderBanner();
    expect(screen.getByText(/Aún no tienes un correo registrado/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a mi perfil' })).toHaveAttribute('href', '/perfil');
  });

  it('se oculta si hay correo', () => {
    usePerfilMock.mockReturnValue({ isLoading: false, data: { correo: 'ana@gmail.com' } });
    renderBanner();
    expect(screen.queryByText(/Aún no tienes un correo/)).not.toBeInTheDocument();
  });

  it('se oculta mientras carga el perfil', () => {
    usePerfilMock.mockReturnValue({ isLoading: true, data: undefined });
    renderBanner();
    expect(screen.queryByText(/Aún no tienes un correo/)).not.toBeInTheDocument();
  });

  it('se oculta si la consulta fallo (sin datos)', () => {
    usePerfilMock.mockReturnValue({ isLoading: false, data: undefined });
    renderBanner();
    expect(screen.queryByText(/Aún no tienes un correo/)).not.toBeInTheDocument();
  });

  it('no se muestra en la propia pagina de Perfil', () => {
    usePerfilMock.mockReturnValue({ isLoading: false, data: { correo: null } });
    renderBanner('/perfil');
    expect(screen.queryByText(/Aún no tienes un correo/)).not.toBeInTheDocument();
  });
});

import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { ErrorDeApi } from '@shared/config/api';

/**
 * Al pasarse del límite de peticiones el servidor responde 429 con un mensaje en
 * español. Lo que se fija acá es que el inicio de sesión y la recuperación de la
 * contraseña lo muestran tal cual, en vez de uno genérico.
 */

const MENSAJE = 'Demasiados intentos. Espere un minuto y vuelva a intentarlo.';
const error429 = () => new ErrorDeApi(MENSAJE, 429, { statusCode: 429, message: MENSAJE });

const { api } = vi.hoisted(() => ({
  api: { login: vi.fn(), forgotPassword: vi.fn(), resetPassword: vi.fn() },
}));

vi.mock('@shared/api/auth.api', () => ({ authApi: api }));
vi.mock('@entities/model-user', () => ({ useUser: () => ({ setUser: vi.fn() }) }));

const { useLoginService } = await import('./login-service');
const { usePasswordRecoveryService } = await import('./passwordRecovery-service');
const { useResetPasswordService } = await import('./resetPassword-service');

describe('mensaje por demasiados intentos', () => {
  it('el inicio de sesión muestra el mensaje del servidor', async () => {
    api.login.mockResolvedValue({ ok: false, error: error429() });
    const { result } = renderHook(() => useLoginService());

    await act(async () => {
      await result.current.login('40000006', 'x');
    });

    expect(result.current.error).toBe(MENSAJE);
  });

  it('recuperar la contraseña muestra el mensaje del servidor', async () => {
    api.forgotPassword.mockResolvedValue({ ok: false, error: error429() });
    const { result } = renderHook(() => usePasswordRecoveryService());

    await act(async () => {
      await result.current.recoverPassword('40000006', 'a@b.pe');
    });

    expect(result.current.error).toBe(MENSAJE);
  });

  it('restablecer la contraseña muestra el mensaje del servidor', async () => {
    api.resetPassword.mockResolvedValue({ ok: false, error: error429() });
    const { result } = renderHook(() => useResetPasswordService());

    await act(async () => {
      await result.current.resetPassword('tok', 'Nueva123!');
    });

    expect(result.current.error).toBe(MENSAJE);
  });
});

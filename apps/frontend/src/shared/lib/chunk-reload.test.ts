import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { reloadForNewVersion } from './chunk-reload';

describe('reloadForNewVersion: enfriamiento', () => {
  const recargar = vi.fn();

  beforeEach(() => {
    recargar.mockClear();
    sessionStorage.clear();
    vi.stubGlobal('location', { ...window.location, reload: recargar });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('las recargas automáticas respetan el enfriamiento', () => {
    sessionStorage.setItem('chunk_reload_timestamp', String(Date.now()));
    reloadForNewVersion();
    expect(recargar).not.toHaveBeenCalled();
  });

  it('una acción explícita ignora el enfriamiento', () => {
    sessionStorage.setItem('chunk_reload_timestamp', String(Date.now()));
    reloadForNewVersion({ ignorarEnfriamiento: true });
    expect(recargar).toHaveBeenCalledTimes(1);
  });
});

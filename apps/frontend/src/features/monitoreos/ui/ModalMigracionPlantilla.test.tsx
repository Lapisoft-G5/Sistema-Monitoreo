import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModalMigracionPlantilla } from './ModalMigracionPlantilla';

/**
 * El backend rechaza responder o finalizar con una plantilla que ya no está
 * Vigente (`ensurePlantillaVigente`). El modal ofrecía «Finalizar con la versión
 * original», que solo cerraba el modal y dejaba la ficha sin salida: la única
 * opción que resuelve es migrar.
 */
describe('ModalMigracionPlantilla', () => {
  const props = {
    isOpen: true,
    onClose: vi.fn(),
    fichaId: 'v-1',
    plantillaActualId: '',
    plantillaNuevaId: 'p-2',
    plantillaNuevaNombre: 'Ficha docente 2026 v2',
  };

  it('ofrece solo migrar a la versión vigente', () => {
    render(<ModalMigracionPlantilla {...props} onMigrar={vi.fn()} />);

    expect(screen.getByText('Migrar respuestas a la nueva versión')).toBeInTheDocument();
    expect(screen.queryByText(/versión original/i)).not.toBeInTheDocument();
  });

  it('al elegir migrar llama a onMigrar', async () => {
    const onMigrar = vi.fn().mockResolvedValue(undefined);
    render(<ModalMigracionPlantilla {...props} onMigrar={onMigrar} />);

    fireEvent.click(screen.getByText('Migrar respuestas a la nueva versión'));

    await waitFor(() => expect(onMigrar).toHaveBeenCalledTimes(1));
  });
});

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SugerenciaCorreo } from './SugerenciaCorreo';

describe('SugerenciaCorreo', () => {
  it('muestra la sugerencia ante un dominio con error de tipeo', () => {
    render(<SugerenciaCorreo correo="ana@gamail.com" onAplicar={vi.fn()} />);
    expect(screen.getByText(/¿Quisiste decir ana@gmail\.com\?/)).toBeInTheDocument();
  });

  it('aplica la sugerencia al pulsar el boton', () => {
    const onAplicar = vi.fn();
    render(<SugerenciaCorreo correo="ana@gamail.com" onAplicar={onAplicar} />);
    fireEvent.click(screen.getByRole('button', { name: /usar ana@gmail\.com/i }));
    expect(onAplicar).toHaveBeenCalledWith('ana@gmail.com');
  });

  it('no muestra nada con un dominio correcto', () => {
    const { container } = render(<SugerenciaCorreo correo="ana@gmail.com" onAplicar={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('no muestra nada con el campo vacio', () => {
    const { container } = render(<SugerenciaCorreo correo="" onAplicar={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

import { sugerirCorreo } from '../lib/sugerir-correo';

interface SugerenciaCorreoProps {
  correo: string;
  onAplicar: (corregido: string) => void;
}

/** Aviso no bloqueante bajo el campo de correo cuando el dominio parece mal tipeado. */
export const SugerenciaCorreo = ({ correo, onAplicar }: SugerenciaCorreoProps) => {
  const sugerido = sugerirCorreo(correo);
  if (!sugerido) return null;

  return (
    <p className="mt-1 text-[0.72rem] text-text-muted font-medium" role="status">
      ¿Quisiste decir {sugerido}?{' '}
      <button
        type="button"
        onClick={() => onAplicar(sugerido)}
        className="text-primary font-semibold underline cursor-pointer"
        aria-label={`Usar ${sugerido}`}
      >
        Usar este
      </button>
    </p>
  );
};

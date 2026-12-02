import { Link, useLocation } from 'react-router-dom';
import { MailWarning } from 'lucide-react';
import { usePerfil } from '../api/use-perfil';

/**
 * Aviso persistente (no bloqueante) para quien aún no registró su correo.
 * Desaparece solo al guardar el correo en Perfil, que actualiza la consulta ['perfil'].
 */
export const BannerCompletarCorreo = () => {
  const { pathname } = useLocation();
  const { data, isLoading } = usePerfil();

  if (isLoading || !data) return null;
  if (data.correo?.trim()) return null;
  if (pathname.startsWith('/perfil')) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 flex-wrap border-b border-warning/40 bg-warning/10 px-4 py-2.5 text-sm text-text"
    >
      <span className="flex items-center gap-2">
        <MailWarning className="h-4 w-4 shrink-0" aria-hidden="true" />
        Aún no tienes un correo registrado. Regístralo en tu Perfil para recibir tus fichas y
        avisos.
      </span>
      <Link to="/perfil" className="font-semibold text-primary underline whitespace-nowrap">
        Ir a mi perfil
      </Link>
    </div>
  );
};

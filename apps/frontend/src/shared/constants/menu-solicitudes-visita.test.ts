import { describe, it, expect } from 'vitest';
import { hasPermission } from './roles';

/**
 * `SOLICITUD_RESUELTA` lleva a quien pidió la visita a `/monitoreo/solicitudes-visita`,
 * ruta protegida con el permiso `solicitudes_visita`. Quienes pueden pedir una
 * visita desde la UI (jefe de área, especialista, y el jefe de gestión que además
 * gestiona) deben tenerlo; si no, el aviso los rebota a su página de inicio. El
 * director UGEL tiene `visitas:solicitar` en el backend, pero su vista de Focos
 * no ofrece «Solicitar visita»: un menú suyo quedaría siempre vacío.
 */
describe('menú: solicitudes de visita', () => {
  it.each(['jefe_area', 'especialista', 'jefe_gestion'] as const)(
    '%s accede a la ruta',
    (rol) => {
      expect(hasPermission(rol, 'solicitudes_visita')).toBe(true);
    },
  );

  it.each([
    'director_ugel',
    'director_institucion',
    'subdirector',
    'coordinador_pedagogico',
    'jefe_taller',
    'docente',
  ] as const)('%s no accede (no solicita visitas desde la UI)', (rol) => {
    expect(hasPermission(rol, 'solicitudes_visita')).toBe(false);
  });
});

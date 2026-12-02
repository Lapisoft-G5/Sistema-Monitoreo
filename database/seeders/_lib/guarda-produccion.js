/**
 * El seeder de personas empieza borrando fichas, cronogramas, plantillas, docentes,
 * especialistas, notificaciones y sesiones. En produccion eso destruye el monitoreo real,
 * asi que solo corre si quien lo lanza lo confirma de forma explicita.
 */
export function exigirConfirmacionEnProduccion({ isProduction, env }) {
  if (!isProduction) return;
  if (env.SEED_CONFIRMAR_BORRADO === 'SI') return;

  throw new Error(
    'El seeder en produccion borra fichas, cronogramas, plantillas, docentes, especialistas, ' +
      'notificaciones y sesiones antes de cargar los datos. Si es una instalacion inicial y ' +
      'la base esta vacia, confirmalo con SEED_CONFIRMAR_BORRADO=SI. ' +
      'Con datos reales, no lo corras: haz un respaldo antes.',
  );
}

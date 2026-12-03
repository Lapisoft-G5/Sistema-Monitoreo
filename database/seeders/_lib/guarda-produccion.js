/**
 * Hosts que se consideran la maquina de quien corre el seed: loopback, el servicio
 * `postgres` de `docker-compose.yml` y los alias habituales de docker. El postgres de
 * CI (`.github/workflows/ci.yml`) se alcanza por `localhost`.
 */
const HOSTS_LOCALES = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  'postgres',
  'db',
  'host.docker.internal',
]);

/**
 * Evalua el destino de DATABASE_URL.
 * - `ausente`: sin URL no hay a que conectarse; no se trata como remoto.
 * - `local`: host de la lista de arriba (o socket unix, sin host).
 * - `remoto`: cualquier otro host, o una URL que no se puede interpretar (ante la
 *   duda se pide confirmacion). Nunca devuelve usuario ni contrasena.
 */
export function evaluarDestino(databaseUrl) {
  if (!databaseUrl || !String(databaseUrl).trim()) return { tipo: 'ausente', host: null };

  let host;
  try {
    host = new URL(String(databaseUrl).trim()).hostname;
  } catch {
    return { tipo: 'remoto', host: null };
  }

  // new URL deja los IPv6 entre corchetes: `[::1]`.
  host = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === '' || HOSTS_LOCALES.has(host)) return { tipo: 'local', host };
  return { tipo: 'remoto', host };
}

/**
 * El seeder de personas empieza borrando fichas, cronogramas, plantillas, docentes,
 * especialistas, notificaciones y sesiones. En produccion —o contra una base que no
 * es local, aunque se lance desde una PC en modo desarrollo— eso destruye el
 * monitoreo real, asi que solo corre si quien lo lanza lo confirma de forma explicita.
 */
export function exigirConfirmacionEnProduccion({ isProduction, env }) {
  const destino = evaluarDestino(env.DATABASE_URL);
  const esRemoto = destino.tipo === 'remoto';

  if (!isProduction && !esRemoto) return;
  if (env.SEED_CONFIRMAR_BORRADO === 'SI') return;

  const motivos = [];
  if (isProduction) motivos.push('esta en modo produccion');
  if (esRemoto) {
    motivos.push(
      destino.host
        ? `DATABASE_URL apunta a un host remoto (${destino.host})`
        : 'DATABASE_URL no se pudo interpretar y no se puede asegurar que sea local',
    );
  }

  throw new Error(
    `El seeder se nego a correr porque ${motivos.join(' y ')}. ` +
      'Borra fichas, cronogramas, plantillas, docentes, especialistas, ' +
      'notificaciones y sesiones antes de cargar los datos. Si es una instalacion inicial y ' +
      'la base esta vacia, confirmalo con SEED_CONFIRMAR_BORRADO=SI. ' +
      'Con datos reales, no lo corras: haz un respaldo antes.',
  );
}

/**
 * Politica de correos del seeder: nunca se fabrican ni se pisan.
 * El correo solo se persiste al CREAR la persona y unicamente si la fuente
 * (directorio oficial, usuarios demo) lo trae. Cada usuario registra el suyo
 * en su Perfil, y ese correo se conserva (por DNI) cuando se vuelve a sembrar.
 */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function correoReal(valor) {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim().toLowerCase();
  return EMAIL_REGEX.test(limpio) ? limpio : null;
}

/**
 * Mapa dni -> correo (no nulo, normalizado) a partir de las personas existentes,
 * para leerlo ANTES de limpiar las tablas.
 */
export function mapaCorreosPreservados(personas) {
  const mapa = new Map();
  for (const p of personas ?? []) {
    const correo = correoReal(p?.correo);
    if (p?.dni && correo) mapa.set(p.dni, correo);
  }
  return mapa;
}

/**
 * Decide el correo con el que se crea cada persona (dni -> correo | null).
 *
 * - Gana el de la fuente real, si lo trae.
 * - Si no, el preservado por DNI (el que la persona registro en su Perfil).
 * - Persona.correo es @unique: un correo preservado que ya tiene otra persona de
 *   esta corrida (de la fuente o preservado antes) se omite y se avisa con `warn`.
 * - Solo cuenta la primera aparicion de cada DNI: es la que crea la persona.
 */
export function planificarCorreos(usuarios, preservados, warn = console.warn) {
  const primeros = new Map();
  for (const u of usuarios) {
    if (!primeros.has(u.dni)) primeros.set(u.dni, u);
  }

  const plan = new Map();
  const usados = new Set();
  for (const [dni, u] of primeros) {
    const delaFuente = correoReal(u.email);
    plan.set(dni, delaFuente);
    if (delaFuente) usados.add(delaFuente);
  }

  for (const [dni] of primeros) {
    if (plan.get(dni)) continue;
    const guardado = preservados?.get(dni);
    if (!guardado) continue;
    if (usados.has(guardado)) {
      warn(
        `[personas] Correo preservado de DNI ${dni} omitido: ya lo usa otra persona en esta corrida.`,
      );
      continue;
    }
    plan.set(dni, guardado);
    usados.add(guardado);
  }
  return plan;
}

/**
 * `correo` (opcional) es el resultado de `planificarCorreos`; si no se pasa se usa
 * solo el de la fuente.
 */
export function datosUpsertPersona(u, correo) {
  const base = {
    nombres: u.firstName,
    apellidos: u.lastName,
    telefono: u.phone || null,
  };
  return {
    update: { ...base },
    create: { dni: u.dni, ...base, correo: correo === undefined ? correoReal(u.email) : correo },
  };
}

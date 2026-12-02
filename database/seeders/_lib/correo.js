/**
 * Politica de correos del seeder: nunca se fabrican ni se pisan.
 * El correo solo se persiste al CREAR la persona y unicamente si la fuente
 * (directorio oficial, usuarios demo) lo trae. Cada usuario registra el suyo
 * en su Perfil.
 */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function correoReal(valor) {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim().toLowerCase();
  return EMAIL_REGEX.test(limpio) ? limpio : null;
}

export function datosUpsertPersona(u) {
  const base = {
    nombres: u.firstName,
    apellidos: u.lastName,
    telefono: u.phone || null,
  };
  return {
    update: { ...base },
    create: { dni: u.dni, ...base, correo: correoReal(u.email) },
  };
}

/**
 * Registro mínimo de «hay una ficha abierta y editable».
 *
 * Lo usa `pwa-update` para no recargar la página bajo los pies del monitor que
 * está llenando una ficha: la recarga se difiere hasta que la ficha se cierra.
 * Cada ficha abierta registra además una función de vaciado, que fuerza el
 * autoguardado local pendiente antes de recargar.
 */

const abiertas = new Set<() => void>();
const oyentesDeCierre = new Set<() => void>();

/** Marca una ficha como abierta. `vaciar` guarda de inmediato lo pendiente. */
export function marcarFichaAbierta(vaciar: () => void): void {
  abiertas.add(vaciar);
}

/** Marca la ficha como cerrada; si era la última, avisa a quien espera. */
export function marcarFichaCerrada(vaciar: () => void): void {
  if (!abiertas.delete(vaciar)) return;
  if (abiertas.size === 0) [...oyentesDeCierre].forEach((oyente) => oyente());
}

export const hayFichaAbierta = (): boolean => abiertas.size > 0;

/** Fuerza el autoguardado inmediato de las fichas abiertas. */
export function vaciarFichasAbiertas(): void {
  abiertas.forEach((vaciar) => vaciar());
}

/** Se invoca cuando se cierra la última ficha abierta. Devuelve la baja. */
export function alCerrarseLaUltimaFicha(oyente: () => void): () => void {
  oyentesDeCierre.add(oyente);
  return () => oyentesDeCierre.delete(oyente);
}

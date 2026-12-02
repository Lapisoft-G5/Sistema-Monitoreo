import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exigirConfirmacionEnProduccion } from './guarda-produccion.js';

test('en desarrollo no pide confirmacion', () => {
  assert.doesNotThrow(() => exigirConfirmacionEnProduccion({ isProduction: false, env: {} }));
});

test('en produccion sin confirmacion se niega a correr', () => {
  assert.throws(
    () => exigirConfirmacionEnProduccion({ isProduction: true, env: {} }),
    /SEED_CONFIRMAR_BORRADO/,
  );
});

test('el mensaje advierte que se borran los datos existentes', () => {
  assert.throws(() => exigirConfirmacionEnProduccion({ isProduction: true, env: {} }), /borra/i);
});

test('en produccion solo acepta la confirmacion exacta', () => {
  for (const valor of ['', '1', 'si', 'true', 'SI ', 'Si']) {
    assert.throws(
      () =>
        exigirConfirmacionEnProduccion({
          isProduction: true,
          env: { SEED_CONFIRMAR_BORRADO: valor },
        }),
      /SEED_CONFIRMAR_BORRADO/,
      `no debia aceptar "${valor}"`,
    );
  }
});

test('en produccion con la confirmacion exacta deja correr', () => {
  assert.doesNotThrow(() =>
    exigirConfirmacionEnProduccion({
      isProduction: true,
      env: { SEED_CONFIRMAR_BORRADO: 'SI' },
    }),
  );
});

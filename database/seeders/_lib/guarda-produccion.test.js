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

test('en desarrollo con host remoto se niega y explica el motivo sin la contrasena', () => {
  const env = { DATABASE_URL: 'postgresql://admin:Sup3rSecreta@db.prod.ejemplo.com:5432/monitoreo' };
  assert.throws(
    () => exigirConfirmacionEnProduccion({ isProduction: false, env }),
    (err) =>
      /host remoto/.test(err.message) &&
      /db\.prod\.ejemplo\.com/.test(err.message) &&
      /SEED_CONFIRMAR_BORRADO/.test(err.message) &&
      !/Sup3rSecreta/.test(err.message) &&
      !/modo produccion/.test(err.message),
  );
});

test('en desarrollo con host remoto y confirmacion exacta deja correr', () => {
  const env = {
    DATABASE_URL: 'postgresql://u:p@db.prod.ejemplo.com/x',
    SEED_CONFIRMAR_BORRADO: 'SI',
  };
  assert.doesNotThrow(() => exigirConfirmacionEnProduccion({ isProduction: false, env }));
});

test('produccion y host remoto juntos mencionan ambos motivos', () => {
  const env = { DATABASE_URL: 'postgresql://u:p@remoto.ejemplo.com/x' };
  assert.throws(
    () => exigirConfirmacionEnProduccion({ isProduction: true, env }),
    /modo produccion y DATABASE_URL apunta a un host remoto/,
  );
});

test('hosts locales no piden confirmacion en desarrollo', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'postgres', 'db', 'LOCALHOST']) {
    const env = { DATABASE_URL: `postgresql://user:pass@${host}:5432/db?schema=public` };
    assert.doesNotThrow(
      () => exigirConfirmacionEnProduccion({ isProduction: false, env }),
      `${host} debia considerarse local`,
    );
  }
});

test('sin DATABASE_URL en desarrollo no pide confirmacion', () => {
  for (const url of [undefined, '', '   ']) {
    assert.doesNotThrow(() =>
      exigirConfirmacionEnProduccion({ isProduction: false, env: { DATABASE_URL: url } }),
    );
  }
});

test('una DATABASE_URL ilegible se trata como no local', () => {
  assert.throws(
    () =>
      exigirConfirmacionEnProduccion({
        isProduction: false,
        env: { DATABASE_URL: 'esto no es una url' },
      }),
    /no se pudo interpretar/,
  );
});

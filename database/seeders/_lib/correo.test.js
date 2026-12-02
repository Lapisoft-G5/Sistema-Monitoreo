import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correoReal, datosUpsertPersona } from './correo.js';

test('correoReal devuelve null si no hay correo o es invalido', () => {
  assert.equal(correoReal(undefined), null);
  assert.equal(correoReal(null), null);
  assert.equal(correoReal('   '), null);
  assert.equal(correoReal('no-es-correo'), null);
});

test('correoReal normaliza un correo valido', () => {
  assert.equal(correoReal('  Edwin@Gmail.com '), 'edwin@gmail.com');
});

test('una persona de NEXUS (sin correo en la fuente) se crea con correo null', () => {
  const { create } = datosUpsertPersona({ dni: '12345678', firstName: 'Ana', lastName: 'Quispe' });
  assert.equal(create.correo, null);
});

test('el update nunca incluye la clave correo', () => {
  const { update } = datosUpsertPersona({
    dni: '1',
    firstName: 'A',
    lastName: 'B',
    email: 'real@gmail.com',
  });
  assert.equal('correo' in update, false);
});

test('create usa el correo real de la fuente cuando existe', () => {
  const { create } = datosUpsertPersona({
    dni: '1',
    firstName: 'A',
    lastName: 'B',
    email: 'real@gmail.com',
  });
  assert.equal(create.correo, 'real@gmail.com');
});

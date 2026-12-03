import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  correoReal,
  datosUpsertPersona,
  mapaCorreosPreservados,
  planificarCorreos,
} from './correo.js';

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

test('mapaCorreosPreservados ignora personas sin correo y normaliza', () => {
  const mapa = mapaCorreosPreservados([
    { dni: '1', correo: ' Ana@Gmail.com ' },
    { dni: '2', correo: null },
    { dni: '3', correo: 'malo' },
  ]);
  assert.deepEqual([...mapa], [['1', 'ana@gmail.com']]);
});

test('planificarCorreos: sin fuente usa el preservado por DNI', () => {
  const plan = planificarCorreos(
    [{ dni: '1' }, { dni: '2' }],
    new Map([['1', 'ana@gmail.com']]),
    () => {},
  );
  assert.equal(plan.get('1'), 'ana@gmail.com');
  assert.equal(plan.get('2'), null);
});

test('planificarCorreos: el correo de la fuente gana al preservado', () => {
  const plan = planificarCorreos(
    [{ dni: '1', email: 'oficial@gmail.com' }],
    new Map([['1', 'ana@gmail.com']]),
    () => {},
  );
  assert.equal(plan.get('1'), 'oficial@gmail.com');
});

test('planificarCorreos: no duplica un preservado ya usado y avisa', () => {
  const avisos = [];
  const plan = planificarCorreos(
    [{ dni: '1', email: 'x@gmail.com' }, { dni: '2' }, { dni: '3' }],
    new Map([
      ['2', 'x@gmail.com'],
      ['3', 'y@gmail.com'],
    ]),
    (m) => avisos.push(m),
  );
  assert.equal(plan.get('2'), null);
  assert.equal(plan.get('3'), 'y@gmail.com');
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /DNI 2/);
});

test('planificarCorreos: dos preservados iguales, solo el primero se asigna', () => {
  const avisos = [];
  const plan = planificarCorreos(
    [{ dni: '1' }, { dni: '2' }],
    new Map([
      ['1', 'z@gmail.com'],
      ['2', 'z@gmail.com'],
    ]),
    (m) => avisos.push(m),
  );
  assert.equal(plan.get('1'), 'z@gmail.com');
  assert.equal(plan.get('2'), null);
  assert.equal(avisos.length, 1);
});

test('datosUpsertPersona usa el correo planificado y nunca lo pone en update', () => {
  const { create, update } = datosUpsertPersona(
    { dni: '1', firstName: 'A', lastName: 'B' },
    'ana@gmail.com',
  );
  assert.equal(create.correo, 'ana@gmail.com');
  assert.equal('correo' in update, false);
});

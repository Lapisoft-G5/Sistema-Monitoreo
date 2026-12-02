import { describe, it, expect } from 'vitest';
import { sugerirCorreo } from './sugerir-correo';

describe('sugerirCorreo', () => {
  it.each([
    ['ana@gamail.com', 'ana@gmail.com'],
    ['ana@gmial.com', 'ana@gmail.com'],
    ['ana@gmail.com.pe', 'ana@gmail.com'],
    ['ana@gmail.con', 'ana@gmail.com'],
    ['ana@gmail.co', 'ana@gmail.com'],
    ['ana@hotmial.com', 'ana@hotmail.com'],
    ['ana@hotmai.com', 'ana@hotmail.com'],
    ['ana@outlok.com', 'ana@outlook.com'],
    ['ana@yaho.com', 'ana@yahoo.com'],
  ])('sugiere %s -> %s', (entrada, esperado) => {
    expect(sugerirCorreo(entrada)).toBe(esperado);
  });

  it('ignora mayusculas del dominio y conserva la parte local intacta', () => {
    expect(sugerirCorreo('Ana.Quispe_9@GAMAIL.COM')).toBe('Ana.Quispe_9@gmail.com');
  });

  it('recorta espacios alrededor', () => {
    expect(sugerirCorreo('  ana@gmial.com ')).toBe('ana@gmail.com');
  });

  it.each([
    'ana@gmail.com',
    'ana@hotmail.com',
    'ana@ugellampa.edu.pe',
    'ana@perueduca.edu.pe',
    'ana@midominio.pe',
    'sin-arroba',
    'ana@',
    '@gmail.com',
    '',
  ])('devuelve null para %s', (entrada) => {
    expect(sugerirCorreo(entrada)).toBeNull();
  });
});

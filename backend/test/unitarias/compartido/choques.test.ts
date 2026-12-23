import { describe, expect, it } from 'vitest';
import {
  ChoqueDeBase,
  traducirChoques,
} from '../../../src/compartido/infraestructura/base-datos/choques';
import { esRechazoDe } from '../../../src/compartido/infraestructura/base-datos/rechazo';

/** Como los envuelve Drizzle: el de PostgreSQL va en `cause`. */
const deLaBase = (cause: object) => new Error('Failed query', { cause });
const CHOQUES = { numero_unico: 'habitacion.repetida', tipo_fk: 'habitacion.tipo' } as const;
const traducir = (causa: Error, porHistoria?: 'habitacion.con_historia') =>
  traducirChoques<unknown, string>(Promise.reject(causa), CHOQUES, porHistoria);

describe('choques de la base', () => {
  it('sin choque devuelve lo escrito', async () => {
    await expect(traducirChoques(Promise.resolve(7), CHOQUES)).resolves.toBe(7);
  });

  it('una restricción conocida vuelve como el error del módulo', async () => {
    for (const [code, constraint, codigo] of [
      ['23505', 'numero_unico', 'habitacion.repetida'],
      ['23503', 'tipo_fk', 'habitacion.tipo'],
      ['23P01', 'numero_unico', 'habitacion.repetida'],
    ]) {
      const error = await traducir(deLaBase({ code, constraint })).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ChoqueDeBase);
      expect(error).toMatchObject({ codigo });
    }
  });

  it('otra tabla que apunta a la fila es historia solo si quien llama lo dijo', async () => {
    const ajena = deLaBase({ code: '23503', constraint: 'otra_fk' });
    await expect(traducir(ajena, 'habitacion.con_historia')).rejects.toMatchObject({
      codigo: 'habitacion.con_historia',
    });
    await expect(traducir(ajena)).rejects.toBe(ajena);
  });

  it('lo desconocido no se disfraza: sigue siendo una falla', async () => {
    for (const causa of [
      deLaBase({ code: '23505', constraint: 'otra' }),
      deLaBase({ code: '57014', constraint: 'numero_unico' }),
      deLaBase({ code: '23505' }),
      new Error('sin causa'),
    ]) {
      await expect(traducir(causa, 'habitacion.con_historia')).rejects.toBe(causa);
    }
  });
});

describe('rechazo de una función de la base', () => {
  it('solo cuenta lo que dice la propia función; un permiso que falta es una avería', () => {
    const con = (code: string, message: string) => deLaBase({ code, message });
    expect(esRechazoDe('abrir_sesion', con('42501', 'abrir_sesion: cuenta inactiva'))).toBe(true);
    expect(esRechazoDe('abrir_sesion', con('42501', 'permission denied for table x'))).toBe(false);
    expect(esRechazoDe('abrir_sesion', con('23505', 'abrir_sesion: x'))).toBe(false);
    expect(esRechazoDe('abrir_sesion', new Error('sin causa'))).toBe(false);
  });
});

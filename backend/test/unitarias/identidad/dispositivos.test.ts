import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { GestionarDispositivos } from '../../../src/modulos/identidad/aplicacion/gestionar-dispositivos';
import type {
  DispositivoNuevo,
  RepositorioDispositivos,
  ResultadoInscribir,
} from '../../../src/modulos/identidad/aplicacion/puertos/dispositivos';
import { SecretosNode } from '../../../src/modulos/identidad/infraestructura/secretos-node';
import { leerCookieDispositivo } from '../../../src/modulos/identidad/presentacion/cookie-dispositivo';
import { leerCookieSesion } from '../../../src/modulos/identidad/presentacion/cookie-sesion';

const ctx = { cuentaId: 'c', empresaId: 'e', sesionId: 's', sedeId: 'sede' };
const venceEn = new Date('2027-03-22T12:00:00Z');

function armar(resultado: ResultadoInscribir = { resultado: 'ok', id: 'd1', venceEn }) {
  const recibidos: DispositivoNuevo[] = [];
  const repositorio: RepositorioDispositivos = {
    inscribir: (_ctx, nuevo) => {
      recibidos.push(nuevo);
      return Promise.resolve(resultado);
    },
    deSede: () => Promise.resolve([]),
    revocar: (_ctx, id) => Promise.resolve(id === 'd1'),
  };
  return { recibidos, gestionar: new GestionarDispositivos(repositorio, new SecretosNode()) };
}
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);

describe('dispositivos compartidos (#203)', () => {
  it('guarda el nombre limpio y entrega un token nuevo de 256 bits', async () => {
    const { recibidos, gestionar } = armar();
    const r = await gestionar.inscribir(ctx, '  Recepción   1 ', 'anterior');
    expect(r.ok && r.valor).toMatchObject({ id: 'd1', venceEn });
    expect(recibidos[0]).toMatchObject({ nombre: 'Recepción 1', tokenAnterior: 'anterior' });
    expect(recibidos[0]?.token).toMatch(/^[\w-]{43}$/);
    expect(r.ok && r.valor.token).toBe(recibidos[0]?.token);
  });

  it.each(['', ' a ', 'x'.repeat(41), '---', 'Rece\u202Epción'])(
    'el nombre %j no sirve y no llega a la base',
    async (nombre) => {
      const { recibidos, gestionar } = armar();
      expect(codigo(await gestionar.inscribir(ctx, nombre, null))).toBe(
        'dispositivo.nombre_invalido',
      );
      expect(recibidos).toHaveLength(0);
    },
  );

  it.each([
    ['tope', 'dispositivo.tope'],
    ['nombre-repetido', 'dispositivo.nombre_repetido'],
    ['sin-permiso', 'dispositivo.sin_permiso'],
  ] as const)('si la base responde %s, el error es %s', async (resultado, esperado) => {
    const { gestionar } = armar({ resultado });
    expect(codigo(await gestionar.inscribir(ctx, 'Recepción', null))).toBe(esperado);
  });

  it('quitar uno que no es de la sede dice que no está', async () => {
    const { gestionar } = armar();
    expect(codigo(await gestionar.quitar(ctx, 'd1'))).toBe('ok');
    expect(codigo(await gestionar.quitar(ctx, 'ajeno'))).toBe('dispositivo.no_encontrado');
  });

  it('cada cookie se lee por su nombre exacto y solo con la forma que emite la API', () => {
    const con = (cookie?: string) => ({ headers: { cookie } }) as Request;
    const a = 'a'.repeat(43);
    const b = 'b'.repeat(43);
    const ambas = con(`__Host-gesthor_sesion=${a}; __Host-gesthor_dispositivo=${b}`);
    expect([leerCookieSesion(ambas), leerCookieDispositivo(ambas)]).toEqual([a, b]);
    for (const cookie of [
      undefined,
      `gesthor_dispositivo=${b}`,
      `__Host-gesthor_dispositivo=${b}=`,
    ]) {
      expect(leerCookieDispositivo(con(cookie))).toBeNull();
    }
  });
});

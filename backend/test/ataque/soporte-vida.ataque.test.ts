import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { consultar } from './apoyo-habitaciones';
import {
  abrir,
  accesoDe,
  cerrar,
  limpiarSoporte,
  MOTIVO,
  type Operador,
  persona,
  registroDe,
  visita,
} from './apoyo-soporte';
import { usarIpsDesde } from './cliente';

/** Entrar como el hotel (#118, ADR-0044): quién puede y cuándo deja de servir. */
const { hotelA, hotelB } = inject('entorno');
const personas: Operador[] = [];
let op: Operador;

usarIpsDesde(57344);
beforeAll(async () => {
  op = await nueva();
});
afterAll(() => limpiarSoporte(personas));
async function nueva(nombrado = true): Promise<Operador> {
  const p = await persona(nombrado);
  personas.push(p);
  return p;
}

describe('quién entra', () => {
  it('un dueño que no es operador: 403, con todo lo demás bien', async () => {
    const r = await abrir(await nueva(false), hotelB.empresaId);
    expect([r.estado, r.json?.codigo]).toEqual([403, 'consola.solo_operador']);
  });

  it('sin la contraseña, el código o el motivo no entra', async () => {
    const otra = await nueva();
    for (const [cambios, estado, codigo] of [
      [{ contrasena: 'otra-clave-larga' }, 403, 'cuenta.reautenticacion_invalida'],
      [{ codigo: '000000' }, 403, 'cuenta.reautenticacion_invalida'],
      [{ motivo: '          ' }, 400, undefined],
      [{ motivo: `Mirar la${String.fromCodePoint(0x202e)} caja de ayer` }, 400, undefined],
      [{ hotelId: otra.cuentaId }, 404, 'consola.hotel_inexistente'],
    ] as const) {
      const r = await abrir(otra, hotelB.empresaId, cambios);
      expect(r.estado, JSON.stringify(cambios)).toBe(estado);
      if (codigo) expect(r.json?.codigo).toBe(codigo);
    }
    expect(
      (await registroDe(hotelB.empresaId)).filter((e) => e.usuario_id === otra.cuentaId),
    ).toEqual([]);
  });

  it('el token de soporte no abre otro acceso ni pasa por operador', async () => {
    const { token } = await visita(op, hotelA);
    const r = await abrir({ ...op, token }, hotelB.empresaId);
    expect([r.estado, r.json?.codigo]).toEqual([403, 'soporte.no_permitido']);
  });
});

describe('cuándo deja de servir', () => {
  const RUTA = '/api/v1/habitaciones';
  it('al salir, y queda un solo fin en el registro del hotel, sin repetir por insistir', async () => {
    const quien = await nueva();
    const { llamar } = await visita(quien, hotelB);
    expect((await llamar('GET', RUTA)).estado).toBe(200);
    expect((await cerrar(quien.token)).estado).toBe(204);
    expect((await cerrar(quien.token)).estado).toBe(204);
    expect((await llamar('GET', RUTA)).estado).toBe(401);
    const suyos = (await registroDe(hotelB.empresaId)).filter(
      (e) => e.usuario_id === quien.cuentaId,
    );
    expect(suyos.map((e) => [e.tipo, e.carga.motivo ?? e.carga.cierre])).toEqual([
      ['identidad.soporte-iniciado', MOTIVO],
      ['identidad.soporte-terminado', 'salio'],
    ]);
  });

  it('al entrar a otro hotel, el anterior deja de servir', async () => {
    const quien = await nueva();
    const primera = await visita(quien, hotelA);
    const segunda = await visita(quien, hotelB);
    expect((await primera.llamar('GET', RUTA)).estado).toBe(401);
    expect((await segunda.llamar('GET', RUTA)).estado).toBe(200);
  });

  it('al vencer, al perder el nombramiento o al terminar la sesión con que se abrió', async () => {
    const cortes: ((quien: Operador, token: string) => Promise<unknown>)[] = [
      (_, token) =>
        consultar(
          `UPDATE plataforma.accesos_soporte SET abierto_en = abierto_en - interval '31 minutes',
                  vence_en = vence_en - interval '31 minutes' WHERE id = $1`,
          [accesoDe(token)],
        ),
      ({ cuentaId }) =>
        consultar('DELETE FROM plataforma.operadores WHERE cuenta_id = $1', [cuentaId]),
      ({ cuentaId }) =>
        consultar(
          `UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = 'cierre'
            WHERE cuenta_id = $1 AND revocada_en IS NULL`,
          [cuentaId],
        ),
    ];
    for (const cortar of cortes) {
      const quien = await nueva();
      const { llamar, token } = await visita(quien, hotelB);
      expect((await llamar('GET', RUTA)).estado).toBe(200);
      await cortar(quien, token);
      expect((await llamar('GET', RUTA)).estado).toBe(401);
    }
  });
});

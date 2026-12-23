import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { AVISOS, avisos, limpiarDerechos, sembrarCortesia, sinFuga } from './apoyo-cortesias';
import { entrarCon, marcado, type Sesion } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { enviar, operador, quitarOperadores } from './apoyo-oferta';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Los avisos de módulos (#74): solo el dueño, solo los de su hotel, y sin contar quién los dio ni por qué. */
const { hotelA, hotelB } = inject('entorno');
let duenoA: Sesion;
let duenoB: Sesion;
let op: Sesion & { cuentaId: string };
const playaA = { empresaId: hotelA.empresaId, sedeId: hotelA.sedeSinRol };
const lista = (r: Respuesta) => (r.json?.avisos ?? []) as Record<string, string>[];

usarIpsDesde(242);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  await quitarOperadores();
  duenoA = await entrarCon(hotelA);
  duenoB = await entrarCon(hotelB);
  op = await operador(hotelB.administrador);
});
beforeEach(limpiarDerechos);
afterAll(async () => {
  await limpiarDerechos();
  await quitarOperadores();
  await limpiarPines();
});

describe('avisos entre hoteles y sedes', () => {
  it('cada dueño ve los suyos, de todas sus sedes y ninguno del otro hotel', async () => {
    await sembrarCortesia(hotelA, op.cuentaId, 3);
    await sembrarCortesia(playaA, op.cuentaId, -2, { origen: 'prueba', modulo: 'motor-reservas' });
    await sembrarCortesia(hotelB, op.cuentaId, 5, { modulo: 'lavanderia' });
    const [a, b] = [
      await avisos(duenoA.token, hotelA.sedeId),
      await avisos(duenoB.token, hotelB.sedeId),
    ];
    sinFuga(a, 200, 'dueño A');
    expect(a.cabeceras['cache-control']).toBe('no-store');
    expect(lista(a).map((x) => [x.sedeId, x.modulo, x.origen, x.tipo])).toEqual([
      [hotelA.sedeSinRol, 'motor-reservas', 'prueba', 'vencido'],
      [hotelA.sedeId, 'servicios', 'regalo', 'por-vencer'],
    ]);
    expect(lista(b).map((x) => [x.sedeId, x.modulo])).toEqual([[hotelB.sedeId, 'lavanderia']]);
    for (const r of [a, b]) {
      expect(r.texto).not.toContain('Motivo secreto');
      expect(r.texto).not.toContain(op.cuentaId);
      for (const x of lista(r))
        expect(Object.keys(x).sort()).toEqual(['modulo', 'origen', 'sedeId', 'tipo', 'venceEn']);
    }
  });

  it('la sede ajena en la cabecera no abre nada, y en la consulta no cambia nada', async () => {
    await sembrarCortesia(hotelB, op.cuentaId, 3);
    for (const sede of [hotelB.sedeId, `${hotelA.sedeId},${hotelB.sedeId}`, '*', '']) {
      const r = await avisos(duenoA.token, sede);
      sinFuga(r, 403, sede);
      expect(r.json?.codigo).toBe('acceso.denegado');
    }
    const r = await avisos(
      duenoA.token,
      hotelA.sedeId,
      `?sedeId=${hotelB.sedeId}&empresaId=${hotelB.empresaId}&sedes[]=${hotelB.sedeId}`,
    );
    sinFuga(r, 200, 'consulta');
    expect(lista(r)).toEqual([]);
  });

  it('una sede desactivada ya no avisa, ni un regalo lejano o viejo', async () => {
    await sembrarCortesia(playaA, op.cuentaId, 3);
    await sembrarCortesia(hotelA, op.cuentaId, 20);
    await sembrarCortesia(hotelA, op.cuentaId, -20, { modulo: 'motor-reservas' });
    await consultar(`UPDATE sedes SET estado = 'inactiva' WHERE id = $1`, [hotelA.sedeSinRol]);
    const r = await avisos(duenoA.token, hotelA.sedeId);
    await restaurarHoteles();
    expect(lista(r)).toEqual([]);
  });
});

describe('quién no los ve', () => {
  it('sin sesión 401; administrador, recepción, PIN y hasta la operadora: 403', async () => {
    await sembrarCortesia(hotelA, op.cuentaId, 3);
    sinFuga(await avisos(null, hotelA.sedeId), 401, 'sin sesión');
    const caja = await marcado(duenoA.token);
    const luis = await personaConPin();
    for (const token of [
      (await entrarCon(hotelA.administrador)).token,
      (await entrarCon(hotelA.recepcion)).token,
      (await abrirConPin(caja.cookie, luis)).token,
      op.token,
    ]) {
      const r = await avisos(token, hotelA.sedeId);
      sinFuga(r, 403, 'no es el dueño');
      expect(r.texto).not.toMatch(/servicios|regalo/);
    }
    sinFuga(await avisos(op.token, hotelB.sedeId), 403, 'operadora en su hotel');
  });

  it('es solo de lectura', async () => {
    for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE'])
      expect((await enviar(duenoA.token, metodo, AVISOS, {})).estado).toBe(404);
  });
});

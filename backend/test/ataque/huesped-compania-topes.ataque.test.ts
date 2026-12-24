import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { OPCIONES, sinFuga } from './apoyo-companias';
import { estados } from './apoyo-habitaciones';
import { asociar, limpiarHuespedes, ponerContacto, ruta, sembrarFicha } from './apoyo-huespedes';
import { codigo } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto puede pedir una sola cuenta al asociar una empresa y al buscar opciones (#92), aunque cambie de red. */
const { hotelA } = inject('entorno');
let abusa: Empleado;
let otra: Empleado;
let id: string;

usarIpsDesde(17664);
beforeAll(async () => {
  await restaurarHoteles();
  await limpiarHuespedes();
  [abusa, otra] = (await recepcionistas(2)) as [Empleado, Empleado];
  id = (await sembrarFicha('hotelA', await ponerContacto('hotelA'))).huespedId;
});
afterAll(async () => {
  await limpiarHuespedes();
  await despedir();
  await restaurarHoteles();
});

describe('topes por cuenta', () => {
  /** De diez en diez, cada tanda desde otra IP. */
  async function rotando(veces: number, pedido: (i: number) => [string, string, unknown]) {
    const rs: Respuesta[] = [];
    for (let i = 0; i < veces; i += 10) {
      const llamar = conToken(abusa.token, hotelA.sedeId);
      rs.push(
        ...(await Promise.all(Array.from({ length: 10 }, (_, j) => llamar(...pedido(i + j))))),
      );
    }
    for (const r of rs.filter((x) => x.estado === 429))
      expect(codigo(r)).toBe('solicitud.limite_cuenta');
    return estados(rs);
  }

  it('asociar: 60 por minuto, también los rechazos, y otra cuenta sigue', async () => {
    const n = await rotando(80, (i) => [
      ...(['PUT', ruta(i % 2 ? id : randomUUID(), '/compania')] as [string, string]),
      { companiaId: randomUUID(), version: 1 },
    ]);
    expect(n).toEqual({ 404: 60, 429: 20 });
    sinFuga(await asociar(otra.llamar, id, null), 200, 'otra cuenta');
  });

  it('opciones: 60 por minuto', async () => {
    expect(await rotando(80, () => ['POST', OPCIONES, { texto: '9' }])).toEqual({
      200: 60,
      429: 20,
    });
  });
});

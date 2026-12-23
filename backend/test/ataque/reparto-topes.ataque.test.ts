import { setTimeout as pausa } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { tipoCon } from './apoyo-disponibilidad';
import { estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  cambio,
  dar,
  espera,
  MIAS,
  marcarTarea,
  persona,
  REPARTO,
  repartir,
  reparto,
} from './apoyo-reparto';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto puede pedir una cuenta en el reparto (#89) y si con eso deja a las demás sin trabajar. */
const { hotelA } = inject('entorno');
let ids: readonly string[];

usarIpsDesde(112);
beforeAll(async () => {
  await restaurarHoteles();
  ids = (await tipoCon(await como('dueno'), 4)).ids;
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** De diez en diez, cambiando de red como quien quiere saltarse el límite por IP. */
async function rotando(
  { token }: Empleado,
  veces: number,
  intento: (llamar: Llamar) => Promise<Respuesta>,
): Promise<Respuesta[]> {
  const rs: Respuesta[] = [];
  for (let i = 0; i < veces; i += 10) {
    const llamar = conToken(token, hotelA.sedeId);
    rs.push(...(await Promise.all(Array.from({ length: 10 }, () => intento(llamar)))));
  }
  return rs;
}

describe('topes por cuenta', () => {
  it('ver 60 por minuto; repartir 30; marcar 60; agotar uno no gasta los otros', async () => {
    const [rosa, llaves] = [await persona('camarera'), await persona('ama-de-llaves')];
    await dar(llaves.llamar, ids[0]!, rosa.miembroId);
    expect(estados(await rotando(rosa, 80, (l) => l('GET', MIAS)))).toEqual({ 200: 60, 429: 20 });
    const marcas = await rotando(rosa, 80, (l) => marcarTarea(l, ids[0]!));
    expect(estados(marcas)).toEqual({ 204: 60, 429: 20 });
    expect(estados(await rotando(llaves, 80, (l) => l('GET', REPARTO)))).toEqual({
      200: 60,
      429: 20,
    });
    const igual = [cambio(ids[0], rosa.miembroId, rosa.miembroId)];
    // Una de las treinta fue la de repartir al empezar.
    expect(estados(await rotando(llaves, 40, (l) => repartir(l, igual)))).toEqual({
      204: 29,
      429: 11,
    });
    const frenada = await repartir(llaves.llamar, igual);
    espera(frenada, 429, 'solicitud.limite_cuenta');
    const otra = await persona('ama-de-llaves');
    espera(await repartir(otra.llamar, igual), 204, undefined, 'otra cuenta sigue');
  });
});

describe('un abuso no frena a las demás', () => {
  /** Turnos de `EscriturasPorSede`: uno a la vez y veinte en espera; `EstadosDelDiaPg` deja tres y cien. */
  it('una camarera que marca sesenta veces a la vez no le quita el turno a quien reparte ni a otra camarera', async () => {
    const [rosa, luz] = [await persona('camarera'), await persona('camarera')];
    const llaves = await persona('ama-de-llaves');
    const b = await como('dueno', 'hotelB');
    const antes = (await reparto(llaves.llamar))[ids[1]!]!.asignadaA;
    await dar(llaves.llamar, ids[1]!, rosa.miembroId, antes);
    await dar(llaves.llamar, ids[2]!, luz.miembroId);
    const redes = Array.from({ length: 6 }, () => conToken(rosa.token, hotelA.sedeId));
    const rafaga = Array.from({ length: 60 }, (_, i) =>
      marcarTarea(redes[i % 6]!, ids[1]!, i % 2 ? 'limpia' : 'sucia', i % 2 ? 'sucia' : 'limpia'),
    );
    // Con la ráfaga ya en la cola: cuando a la primera le dicen que está llena.
    await Promise.race([...rafaga.map(async (r) => (await r).estado === 503 || pausa(100))]);
    const [deLuz, deLlaves, enB] = await Promise.all([
      marcarTarea(luz.llamar, ids[2]!),
      repartir(llaves.llamar, [cambio(ids[3], luz.miembroId)]),
      b('GET', REPARTO),
    ]);
    const rs = await Promise.all(rafaga);
    for (const r of [...rs, deLuz, deLlaves]) {
      expect([204, 503], r.texto).toContain(r.estado);
      // La cola llena es reintentable y sin efecto (#80).
      if (r.estado === 503) expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
    }
    expect(enB.estado).toBe(200);
    expect({ luz: deLuz.estado, llaves: deLlaves.estado }).toEqual({ luz: 204, llaves: 204 });
  });
});

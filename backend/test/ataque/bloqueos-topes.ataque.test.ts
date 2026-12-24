import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  apartado,
  apartar,
  guardado,
  liberar,
  masPara,
  niega,
  pedidoBloqueo,
  plazo,
  sinFuga,
  sinTocar,
  vencer,
} from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { porTurnos } from './apoyo-grupos';
import { consultar, estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto se puede apartar (#93, ADR-0027 punto 15): por envío, por grupo, por sede y por minuto. */
const { hotelA } = inject('entorno');
let personal: Empleado[];
let tipo: TipoSembrado;
let otro: TipoSembrado;
const quien = porTurnos(() => personal);

usarIpsDesde(12544);
beforeAll(async () => {
  await limpiar();
  const dueno = await como('dueno');
  tipo = await enVenta(dueno, 50);
  otro = await enVenta(dueno, 50);
  personal = await recepcionistas(12);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

/** Cambiando de red en cada intento, como quien quiere saltarse el límite por IP. */
async function rotando(e: Empleado, n: number, intento: (llamar: Llamar) => Promise<Respuesta>) {
  const rs: Respuesta[] = [];
  for (let i = 0; i < n; i += 1) rs.push(await intento(conToken(e.token, hotelA.sedeId)));
  return rs;
}
/** Bloqueos vivos en noches lejanas, sin gastar el cupo de nadie. */
const sembrar = (grupoId: string, n: number) =>
  consultar(
    `WITH b AS (
       INSERT INTO bloqueos (empresa_id, sede_id, id, grupo_id, entrada, salida, hasta)
       SELECT $1, $2, gen_random_uuid(), $3, $4::date + i, $4::date + i + 1, $4::date
         FROM generate_series(1, $5::int) i RETURNING *)
     INSERT INTO habitaciones_apartadas (empresa_id, sede_id, bloqueo_id, habitacion_id, tipo_id)
     SELECT empresa_id, sede_id, id, $6, $7 FROM b`,
    [hotelA.empresaId, hotelA.sedeId, grupoId, dia(300), n, otro.ids[0], otro.tipoId],
  );

describe('por envío', () => {
  it('50 habitaciones y 31 noches sí; 51, sumadas entre tipos también, o 32 no', async () => {
    const lleno = await apartado(quien(), tipo.tipoId, 50, { salida: dia(41) });
    expect((await guardado(lleno.p.bloqueoId))?.habitaciones).toBe(50);
    sinFuga(await liberar(quien(), lleno.p.bloqueoId), 200, 'liberar');
    await sinTocar(async () => {
      sinFuga(await apartar(quien(), pedidoBloqueo(tipo.tipoId, 51)), 400, '51');
      const repartidas = [tipo, otro].map((t, i) => ({ tipoId: t.tipoId, cuantas: 25 + i }));
      const suma = pedidoBloqueo(tipo.tipoId, 1, { habitaciones: repartidas });
      sinFuga(await apartar(quien(), suma), 400, '25 + 26');
      const larga = pedidoBloqueo(tipo.tipoId, 1, { salida: dia(42) });
      niega(await apartar(quien(), larga), 400, 'bloqueo.muy_largo');
    });
  });
});

describe('vivos a la vez', () => {
  it('veinte por grupo: el 21 no; uno liberado o vencido deja lugar, otro grupo sigue', async () => {
    const { p } = await apartado(quien(), tipo.tipoId);
    const { p: segundo } = await apartado(quien(), tipo.tipoId);
    await sembrar(p.grupoId, 19);
    const mas = () => apartar(quien(), masPara(p.grupoId, tipo.tipoId));
    await sinTocar(async () => niega(await mas(), 409, 'bloqueo.tope_del_grupo'));
    sinFuga(await apartar(quien(), masPara(segundo.grupoId, tipo.tipoId)), 201, 'otro grupo');
    // El mismo envío de antes, con el grupo lleno, sigue siendo un reintento.
    sinFuga(await apartar(quien(), p), 201, 'reintento');
    await vencer(p.bloqueoId);
    sinFuga(await mas(), 201, 'deja lugar');
    niega(await mas(), 409, 'bloqueo.tope_del_grupo');
  });

  it('cien por sede: el 101 no, y en la otra sede sí', async () => {
    await consultar('DELETE FROM habitaciones_apartadas WHERE sede_id = $1', [hotelA.sedeId]);
    await consultar('DELETE FROM bloqueos WHERE sede_id = $1', [hotelA.sedeId]);
    const { p } = await apartado(quien(), tipo.tipoId);
    await sembrar(p.grupoId, 98);
    const ultima = await apartado(quien(), tipo.tipoId);
    await sinTocar(async () => {
      niega(await apartar(quien(), pedidoBloqueo(tipo.tipoId)), 409, 'bloqueo.tope_de_la_sede');
    });
    const playa = await enVenta(await como('dueno', 'hotelA', hotelA.sedeSinRol), 1);
    const [enPlaya] = await recepcionistas(1, 'hotelA', hotelA.sedeSinRol);
    if (enPlaya) await apartado(enPlaya.llamar, playa.tipoId);
    sinFuga(await liberar(quien(), ultima.p.bloqueoId), 200, 'liberar');
    await apartado(quien(), tipo.tipoId);
  });
});

describe('por minuto y cuenta', () => {
  it('apartar: 10, también lo mal escrito y cambiando de red; otra cuenta sigue', async () => {
    const [abusa] = await recepcionistas(1);
    if (!abusa) throw new Error('sin personal');
    const rs = await rotando(abusa, 14, (llamar) => apartar(llamar, {}));
    expect(estados(rs)).toEqual({ 400: 10, 429: 4 });
    const frenada = rs.at(-1);
    expect(frenada?.json?.codigo).toBe('solicitud.limite_cuenta');
    expect(Number(frenada?.cabeceras['retry-after'])).toBeGreaterThan(0);
    niega(await liberar(abusa.llamar, randomUUID()), 404, 'bloqueo.no_encontrado');
    sinFuga(await apartar(quien(), {}), 400, 'otra cuenta');
  });

  it('prorrogar y liberar: 30 cada uno', async () => {
    const [abusa] = await recepcionistas(1);
    if (!abusa) throw new Error('sin personal');
    const id = randomUUID();
    const plazos = await rotando(abusa, 33, (llamar) => plazo(llamar, id, dia(3)));
    expect(estados(plazos)).toEqual({ 404: 30, 429: 3 });
    const sueltas = await rotando(abusa, 33, (llamar) => liberar(llamar, id));
    expect(estados(sueltas)).toEqual({ 404: 30, 429: 3 });
  });
});

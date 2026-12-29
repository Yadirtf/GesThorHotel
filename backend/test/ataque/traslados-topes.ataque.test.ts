import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { consultar, estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  CARTERA,
  conRoles,
  debe,
  deshacerPase,
  estadoDe,
  fiada,
  hotelListo,
  type HotelListo,
  limpiarTraslados,
  niega,
  pasada,
  pasar,
  sinFuga,
  sinPasar,
  traslado,
  verTraslados,
} from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto puede pedir cada persona y cuántas veces se pasa una cuenta (#101). */
const { sedeId, empresaId } = inject('entorno').hotelA;
let h: HotelListo;
let empresa: string;
let ana: Llamar;

usarIpsDesde(36096);
beforeAll(async () => {
  await limpiarTraslados();
  h = await hotelListo(await como('dueno'), 3);
  empresa = await fiada();
  ana = (await conRoles('recepcion')).llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

/** De diez en diez, cambiando de red como quien quiere saltarse el límite por IP. */
async function rotando(token: string, veces: number, intento: (l: Llamar) => Promise<Respuesta>) {
  const rs: Respuesta[] = [];
  for (let i = 0; i < veces; i += 10) {
    const llamar = conToken(token, sedeId);
    rs.push(...(await Promise.all(Array.from({ length: 10 }, () => intento(llamar)))));
  }
  return rs;
}

it('pasar y deshacer comparten 20 por minuto, cuenten o no; otra persona sigue', async () => {
  const id = await h.reservada(ana);
  await sinPasar(async () => {
    const abusa = (await conRoles('administrador')).token;
    let i = 0;
    const rs = await rotando(abusa, 40, (l) =>
      (i += 1) % 2 ? pasar(l, id, {}) : deshacerPase(l, id, randomUUID()),
    );
    expect(rs.filter((r) => r.estado === 429)).toHaveLength(20);
    for (const r of rs) expect([400, 404, 429]).toContain(r.estado);
    const frenada = rs.find((r) => r.estado === 429)!;
    niega(frenada, 429, 'solicitud.limite_cuenta');
    niega(await pasar(ana, id, traslado(empresa)), 409, 'folio.aun_puede_cambiar');
  });
});

it('ver lo pasado, 120 por minuto; la cartera y un estado de cuenta, 60: ni probando ids al azar', async () => {
  const { token } = await conRoles('recepcion');
  const vistas = await rotando(token, 140, (l) => verTraslados(l, randomUUID()));
  expect(estados(vistas)).toEqual({ 404: 120, 429: 20 });
  const contador = (await conRoles('contador')).token;
  expect(estados(await rotando(contador, 80, (l) => l('GET', CARTERA)))).toEqual({
    ...{ 200: 60, 429: 20 },
  });
  expect(estados(await rotando(contador, 80, (l) => estadoDe(l, randomUUID())))).toEqual({
    ...{ 404: 60, 429: 20 },
  });
});

it('a la quincuagésima vez se frena, pero lo pasado todavía se deshace', async () => {
  const { id } = await h.conLlegada(ana, { companiaId: empresa });
  // 49 pasados y deshechos, como superusuario.
  await consultar(
    `WITH o AS (INSERT INTO traslados_folio (empresa_id, sede_id, id, reserva_id, cuenta, compania_id, monto, plazo_dias, registrado_por)
       SELECT $1, $2, gen_random_uuid(), $3, 1, $4, 1000, 30, $1 FROM generate_series(1, 49) RETURNING *)
     SELECT id FROM o`,
    [empresaId, sedeId, id, empresa],
  );
  await consultar(
    `INSERT INTO traslados_folio (empresa_id, sede_id, id, reserva_id, cuenta, compania_id, monto, plazo_dias, anula_id, motivo, registrado_por)
     SELECT empresa_id, sede_id, gen_random_uuid(), reserva_id, cuenta, compania_id, -monto, plazo_dias, id, 'cambio-la-cuenta', empresa_id
       FROM traslados_folio WHERE reserva_id = $1`,
    [id],
  );
  const { trasladoId } = await pasada(ana, id, empresa);
  const jefa = (await conRoles('administrador')).llamar;
  sinFuga(await deshacerPase(jefa, id, trasladoId), 200, 'deshacer el 50');
  niega(await pasar(ana, id, traslado(empresa)), 409, 'folio.lleno');
  expect(await debe(empresa)).toEqual([0, 100, 2]);
  // El estado de cuenta va por páginas y no repite ni salta.
  const vistos: string[] = [];
  let cursor: string | undefined;
  do {
    const r = await estadoDe(jefa, empresa, cursor);
    sinFuga(r, 200, 'página');
    vistos.push(...(r.json!.renglones as { id: string }[]).map((c) => c.id));
    cursor = (r.json!.siguiente as string | null) ?? undefined;
  } while (cursor);
  expect([vistos.length, new Set(vistos).size]).toEqual([50, 50]);
});

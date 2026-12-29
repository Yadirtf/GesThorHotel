import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { comoRol, resultadoSql, tipoCon } from './apoyo-disponibilidad';
import { consultar, estados } from './apoyo-habitaciones';
import { limpias } from './apoyo-llegadas';
import { enBase, encargar, enviar, guardada, niega, OTRO_DIA } from './apoyo-marcas';
import { AYER, espera, fotoReparto, persona } from './apoyo-reparto';
import { conToken, despedir } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** `cambio_id` para quien ya tiene SQL con un rol de la API (#104, 0060), y el tope por cuenta con el cuerpo nuevo. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const enCentro = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
const conLasDos = { ...enCentro, sedes: [hotelA.sedeId, hotelA.sedeSinRol] };
let mias: readonly string[];
let playa: string;
let ajena: string;

usarIpsDesde(52480);
beforeAll(async () => {
  await restaurarHoteles();
  mias = (await tipoCon(await como('dueno'), 4)).ids;
  playa = (await tipoCon(await como('dueno', 'hotelA', hotelA.sedeSinRol), 1)).ids[0]!;
  ajena = (await tipoCon(await como('dueno', 'hotelB'), 1)).ids[0]!;
  await limpias([...mias.slice(0, 3), playa, ajena], 'sucia');
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

it('en otra sede u hotel no se lee, ni se cambia, ni se inserta el cambio', async () => {
  const antes = await fotoReparto();
  const poner = 'UPDATE estados_habitacion SET cambio_id = $2 WHERE habitacion_id = $1';
  for (const contexto of [enCentro, conLasDos])
    for (const id of [playa, ajena])
      expect(await resultadoSql(contexto, poner, [id, randomUUID()])).toBe(0);
  const leer = 'SELECT cambio_id FROM estados_habitacion WHERE habitacion_id = ANY($1)';
  expect(await resultadoSql(enCentro, leer, [[playa, ajena]])).toBe(0);
  expect(await resultadoSql(conLasDos, leer, [[playa, ajena]])).toBe(1);
  expect(await resultadoSql({}, leer, [[...mias, playa, ajena]])).toBe(0);
  const insertar = `INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado, cambio_id)
                    VALUES ($1, $2, $3, 'limpia', gen_random_uuid())
                    ON CONFLICT ON CONSTRAINT estados_habitacion_pkey DO UPDATE SET cambio_id = excluded.cambio_id`;
  for (const llave of [
    [hotelA.empresaId, hotelA.sedeSinRol, playa],
    [hotelB.empresaId, hotelB.sedeId, ajena],
  ])
    expect(await resultadoSql(conLasDos, insertar, llave)).toBe(SIN_PERMISO);
  expect(await fotoReparto()).toEqual(antes);
});

it('los demás roles no lo cambian, y el disparador no se quita ni se llama', async () => {
  const cambiar = 'UPDATE estados_habitacion SET cambio_id = gen_random_uuid()';
  for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_auditoria', 'gesthor_lectura'])
    expect(await resultadoSql(enCentro, cambiar, [], rol), rol).toBe(SIN_PERMISO);
  for (const sql of [
    'ALTER TABLE estados_habitacion DISABLE TRIGGER anotar_cuando_se_marco',
    'ALTER TABLE estados_habitacion ALTER cambio_id DROP NOT NULL',
    'DROP TRIGGER anotar_cuando_se_marco ON estados_habitacion',
    'SELECT public.anotar_cuando_se_marco()',
  ])
    expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
  expect(await resultadoSql(enCentro, 'UPDATE estados_habitacion SET cambio_id = NULL')).toBe(
    '23502',
  );
});

it('ningún cambio conserva el id: ni repetir el estado, ni poner el mismo, ni varias a la vez', async () => {
  const id = mias[0]!;
  const vistos = new Set([(await enBase(id))!.cambio]);
  for (const sql of [
    "UPDATE estados_habitacion SET estado = 'sucia' WHERE habitacion_id = $1",
    'UPDATE estados_habitacion SET cambio_id = cambio_id WHERE habitacion_id = $1',
    `INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado)
     SELECT empresa_id, sede_id, id, 'sucia' FROM habitaciones WHERE id = $1
     ON CONFLICT ON CONSTRAINT estados_habitacion_pkey DO UPDATE SET estado = excluded.estado`,
  ]) {
    expect(await resultadoSql(enCentro, sql, [id]), sql).toBe(1);
    vistos.add((await enBase(id))!.cambio);
  }
  expect(vistos.size).toBe(4);
  await comoRol(enCentro, (c) => c.query("UPDATE estados_habitacion SET estado = 'sucia'"));
  const [n] = await consultar<{ filas: number; distintos: number }>(
    'SELECT count(*)::int AS filas, count(DISTINCT cambio_id)::int AS distintos FROM estados_habitacion WHERE habitacion_id = ANY($1)',
    [mias],
  );
  expect(n).toEqual({ filas: 3, distintos: 3 });
});

it('sesenta marcas por minuto y cuenta, sumando las dos formas, los rechazos y varias redes', async () => {
  const [rosa, luz] = [await persona('camarera'), await persona('camarera')];
  await encargar(rosa, [mias[1]!]);
  await encargar(luz, [mias[2]!]);
  const id = mias[1]!;
  const rs: Respuesta[] = [];
  for (let i = 0; i < 8; i += 1) {
    const llamar = conToken(rosa.token, hotelA.sedeId);
    const cuerpos = Array.from({ length: 10 }, (_, k) => {
      if (k % 3 === 0) return { estado: 'sucia', estadoVisto: 'sucia' };
      return guardada(randomUUID(), k % 3 === 1 ? { fecha: AYER } : { estado: 'sucia' });
    });
    rs.push(...(await Promise.all(cuerpos.map((c) => enviar(llamar, id, c)))));
  }
  expect(estados(rs)).toEqual({ 204: 42, 409: 18, 429: 20 });
  espera(await enviar(rosa.llamar, id, guardada(null)), 429, 'solicitud.limite_cuenta');
  niega(await enviar(luz.llamar, mias[2]!, guardada(null, { fecha: AYER })), OTRO_DIA);
  espera(await enviar(luz.llamar, mias[2]!, guardada((await enBase(mias[2]!))!.cambio)), 204);
});

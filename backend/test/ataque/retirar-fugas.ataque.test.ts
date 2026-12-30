import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { conHoy } from './apoyo-auditoria';
import { avisos, sinFuga } from './apoyo-cortesias';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { enviar, quitarOperadores } from './apoyo-oferta';
import { suSede } from './apoyo-ordenes-plan';
import {
  conRegalo,
  duena,
  type Duena,
  FICHA,
  ficha,
  limpiar,
  operadora,
  retirar,
  retiro,
  vaciar,
} from './apoyo-retirar';
import { type Respuesta, usarIpsDesde } from './cliente';

/** A dónde llegan el motivo, el NIT y quién retira (#112): a la ficha de la operadora y a ninguna otra parte. */
const HOSTIL =
  'SECRETO-7 <img src=x onerror=alert(1)>"},{"a":1 \u202e\u2028 \'); DROP TABLE sedes; --';
let op: Duena;
let victima: Duena;
let nit: string;
let marca: number;

usarIpsDesde(60_160);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
  [op, victima] = [await operadora(), await duena()];
  const [fila] = await consultar<{ nit: string }>(
    'SELECT nit FROM empresas WHERE empresa_id = $1',
    [victima.hotel.empresaId],
  );
  nit = fila!.nit;
});
afterAll(async () => {
  await limpiar();
});
const mirar = (ruta: string) =>
  enviar(victima.token, 'GET', ruta, undefined, suSede(victima.token));

it('un motivo hostil vuelve tal cual en la ficha, como JSON, y en ninguna respuesta del hotel', async () => {
  const vence = await conRegalo(victima.hotel, op.cuentaId, 3);
  const r = await retirar(op.token, retiro(victima.hotel, vence, { motivo: HOSTIL }));
  sinFuga(r, 200, 'retiro');
  expect(r.texto).not.toContain('SECRETO-7');
  const f = await ficha(op.token, victima.hotel.empresaId);
  expect(f.json).toMatchObject({ nit, historial: [{ tipo: 'revocar', motivo: HOSTIL }, {}] });
  expect(f.cabeceras['content-type']).toMatch(/^application\/json/);
  expect(f.cabeceras['x-content-type-options']).toBe('nosniff');

  let actividad: Respuesta;
  for (let i = 0; ; i += 1) {
    actividad = await mirar(conHoy());
    if (actividad.texto.includes('modulo-apagado') || i === 40) break;
    await esperar(250);
  }
  expect(actividad.estado, actividad.texto).toBe(200);
  expect(actividad.texto).toContain('suscripciones.modulo-apagado');
  const delHotel = [
    actividad,
    await avisos(victima.token, victima.hotel.sedeId),
    await mirar('/api/v1/mi-plan'),
    await mirar('/api/v1/mi-acceso'),
  ];
  for (const x of delHotel) {
    expect(x.estado).toBe(200);
    for (const secreto of ['SECRETO-7', 'Motivo secreto', op.cuentaId])
      expect(x.texto).not.toContain(secreto);
  }
  const hechos = await consultar<{ todo: string }>(
    `SELECT carga::text AS todo FROM plataforma.outbox WHERE empresa_id = $1
     UNION ALL SELECT carga::text FROM auditoria WHERE empresa_id = $1`,
    [victima.hotel.empresaId],
  );
  expect(hechos.map((h) => h.todo).join()).not.toMatch(/SECRETO-7|Motivo secreto/);
});

it('el historial trae 20, lo más nuevo primero, solo de sedes activas y sin quién ni con qué pago', async () => {
  await consultar(
    `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, pago_ref, actor_id)
     SELECT $1, $2, 'lavanderia', 'otorgar', 'suscripcion', now(), now() + g * interval '1 day', 'PAGO-' || g, $3
       FROM generate_series(1, 25) g`,
    [victima.hotel.empresaId, victima.hotel.sedeId, op.cuentaId],
  );
  const f = await ficha(op.token, victima.hotel.empresaId);
  sinFuga(f, 200, 'ficha');
  const historial = f.json?.historial as Record<string, string>[];
  expect(historial).toHaveLength(20);
  const fechas = historial.map((h) => h.registradoEn!);
  expect(fechas).toEqual([...fechas].sort().reverse());
  expect(f.texto).not.toMatch(/PAGO-|solicitud|actor|pagoRef/);
  expect(f.texto).not.toContain(op.cuentaId);
});

it('aunque falle la base en cada paso, ni el NIT, ni el motivo, ni la razón social quedan en el registro', async () => {
  await vaciar(victima.hotel);
  const vence = await conRegalo(victima.hotel, op.cuentaId);
  const { empresaId } = victima.hotel;
  const funcion = 'EXECUTE ON FUNCTION plataforma.hotel_para_operador(uuid, uuid)';
  const columnas =
    '(empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, motivo, pago_ref, solicitud_id)';
  const fallar = async (permiso: string, pedir: () => Promise<Respuesta>, estado = 500) => {
    await consultar(`REVOKE ${permiso} FROM gesthor_app`, []);
    try {
      sinFuga(await pedir(), estado, permiso);
    } finally {
      await consultar(`GRANT ${permiso} TO gesthor_app`, []);
    }
  };
  const conMotivo = () => retirar(op.token, retiro(victima.hotel, vence, { motivo: HOSTIL }));
  await fallar(funcion, () => ficha(op.token, empresaId));
  await fallar(funcion, conMotivo);
  await fallar(`INSERT ${columnas} ON movimientos_derecho`, conMotivo);
  await fallar('SELECT ON movimientos_derecho', () => ficha(op.token, empresaId));
  // Un NIT pegado en la dirección: 404 sin eco y sin anotarlo.
  const r = await ficha(op.token, nit);
  sinFuga(r, 404, 'NIT en la ruta');
  expect(r.texto).not.toContain(nit);
  sinFuga(await enviar(op.token, 'GET', `${FICHA}?nit=${nit}`), 400, 'NIT en la consulta');
  const registro = registroDesde(marca);
  for (const secreto of [nit, 'SECRETO-7', 'Motivo secreto', 'Hotel Nuevo SAS'])
    expect(registro).not.toContain(secreto);
  // `empresa_id` sí es un campo del registro; las consultas y sus valores, no.
  expect(registro).not.toMatch(
    /plataforma\.|_para_operador|movimientos_derecho|solicitud_id|params:|SELECT |INSERT INTO/,
  );
});

import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import {
  alojado,
  APELLIDO,
  eventosDeFirma,
  FUGA_FIRMAS,
  firmada,
  firmar,
  hoja,
  limpiarFirmas,
  noHay,
  type PorFirmar,
  porNombre,
  quienFirma,
  sinFuga,
  trazo,
  verFirma,
} from './apoyo-firmas';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { ponerContacto } from './apoyo-huespedes';
import { FUGA_LLEGADAS, limpiasEnVenta, ver } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Dónde queda la firma (#98, ADR-0032): cifrada en su fila y en ninguna otra parte. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let rosa: Empleado;
let [dibujada, escrita]: PorFirmar[] = [];
const huellas: string[] = [];
const TRAZO = trazo(33);

usarIpsDesde(32768);
beforeAll(async () => {
  await limpiarFirmas();
  const t: TipoSembrado = await limpiasEnVenta(await como('dueno'), 2);
  [rosa] = (await recepcionistas(1)) as [Empleado];
  const leido = await ponerContacto('hotelA');
  dibujada = await alojado(rosa.llamar, t.tipoId, t.ids[0]!, await quienFirma(leido));
  escrita = await alojado(rosa.llamar, t.tipoId, t.ids[1]!, await quienFirma(leido, 'Betoqx'));
  for (const [a, firma] of [
    [dibujada, TRAZO],
    [escrita, porNombre('Betoqx Firmaqx')],
  ] as const) {
    const { cuerpo } = await firmada(rosa.llamar, a, firma);
    huellas.push(cuerpo.huella);
    sinFuga(await firmar(rosa.llamar, a.id, { ...cuerpo, firma: trazo(1) }), 409, 'otra');
  }
});
afterAll(async () => {
  await despedir();
  await limpiarFirmas();
});
const secretos = () => [/qx/, new RegExp(APELLIDO), /384,220|384, 220/, ...huellas];

it('al verla va lo necesario: ni ids de huésped, ni autorización, ni huella; y nada queda en caché', async () => {
  const r = await verFirma(rosa.llamar, dibujada!.id, dibujada!.llegadaId);
  sinFuga(r, 200, 'ver');
  expect(Object.keys(r.json!).sort()).toEqual(['en', 'firma', 'hoja']);
  expect(Object.keys(r.json!.hoja as object).sort()).toEqual([
    ...['habitacion', 'huesped', 'llegada', 'salida', 'sede', 'texto', 'version'],
  ]);
  for (const oculto of [dibujada!.huespedId, dibujada!.llegadaId, huellas[0]!])
    expect(r.texto).not.toContain(oculto);
});

it('la firma no aparece en las demás rutas de la reserva', async () => {
  const { id } = escrita!;
  for (const r of [
    await ver(rosa.llamar, id),
    await hoja(rosa.llamar, id),
    await rosa.llamar('GET', `${RESERVAS}/${id}`),
    await rosa.llamar('GET', RESERVAS),
  ]) {
    expect(r.estado, r.texto).toBe(200);
    for (const secreto of [/Firmaqx/, /384,220/, /trazos/, ...huellas])
      expect(r.texto).not.toMatch(secreto);
  }
});

it('la actividad dice quién y de cuál reserva, nada de lo firmado; la ve el dueño y no recepción', async () => {
  const eventos = await eventosDeFirma(dibujada!.id);
  expect(eventos.map((e) => e.tipo)).toEqual(['reservas.hoja-firmada', 'reservas.firma-vista']);
  for (const { usuario, carga } of eventos) {
    expect(usuario).toBe(rosa.cuentaId);
    expect(Object.keys(carga).sort()).toEqual(['llegadaId', 'numero', 'reservaId']);
  }
  const [todo] = await consultar<{ t: string }>(
    `SELECT string_agg(to_jsonb(o)::text, ' ') AS t FROM plataforma.outbox o
      WHERE empresa_id = $1 AND tipo LIKE 'reservas.%firma%'`,
    [hotelA.empresaId],
  );
  for (const secreto of secretos()) expect(todo!.t).not.toMatch(secreto);
  const ruta = `/api/v1/auditoria?desde=${dia(-1)}&hasta=${dia(1)}`;
  sinFuga(await rosa.llamar('GET', ruta), 403, 'recepción');
  const r = await (await como('dueno'))('GET', ruta);
  expect(r.estado, r.texto).toBe(200);
  expect(r.texto).toContain('reservas.firma-vista');
  for (const secreto of [/Firmaqx/, /384,220/, ...huellas]) expect(r.texto).not.toMatch(secreto);
});

it('en la base solo está cifrada, y dos iguales no se parecen', async () => {
  const filas = await consultar<{ cifrado: Buffer }>(
    'SELECT cifrado FROM firmas_llegada WHERE llegada_id = ANY($1)',
    [[dibujada!.llegadaId, escrita!.llegadaId]],
  );
  expect(filas).toHaveLength(2);
  for (const { cifrado } of filas)
    // Lo cifrado son bytes al azar: dos letras sueltas («qx») salen por casualidad; una palabra entera, no.
    for (const secreto of [/Firmaqx/, ...secretos().slice(1), /trazo|hoja|huesped/])
      expect(cifrado.toString('latin1')).not.toMatch(secreto);
  expect(filas[0]!.cifrado.subarray(0, 12)).not.toEqual(filas[1]!.cifrado.subarray(0, 12));
});

it('el registro de la API no guarda nombres, trazos, huellas ni la base', async () => {
  noHay(await verFirma(rosa.llamar, escrita!.id, dibujada!.llegadaId), 'cruzada');
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(/"level":(50|60)/);
  for (const secreto of [...secretos(), FUGA_LLEGADAS, FUGA_FIRMAS])
    expect(registro).not.toMatch(secreto);
});

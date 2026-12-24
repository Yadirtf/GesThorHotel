import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cuerpo, mover } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import {
  alojado,
  cuantasFirmas,
  eventosDeFirma,
  FUGA_FIRMAS,
  firmada,
  firmar,
  type HojaVista,
  hoja,
  limpiarFirmas,
  niega,
  noHay,
  pedidoDe,
  quienFirma,
  sinFuga,
  trazo,
  verFirma,
} from './apoyo-firmas';
import { estados, registroDesde } from './apoyo-habitaciones';
import { type Leido, ponerContacto, revocar, ruta } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { deshacer, FUGA_LLEGADAS, limpiasEnVenta } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Firmar la llegada a la vez que todo lo demás (#98): una firma, de la hoja que se mostró y con permiso. */
const marca = registroDesde().length;
let personal: Empleado[];
let t: TipoSembrado;
let leido: Leido;
let [turno, habitacion] = [0, 0];
const VUELTAS = [0, 1, 2, 3, 4, 5, 6, 7];

usarIpsDesde(32256);
beforeAll(async () => {
  await limpiarFirmas();
  personal = await recepcionistas(12);
  t = await limpiasEnVenta(await como('dueno'), 50);
  leido = await ponerContacto('hotelA');
});
afterAll(async () => {
  await despedir();
  await limpiarFirmas();
});
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
async function lista() {
  const habitacionId = t.ids[(habitacion += 1)]!;
  const a = await alojado(alguien(), t.tipoId, habitacionId, await quienFirma(leido));
  return { ...a, ...(await pedidoDe(alguien(), a)), habitacionId };
}
const FIRMADA = 'reservas.hoja-firmada';
const tipos = async (id: string) => (await eventosDeFirma(id)).map((e) => e.tipo);

describe('contra otra firma', () => {
  it('doce iguales: todas 200 con la misma hora y una sola; doce distintas: gana una y es la que se ve', async () => {
    const [a, b] = [await lista(), await lista()];
    const iguales = await Promise.all(personal.map((e) => firmar(e.llamar, a.id, a.cuerpo)));
    expect(estados(iguales)).toEqual({ 200: 12 });
    for (const r of iguales) expect(r.json).toEqual(iguales[0]!.json);
    const distintas = await Promise.all(
      personal.map((e, i) => firmar(e.llamar, b.id, { ...b.cuerpo, firma: trazo(i) })),
    );
    expect(estados(distintas)).toEqual({ 200: 1, 409: 11 });
    for (const r of distintas.filter((x) => x.estado === 409)) niega(r, 'firma.ya_registrada');
    const ganadora = distintas.findIndex((r) => r.estado === 200);
    for (const { id, llegadaId } of [a, b]) {
      expect(await cuantasFirmas(llegadaId)).toBe(1);
      expect(await tipos(id)).toEqual([FIRMADA]);
    }
    const vista = await verFirma(alguien(), b.id, b.llegadaId);
    expect(vista.json?.firma).toEqual(trazo(ganadora));
  });
});

describe('contra lo demás', () => {
  it('deshacer la llegada: queda firmada antes, o no queda', async () => {
    for (const i of VUELTAS) {
      const a = await lista();
      const [firme, deshecha] = await Promise.all([
        esperar(i % 3).then(() => firmar(alguien(), a.id, a.cuerpo)),
        esperar(i % 4).then(() => deshacer(alguien(), a.id, a.llegadaId)),
      ]);
      expect(deshecha.estado, deshecha.texto).toBe(200);
      if (firme.estado !== 200) niega(firme, 'llegada.no_registrada');
      expect(await cuantasFirmas(a.llegadaId)).toBe(firme.estado === 200 ? 1 : 0);
      noHay(await verFirma(alguien(), a.id, a.llegadaId), 'recepción ya no la ve');
    }
  });

  it('retirar el permiso: nunca se guarda después, y desde ahí no se ve', async () => {
    for (const i of VUELTAS) {
      const a = await lista();
      const [firme, retirado] = await Promise.all([
        esperar(i % 3).then(() => firmar(alguien(), a.id, a.cuerpo)),
        esperar(i % 4).then(() => revocar(alguien(), a.huespedId)),
      ]);
      expect(retirado.estado, retirado.texto).toBe(200);
      if (firme.estado !== 200) niega(firme, 'firma.sin_autorizacion');
      expect(await cuantasFirmas(a.llegadaId)).toBe(firme.estado === 200 ? 1 : 0);
      if (firme.estado === 200)
        niega(await verFirma(alguien(), a.id, a.llegadaId), 'firma.sin_autorizacion');
      expect((await hoja(alguien(), a.id)).texto).not.toMatch(/qx/);
    }
  });
});

describe('contra lo que cambia la hoja o el permiso', () => {
  it('verla mientras se retira el permiso: cada vista que respondió dejó constancia, y ninguna más', async () => {
    const a = await lista();
    await firmada(alguien(), a);
    const [retirado, ...vistas] = await Promise.all([
      esperar(3).then(() => revocar(alguien(), a.huespedId)),
      ...personal.map((e, i) => esperar(i).then(() => verFirma(e.llamar, a.id, a.llegadaId))),
    ]);
    expect(retirado.estado).toBe(200);
    for (const r of vistas.filter((x) => x.estado !== 200)) niega(r, 'firma.sin_autorizacion');
    const buenas = vistas.filter((r) => r.estado === 200).length;
    expect((await tipos(a.id)).filter((x) => x === 'reservas.firma-vista')).toHaveLength(buenas);
  });

  it('alargar o corregir el nombre: se guarda la hoja que se mostró, o se pide otra vez', async () => {
    for (const i of VUELTAS) {
      const a = await lista();
      const alarga = i % 2 === 0;
      const cambios = { versionVista: 2, totalVisto: '360000.00' };
      const [firme, cambio] = await Promise.all([
        esperar(i % 3).then(() => firmar(alguien(), a.id, a.cuerpo)),
        esperar(i % 4).then(() =>
          alarga
            ? mover(alguien(), a.id, cuerpo(a.habitacionId, [0, 3], cambios))
            : alguien()('PATCH', ruta(a.huespedId), { version: 1, nombres: 'Betoqx' }),
        ),
      ]);
      expect(cambio.estado, cambio.texto).toBe(200);
      const buena = firme.estado === 200;
      if (!buena) niega(firme, 'firma.hoja_cambio');
      const { hoja: guardada } = buena
        ? ((await verFirma(alguien(), a.id, a.llegadaId)).json as { hoja: HojaVista })
        : await pedidoDe(alguien(), a);
      if (buena) expect(guardada).toEqual(a.hoja);
      else if (alarga) expect(guardada.salida).toBe(dia(3));
      else expect(guardada.huesped).toContain('Betoqx');
      // El reintento de lo que ya quedó vale aunque la reserva cambiara.
      if (buena) sinFuga(await firmar(alguien(), a.id, a.cuerpo), 200, 'repetir');
    }
  });
});

it('ninguna carrera dejó errores del servidor ni nombres de la base en el registro', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(/"level":(50|60)/);
  for (const fuga of [FUGA_LLEGADAS, FUGA_FIRMAS]) expect(registro).not.toMatch(fuga);
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { personalCon } from './apoyo-estados';
import {
  alojado,
  conRolEn,
  eventosDeFirma,
  firmada,
  firmar,
  hoja,
  inventada,
  limpiarFirmas,
  niega,
  noHay,
  pedidoDe,
  type PorFirmar,
  quienFirma,
  sinFirmar,
  sinFuga,
  trazo,
  verFirma,
} from './apoyo-firmas';
import { type Leido, ponerContacto } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { deshacer, enSede, limpiasEnVenta, llegar, pedido } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** La firma de llegada (#98, ADR-0032): quién la pide, la guarda y la ve, y de cuál reserva. */
const { hotelA, hotelB } = inject('entorno');
let [rosa, enPlaya, enB]: Empleado[] = [];
let t: TipoSembrado;
let leido: Leido;
let a: PorFirmar;
let turno = 0;

usarIpsDesde(31232);
beforeAll(async () => {
  await limpiarFirmas();
  t = await limpiasEnVenta(await como('dueno'), 8);
  [rosa] = await recepcionistas(1);
  [enPlaya] = await recepcionistas(1, 'hotelA', hotelA.sedeSinRol);
  [enB] = await recepcionistas(1, 'hotelB');
  leido = await ponerContacto('hotelA');
  a = await nuevo();
});
afterAll(async () => {
  await despedir();
  await limpiarFirmas();
});
const nuevo = async () =>
  alojado(rosa!.llamar, t.tipoId, t.ids[(turno += 1)]!, await quienFirma(leido));
const todas = (llamar: Llamar, id = a.id, cuerpo: { llegadaId: string } = inventada()) =>
  Promise.all([
    hoja(llamar, id),
    firmar(llamar, id, cuerpo),
    verFirma(llamar, id, cuerpo.llegadaId),
  ]);

describe('quién puede', () => {
  it('sin sesión o con un token torcido: 401; los roles que no reciben huéspedes: 403', () =>
    sinFirmar(async () => {
      const [cabeza, , firma] = rosa!.token.split('.');
      const otro = Buffer.from(JSON.stringify({ sub: randomUUID(), exp: 9e9 })).toString(
        'base64url',
      );
      for (const Authorization of ['', 'Bearer x', `Bearer ${cabeza}.${otro}.${firma}`]) {
        const llamar: Llamar = (metodo, ruta, cuerpo) =>
          pedir(metodo, ruta, {
            ...{ cuerpo, desde: ipNueva() },
            cabeceras: { Authorization, 'X-Gesthor-Sede': hotelA.sedeId },
          });
        for (const r of await todas(llamar)) sinFuga(r, 401, Authorization.slice(0, 12));
      }
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await personalCon(rol);
        for (const id of [a.id, randomUUID()])
          for (const r of await todas(llamar, id)) sinFuga(r, 403, rol);
      }
    }));

  it('otra sede u otro hotel: igual que una inventada, antes y después de firmarla', async () => {
    const { cuerpo } = await pedidoDe(rosa!.llamar, a);
    const ajenas = () =>
      sinFirmar(async () => {
        for (const { llamar } of [enPlaya!, enB!])
          for (const id of [a.id, randomUUID()]) {
            const [h, f, v] = await todas(llamar, id, cuerpo);
            for (const r of [h, f]) noHay(r, 'ajena', 'reserva.no_encontrada');
            noHay(v, 'ajena');
          }
        for (const [quien, sede] of [
          [enB!, hotelA.sedeId],
          [enPlaya!, hotelA.sedeId],
          [rosa!, hotelA.sedeSinRol],
          [rosa!, hotelB.sedeId],
        ] as const)
          for (const r of await todas(enSede(quien.token, sede), a.id, cuerpo))
            sinFuga(r, 403, 'sede ajena');
      });
    await ajenas();
    sinFuga(await firmar(rosa!.llamar, a.id, cuerpo), 200, 'firmar');
    await ajenas();
  });
});

describe('con rol en varias sedes', () => {
  it('quien trabaja en las dos sedes, o el dueño, tampoco la abre desde la otra', async () => {
    const [ambas] = await recepcionistas(1);
    await conRolEn(ambas!.miembroId, hotelA.sedeSinRol);
    await sinFirmar(async () => {
      for (const llamar of [
        enSede(ambas!.token, hotelA.sedeSinRol),
        await como('dueno', 'hotelA', hotelA.sedeSinRol),
      ]) {
        noHay(await verFirma(llamar, a.id, a.llegadaId), 'desde la otra sede');
        noHay(await hoja(llamar, a.id), 'hoja', 'reserva.no_encontrada');
      }
    });
    sinFuga(await verFirma(enSede(ambas!.token), a.id, a.llegadaId), 200, 'desde la suya');
  });
});

describe('de cuál llegada', () => {
  it('la de otra reserva ni se firma ni se ve, aunque las dos sean de la sede', async () => {
    const otra = await nuevo();
    const { cuerpo } = await pedidoDe(rosa!.llamar, otra);
    await sinFirmar(async () => {
      for (const llamar of [rosa!.llamar, await como('dueno')]) {
        noHay(await verFirma(llamar, otra.id, a.llegadaId), 'la de otra reserva');
        noHay(await verFirma(llamar, a.id, otra.llegadaId), 'al revés');
        noHay(await verFirma(llamar, otra.id, otra.llegadaId), 'sin firmar');
      }
      for (const [id, p] of [
        [otra.id, { ...cuerpo, llegadaId: a.llegadaId }],
        [a.id, cuerpo],
        [otra.id, { ...cuerpo, llegadaId: randomUUID() }],
      ] as const)
        niega(await firmar(rosa!.llamar, id, p), 'llegada.no_registrada');
    });
  });

  it('en mayúsculas es la misma, y no hace otra', async () => {
    const una = await nuevo();
    const { cuerpo } = await firmada(rosa!.llamar, una);
    const alto = { ...cuerpo, llegadaId: una.llegadaId.toUpperCase() };
    sinFuga(await firmar(rosa!.llamar, una.id.toUpperCase(), alto), 200, 'repetir');
    sinFuga(await verFirma(rosa!.llamar, una.id.toUpperCase(), alto.llegadaId), 200, 'ver');
    expect(await eventosDeFirma(una.id)).toHaveLength(2);
  });

  it('la de una llegada deshecha: el dueño y el administrador sí, recepción no; y no se le firma', async () => {
    const una = await nuevo();
    const { cuerpo } = await firmada(rosa!.llamar, una);
    sinFuga(await deshacer(rosa!.llamar, una.id, una.llegadaId), 200, 'deshacer');
    await sinFirmar(async () => {
      noHay(await verFirma(rosa!.llamar, una.id, una.llegadaId), 'recepción');
      niega(await hoja(rosa!.llamar, una.id), 'llegada.no_registrada');
      for (const firma of [cuerpo.firma, trazo(1)])
        niega(await firmar(rosa!.llamar, una.id, { ...cuerpo, firma }), 'llegada.no_registrada');
    });
    for (const quien of ['dueno', 'administrador'] as const) {
      const r = await verFirma(await como(quien), una.id, una.llegadaId);
      sinFuga(r, 200, quien);
      expect(r.json?.firma).toEqual(cuerpo.firma);
    }
    // Con una llegada nueva se firma aparte, y la vieja sigue sin verla recepción.
    const nueva = pedido({ versionVista: 3, huespedId: await quienFirma(leido, 'Betoqx') });
    sinFuga(await llegar(rosa!.llamar, una.id, nueva), 200, 'otra vez');
    const otra = { ...una, llegadaId: nueva.llegadaId };
    const de = await firmada(rosa!.llamar, otra, trazo(2));
    expect(de.hoja.huesped).toContain('Betoqx');
    noHay(await verFirma(rosa!.llamar, una.id, una.llegadaId), 'la vieja');
    const vista = await verFirma(rosa!.llamar, una.id, otra.llegadaId);
    expect(vista.json?.firma).toEqual(trazo(2));
  });
});

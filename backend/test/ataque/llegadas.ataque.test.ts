import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cancelar, correr } from './apoyo-cambios';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { personalCon } from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  alojada,
  anotado,
  deshacer,
  enSede,
  entraHoy,
  limpiarLlegadas,
  limpias,
  limpiasEnVenta,
  llegar,
  niega,
  noExiste,
  pedido,
  sinFuga,
  sinLlegar,
  ver,
} from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** El check-in (#98): quién puede, de qué sede, con qué ids y a qué habitación. */
const { hotelA, hotelB } = inject('entorno');
let [rosa, enPlaya, enB]: Empleado[] = [];
let t: TipoSembrado;
let id: string;

usarIpsDesde(29184);
beforeAll(async () => {
  await limpiarLlegadas();
  t = await limpiasEnVenta(await como('dueno'), 12);
  [rosa] = await recepcionistas(1);
  [enPlaya] = await recepcionistas(1, 'hotelA', hotelA.sedeSinRol);
  [enB] = await recepcionistas(1, 'hotelB');
  id = await entraHoy(rosa!.llamar, t.tipoId, t.ids[0]!);
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
});
const todas = (llamar: Llamar, reservaId = id, llegadaId: string = randomUUID()) =>
  Promise.all([
    ver(llamar, reservaId),
    llegar(llamar, reservaId, pedido({ llegadaId })),
    deshacer(llamar, reservaId, llegadaId),
  ]);

describe('quién puede', () => {
  it('sin sesión, con un token inventado o torcido: 401', () =>
    sinLlegar(async () => {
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
    }));

  it('los roles que no reciben huéspedes: 403 en las tres rutas, exista o no la reserva', () =>
    sinLlegar(async () => {
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await personalCon(rol);
        for (const reservaId of [id, randomUUID()])
          for (const r of await todas(llamar, reservaId)) sinFuga(r, 403, rol);
      }
    }));

  it('otra sede u otro hotel: igual que una inventada, con la sede propia o la ajena', async () => {
    const llegadaId = await alojada(rosa!.llamar, id);
    await sinLlegar(async () => {
      for (const { llamar } of [enPlaya!, enB!])
        for (const reservaId of [id, randomUUID()])
          for (const r of await todas(llamar, reservaId, llegadaId)) noExiste(r, reservaId);
      for (const [quien, sede] of [
        [enB!, hotelA.sedeId],
        [enPlaya!, hotelA.sedeId],
        [rosa!, hotelA.sedeSinRol],
        [rosa!, hotelB.sedeId],
      ] as const)
        for (const r of await todas(enSede(quien.token, sede), id, llegadaId))
          sinFuga(r, 403, 'sede ajena');
    });
  });
});

describe('ids', () => {
  it('una llegada usada en otra reserva, en otra sede o ya deshecha no sirve; en otro hotel no estorba', async () => {
    const otra = await entraHoy(rosa!.llamar, t.tipoId, t.ids[1]!);
    const { vigente } = await anotado(id);
    const enOtraSede = await limpiasEnVenta(await como('dueno', 'hotelA', hotelA.sedeSinRol), 1);
    const alla = await entraHoy(enPlaya!.llamar, enOtraSede.tipoId, enOtraSede.ids[0]!);
    const deAlla = await alojada(enPlaya!.llamar, alla);
    await sinLlegar(async () => {
      for (const llegadaId of [vigente, deAlla, vigente!.toUpperCase()])
        niega(await llegar(rosa!.llamar, otra, pedido({ llegadaId })), 'llegada.id_en_uso');
      // Deshacer nombrando la de otra reserva.
      for (const llegadaId of [vigente, deAlla, randomUUID()])
        niega(await deshacer(rosa!.llamar, otra, llegadaId), 'llegada.no_registrada');
      for (const llegadaId of [deAlla, randomUUID()])
        niega(await deshacer(rosa!.llamar, id, llegadaId), 'llegada.no_registrada');
    });
    const enOtroHotel = await limpiasEnVenta(await como('dueno', 'hotelB'), 1);
    const deB = await entraHoy(enB!.llamar, enOtroHotel.tipoId, enOtroHotel.ids[0]!);
    await alojada(enB!.llamar, deB, { llegadaId: vigente });
    sinFuga(await deshacer(enB!.llamar, deB, vigente), 200, 'la de B');
    expect((await anotado(id)).vigente).toBe(vigente);
    niega(
      await llegar(enB!.llamar, deB, pedido({ llegadaId: vigente, versionVista: 3 })),
      'llegada.deshecha',
    );
  });

  it('repetirla no registra dos; con otro id, ya está', async () => {
    const una = await entraHoy(rosa!.llamar, t.tipoId, t.ids[2]!);
    const p = pedido();
    const primera = await llegar(rosa!.llamar, una, p);
    sinFuga(primera, 200, 'primera');
    // Aunque el reintento traiga otra versión u otro «ya estaba».
    for (const cambios of [{}, { versionVista: 99 }, { yaEstaba: true }])
      expect((await llegar(rosa!.llamar, una, { ...p, ...cambios })).json).toEqual(primera.json);
    niega(await llegar(rosa!.llamar, una, pedido()), 'llegada.ya_registrada');
    expect(await anotado(una)).toMatchObject({ llegadas: 1, version: 2, vigente: p.llegadaId });
  });
});

describe('la habitación', () => {
  it('sucia, fuera de servicio o sin marcar: no, y decir que ya estaba el día de entrada no la salta', async () => {
    const una = await entraHoy(rosa!.llamar, t.tipoId, t.ids[3]!);
    const intentos = () =>
      sinLlegar(async () => {
        for (const yaEstaba of [false, true])
          niega(
            await llegar(rosa!.llamar, una, pedido({ yaEstaba })),
            'llegada.habitacion_no_lista',
          );
        expect((await ver(rosa!.llamar, una)).json?.habitacion).toMatchObject({ lista: false });
      });
    for (const estado of ['sucia', 'fuera-de-servicio']) {
      await limpias([t.ids[3]!], estado);
      await intentos();
    }
    await consultar('DELETE FROM estados_habitacion WHERE habitacion_id = $1', [t.ids[3]]);
    await intentos();
    await limpias([t.ids[3]!], 'inspeccionada');
    await alojada(rosa!.llamar, una);
  });

  it('desde el día siguiente «ya estaba» no mira la limpieza y queda dicho; sin decirlo, sí la mira', async () => {
    const una = await entraHoy(rosa!.llamar, t.tipoId, t.ids[4]!);
    // Dos días: antes de las cinco, la noche en curso todavía es la de ayer.
    await correr(una, -2, 1);
    await limpias([t.ids[4]!], 'sucia');
    niega(await llegar(rosa!.llamar, una), 'llegada.habitacion_no_lista');
    await alojada(rosa!.llamar, una, { yaEstaba: true });
    const [e] = await consultar<{ dicho: string }>(
      `SELECT carga->>'yaEstaba' AS dicho FROM plataforma.outbox
        WHERE tipo = 'reservas.llegada-registrada' AND carga->>'reservaId' = $1`,
      [una],
    );
    expect(e?.dicho).toBe('true');
  });

  it('ni antes de su día, ni terminada, ni cancelada, ni con otra versión, aunque «ya estaba»', async () => {
    const una = await entraHoy(rosa!.llamar, t.tipoId, t.ids[5]!);
    niega(
      await llegar(rosa!.llamar, una, pedido({ versionVista: 2 })),
      'reserva.cambio_entretanto',
    );
    const siempre = [false, true];
    for (const [desde, hasta, codigo, casos] of [
      [1, 3, 'llegada.aun_no_es_el_dia', siempre],
      // El olvido se anota hasta siete días después (ADR-0035).
      [-3, -1, 'llegada.fuera_de_fechas', [false]],
      [-10, -8, 'llegada.fuera_de_fechas', siempre],
    ] as const) {
      await correr(una, desde, hasta);
      for (const yaEstaba of casos)
        niega(await llegar(rosa!.llamar, una, pedido({ yaEstaba })), codigo);
    }
    await correr(una, 0, 2);
    sinFuga(await cancelar(rosa!.llamar, una), 200, 'cancelar');
    await sinLlegar(async () => niega(await llegar(rosa!.llamar, una), 'reserva.ya_cancelada'));
  });
});

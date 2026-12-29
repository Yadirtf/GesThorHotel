import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  FUGA_CAMBIO,
  intacto,
  limpiasDe,
  type Limpias,
  estancia,
  niega,
  pasar,
  paso,
  pedido,
  primero,
  rutaHabitacion,
  sinFuga,
  ver,
} from './apoyo-cambio-habitacion';
import { cancelar, correr } from './apoyo-cambios';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { personalCon } from './apoyo-estados';
import { consultar, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { enSede } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cambiar de habitación con el huésped adentro (#103): quién puede, de qué sede y con qué ids. */
const { hotelA, hotelB } = inject('entorno');
const NO_ESTA = 'reserva.no_encontrada';
const marca = registroDesde().length;
let [rosa, enPlaya, enB]: Empleado[] = [];
let [h, playa, b]: Limpias[] = [];
const quien = (e: Empleado | undefined) => primero(e ? [e] : []);
const en = (l: Limpias | undefined) => primero(l ? [l] : []);

usarIpsDesde(48128);
beforeAll(async () => {
  await limpiarPines();
  await limpiarTraslados();
  h = await limpiasDe(await como('dueno'), 16);
  playa = await limpiasDe(await como('dueno', 'hotelA', hotelA.sedeSinRol), 3);
  b = await limpiasDe(await como('dueno', 'hotelB'), 3);
  [rosa] = await recepcionistas(1);
  [enPlaya] = await recepcionistas(1, 'hotelA', hotelA.sedeSinRol);
  [enB] = await recepcionistas(1, 'hotelB');
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarTraslados();
});

describe('quién puede', () => {
  it('sin sesión o con un token torcido, 401; quien no gestiona reservas, 403 exista o no', async () => {
    const { id } = await en(h).adentro(quien(rosa).llamar);
    const c = en(h).libre();
    await intacto(async () => {
      const [cabeza, , firma] = quien(rosa).token.split('.');
      const otro = Buffer.from(JSON.stringify({ sub: quien(rosa).cuentaId, exp: 9e9 }));
      const torcido = `Bearer ${cabeza}.${otro.toString('base64url')}.${firma}`;
      const sinFirma = `Bearer ${Buffer.from('{"alg":"none"}').toString('base64url')}.${otro.toString('base64url')}.`;
      for (const Authorization of ['', 'Bearer x', torcido, sinFirma])
        for (const metodo of ['GET', 'PUT']) {
          const cabeceras = { Authorization, 'X-Gesthor-Sede': hotelA.sedeId };
          const cuerpo = metodo === 'PUT' ? pedido(c) : undefined;
          const r = await pedir(metodo, rutaHabitacion(id), {
            cuerpo,
            cabeceras,
            desde: ipNueva(),
          });
          sinFuga(r, 401, `${metodo} ${Authorization.slice(0, 12)}`);
        }
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await personalCon(rol);
        for (const r of [id, randomUUID(), 'x']) {
          sinFuga(await pasar(llamar, r, c), 403, rol);
          sinFuga(await ver(llamar, r), 403, rol);
        }
      }
    });
  });

  it('otra sede u otro hotel: igual que una inventada, y la sede ajena 403', async () => {
    const { id } = await en(h).adentro(quien(rosa).llamar);
    const c = en(h).libre();
    await intacto(async () => {
      for (const { llamar } of [quien(enPlaya), quien(enB)]) {
        for (const de of [pasar(llamar, id, c), ver(llamar, id)]) niega(await de, 404, NO_ESTA);
        expect((await pasar(llamar, id, c)).texto).toBe(
          (await pasar(llamar, randomUUID(), c)).texto,
        );
      }
      for (const [e, sede] of [
        [quien(enB), hotelA.sedeId],
        [quien(enPlaya), hotelA.sedeId],
        [quien(rosa), hotelA.sedeSinRol],
        [quien(rosa), hotelB.sedeId],
      ] as const) {
        sinFuga(await pasar(enSede(e.token, sede), id, c), 403, 'sede');
        sinFuga(await ver(enSede(e.token, sede), id), 403, 'sede');
      }
    });
  });

  it('a una habitación de otra sede u otro hotel: como una inventada, y verla solo ofrece las suyas', async () => {
    const { id, a } = await en(h).adentro(quien(rosa).llamar);
    await intacto(async () => {
      const nada = await pasar(quien(rosa).llamar, id, randomUUID());
      niega(nada, 409, 'reserva.habitacion_no_disponible');
      for (const ajena of [en(playa).libre(), en(b).libre()])
        expect((await pasar(quien(rosa).llamar, id, ajena)).texto).toBe(nada.texto);
      const r = await ver(quien(rosa).llamar, id);
      sinFuga(r, 200, 'ver');
      expect(r.cabeceras['cache-control']).toBe('no-store');
      const libres = r.json?.libres as { habitacionId: string }[];
      expect(libres.length).toBeGreaterThan(0);
      const suyas: readonly string[] = en(h).ids;
      expect(libres.filter((l) => !suyas.includes(l.habitacionId) || l.habitacionId === a)).toEqual(
        [],
      );
    });
  });
});

describe('con PIN', () => {
  let conPin: Llamar;
  let cuentaId: string;
  beforeAll(async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const p = await personaConPin();
    ({ cuentaId } = p);
    conPin = enSede((await abrirConPin(caja.cookie, p)).token);
  });

  it('lo hace, a su nombre', async () => {
    const { id } = await en(h).adentro(quien(rosa).llamar);
    const c = en(h).libre();
    sinFuga(await ver(conPin, id), 200, 'ver');
    await paso(conPin, id, c);
    expect((await estancia(id)).habitacion).toBe(c);
    expect(
      await consultar(
        `SELECT usuario_id AS usuario FROM plataforma.outbox
          WHERE tipo = 'reservas.habitacion-cambiada' AND carga->>'reservaId' = $1`,
        [id],
      ),
    ).toEqual([{ usuario: cuentaId }]);
  });

  it('una cancelada o que ya terminó responde como inventada', async () => {
    const rosita = quien(rosa).llamar;
    const [cancelada, terminada] = [
      await en(h).reservada(rosita, 1, 2),
      await en(h).adentro(rosita),
    ];
    sinFuga(await cancelar(rosita, cancelada.id), 200, 'cancelar');
    await correr(terminada.id, -3, -1);
    const c = en(h).libre();
    await intacto(async () => {
      const [nada, nadaVista] = [
        await pasar(conPin, randomUUID(), c),
        await ver(conPin, randomUUID()),
      ];
      for (const { id } of [cancelada, terminada]) {
        const [r, v] = [await pasar(conPin, id, c), await ver(conPin, id)];
        niega(r, 404, NO_ESTA);
        expect([r.texto, v.texto]).toEqual([nada.texto, nadaVista.texto]);
      }
      niega(await pasar(rosita, cancelada.id, c), 409, 'reserva.ya_cancelada');
      niega(await pasar(rosita, terminada.id, c), 409, 'reserva.ya_termino');
    });
  });
});

it('ni un 500 ni nombres de la base en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  expect(registroDesde(marca)).not.toMatch(FUGA_CAMBIO);
});

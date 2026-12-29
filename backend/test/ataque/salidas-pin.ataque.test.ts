import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cancelar, correr } from './apoyo-cambios';
import { entrarCon, marcado, type Marcado } from './apoyo-dispositivos';
import { consultar, estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { enSede, llegar, pedido } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { despedir, recepcionistas } from './apoyo-reservas';
import {
  anotado,
  niega,
  quienesSalen,
  type QuienesSalen,
  rutaSalida,
  salio,
  salir,
  sinFuga,
  sinSalir,
  volver,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** El check-out con PIN (#102): hacerlo sí y solo el día de salida, deshacerlo no; y los topes por cuenta. */
const { hotelA } = inject('entorno');
const NO_ESTA = 'folio.reserva_no_encontrada';
let caja: Marcado;
let rosa: Llamar;
let h: QuienesSalen;

usarIpsDesde(43776);
beforeAll(async () => {
  await limpiarPines();
  await limpiarTraslados();
  h = await quienesSalen(await como('dueno'), 8);
  caja = await marcado((await entrarCon(hotelA)).token);
  rosa = (await recepcionistas(1))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarTraslados();
});
async function persona() {
  const p = await personaConPin();
  const { token: tokenPin } = await abrirConPin(caja.cookie, p);
  return { tokenPin, token: p.sesion.token, cuentaId: p.cuentaId, conPin: enSede(tokenPin) };
}

describe('con PIN', () => {
  it('lo hace a su nombre; deshacerlo pide la contraseña, exista o no y con trucos de ruta', async () => {
    const { conPin, tokenPin, cuentaId } = await persona();
    const { id } = await h.pagada(rosa);
    const salidaId = await salio(conPin, id);
    const eventos = await consultar<{ usuario: string }>(
      `SELECT usuario_id AS usuario FROM plataforma.outbox
        WHERE tipo = 'folios.estadia-cerrada' AND carga->>'reservaId' = $1`,
      [id],
    );
    expect(eventos).toEqual([{ usuario: cuentaId }]);
    await sinSalir(async () => {
      for (const reservaId of [id, randomUUID(), 'x'])
        niega(await volver(conPin, reservaId, salidaId), 403, 'cuenta.requiere_contrasena');
      for (const [metodo, ruta] of [
        ['PUT', `${rutaSalida(id)}/deshacer`],
        ['POST', `${rutaSalida(id)}/DESHACER`],
        ['POST', `${rutaSalida(id)}//deshacer`],
        ['POST', `${rutaSalida(id)}/deshacer/`],
        ['DELETE', rutaSalida(id)],
        ['POST', rutaSalida(id)],
      ] as const) {
        const r = await pedir(metodo, ruta, {
          cuerpo: { salidaId, motivo: 'sigue-alojado' },
          cabeceras: {
            ...{ Authorization: `Bearer ${tokenPin}`, 'X-Gesthor-Sede': hotelA.sedeId },
            'X-HTTP-Method-Override': 'POST',
          },
          desde: ipNueva(),
        });
        expect([403, 404], `${metodo} ${ruta}: ${r.texto}`).toContain(r.estado);
      }
      const playa = enSede(tokenPin, hotelA.sedeSinRol);
      sinFuga(await salir(playa, id), 403, 'otra sede');
    });
  });

  it('una terminada o cancelada responde como inventada, también al anotar la llegada olvidada', async () => {
    const { conPin } = await persona();
    const [terminada, olvidada, cancelada] = [
      await h.pagada(rosa),
      await h.sinLlegada(rosa),
      await h.sinLlegada(rosa),
    ];
    await correr(terminada.id, -2, -1);
    await correr(olvidada.id, -3, -1);
    await correr(cancelada.id, 1, 2);
    const motivo = await cancelar(rosa, cancelada.id);
    sinFuga(motivo, 200, 'cancelar');
    const nada = await salir(conPin, randomUUID());
    await sinSalir(async () => {
      for (const { id } of [terminada, olvidada, cancelada]) {
        const r = await salir(conPin, id);
        niega(r, 404, NO_ESTA);
        expect(r.texto).toBe(nada.texto);
        sinFuga(await llegar(conPin, id, pedido({ yaEstaba: true })), 404, 'llegada con PIN');
      }
      niega(await salir(rosa, cancelada.id), 409, 'salida.sin_llegada');
      niega(await salir(rosa, olvidada.id), 409, 'salida.sin_llegada');
    });
    // Con contraseña sí: se fue ayer y nadie lo anotó. La habitación se limpió después: sigue lista.
    await salio(rosa, terminada.id);
    expect((await anotado(terminada.id)).estado).toBe('limpia');
  });
});

it('30 check-out y 10 deshacer por minuto y cuenta, sumando PIN, contraseña y redes', async () => {
  const p = await persona();
  const { id } = await h.pagada(rosa);
  const rafaga = (n: number, soloClave: boolean, una: (l: Llamar) => Promise<Respuesta>) => {
    const redes = Array.from({ length: Math.ceil(n / 5) }, (_, i) =>
      enSede(i % 2 && !soloClave ? p.tokenPin : p.token),
    );
    return Promise.all(Array.from({ length: n }, (_, i) => una(redes[Math.floor(i / 5)]!)));
  };
  const salidas = await rafaga(40, false, (l) => salir(l, id, 'x'));
  expect(estados(salidas)).toEqual({ 400: 30, 429: 10 });
  const vueltas = await rafaga(15, true, (l) => volver(l, id, 'x'));
  expect(estados(vueltas)).toEqual({ 400: 10, 429: 5 });
  for (const r of [...salidas, ...vueltas].filter((x) => x.estado === 429))
    niega(r, 429, 'solicitud.limite_cuenta');
  // El tope es de cada cuenta: a otra no le estorba.
  await salio(rosa, id);
});

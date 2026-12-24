import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { correr } from './apoyo-cambios';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado, type Marcado } from './apoyo-dispositivos';
import { consultar, estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  alojada,
  anotado,
  deshacer,
  enSede,
  entraHoy,
  limpiarLlegadas,
  limpiasEnVenta,
  llegar,
  niega,
  noExiste,
  pedido,
  sinFuga,
  sinLlegar,
  ver,
} from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** El check-in con PIN en un equipo compartido (#98): hacerlo sí, deshacerlo no; y los topes por cuenta. */
const { hotelA } = inject('entorno');
let caja: Marcado;
let rosa: Llamar;
let t: TipoSembrado;

usarIpsDesde(30208);
beforeAll(async () => {
  await limpiarPines();
  await limpiarLlegadas();
  t = await limpiasEnVenta(await como('dueno'), 6);
  caja = await marcado((await entrarCon(hotelA)).token);
  rosa = (await recepcionistas(1))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarLlegadas();
});
async function persona() {
  const p = await personaConPin();
  const { token: tokenPin } = await abrirConPin(caja.cookie, p);
  return { tokenPin, token: p.sesion.token, cuentaId: p.cuentaId, conPin: enSede(tokenPin) };
}

describe('con PIN', () => {
  it('se prepara y se registra a su nombre; deshacer pide la contraseña, exista o no', async () => {
    const { conPin, tokenPin, cuentaId } = await persona();
    const id = await entraHoy(rosa, t.tipoId, t.ids[0]!);
    sinFuga(await ver(conPin, id), 200, 'ver');
    const llegadaId = await alojada(conPin, id);
    const [e] = await consultar<{ usuario: string }>(
      `SELECT usuario_id AS usuario FROM plataforma.outbox
        WHERE tipo = 'reservas.llegada-registrada' AND carga->>'reservaId' = $1`,
      [id],
    );
    expect(e?.usuario).toBe(cuentaId);
    await sinLlegar(async () => {
      for (const reservaId of [id, llegadaId, 'x']) {
        const r = await deshacer(conPin, reservaId, llegadaId);
        sinFuga(r, 403, 'deshacer');
        expect(r.json?.codigo).toBe('cuenta.requiere_contrasena');
      }
      for (const r of [
        await ver(enSede(tokenPin, hotelA.sedeSinRol), id),
        await llegar(enSede(tokenPin, hotelA.sedeSinRol), id),
      ])
        sinFuga(r, 403, 'otra sede');
    });
    expect((await anotado(id)).vigente).toBe(llegadaId);
  });

  it('una terminada o cancelada responde como inventada; con contraseña dice por qué', async () => {
    const { conPin } = await persona();
    const [terminada, cancelada] = [
      await entraHoy(rosa, t.tipoId, t.ids[1]!),
      await entraHoy(rosa, t.tipoId, t.ids[2]!),
    ];
    const llegadaId = await alojada(rosa, terminada);
    await correr(terminada, -3, -1);
    const motivo = { motivo: 'hotel', penalidadVista: '0.00' };
    const r = await rosa('POST', `/api/v1/reservas/${cancelada}/cancelacion`, motivo);
    sinFuga(r, 200, 'cancelar');
    await sinLlegar(async () => {
      for (const id of [terminada, cancelada, llegadaId]) {
        noExiste(await ver(conPin, id), 'ver');
        noExiste(await llegar(conPin, id, pedido({ llegadaId })), 'llegar');
      }
      niega(await llegar(rosa, cancelada), 'reserva.ya_cancelada');
    });
  });
});

describe('topes por cuenta', () => {
  type Una = (l: Llamar) => Promise<Respuesta>;
  /** Desde varias redes, y alternando PIN y contraseña si se puede. */
  const rafaga = (p: { token: string; tokenPin?: string }, n: number, una: Una) => {
    const redes = Array.from({ length: Math.ceil(n / 5) }, (_, i) =>
      enSede(i % 2 && p.tokenPin ? p.tokenPin : p.token),
    );
    return Promise.all(Array.from({ length: n }, (_, i) => una(redes[Math.floor(i / 5)]!)));
  };
  it('60 consultas, 30 check-in y 10 deshacer por minuto, sumando PIN, contraseña y redes', async () => {
    const p = await persona();
    const id = await entraHoy(rosa, t.tipoId, t.ids[3]!);
    const vistas = await rafaga(p, 70, (l) => ver(l, id));
    expect(estados(vistas)).toEqual({ 200: 60, 429: 10 });
    const llegadas = await rafaga(p, 40, (l) => llegar(l, id, {}));
    expect(estados(llegadas)).toEqual({ 400: 30, 429: 10 });
    const deshechas = await rafaga({ token: p.token }, 15, (l) => deshacer(l, id, 'x'));
    expect(estados(deshechas)).toEqual({ 400: 10, 429: 5 });
    for (const r of [...vistas, ...llegadas, ...deshechas].filter((x) => x.estado === 429)) {
      sinFuga(r, 429, 'tope');
      expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
    }
    await alojada(rosa, id);
  });
});

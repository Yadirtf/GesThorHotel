import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  AYER,
  cerrados,
  cerradoHasta,
  cerrar,
  conAviso,
  contradichas,
  correr,
  eventosDeCierre,
  INTACTA,
  limpiarCierres,
  llegadasDe,
  marca,
  marcada,
  niega,
  noche,
  pedido,
  quedo,
  reservada,
  sinCerrar,
  sinCierres,
  sinFuga,
  ver,
} from './apoyo-cierre';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, limpiasEnVenta } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** A quién se puede marcar al cerrar y cuánto se le cobra (#109): lo que mande la app no lo decide. */
const { hotelA } = inject('entorno');
let personal: Empleado[];
let ids: string[];
let [turno, usadas] = [0, 0];

usarIpsDesde(53760);
beforeAll(async () => {
  await limpiarCierres();
  personal = await recepcionistas(10);
  const dueno = await como('dueno');
  ids = [];
  for (const n of [50, 50, 15]) ids.push(...(await limpiasEnVenta(dueno, n)).ids);
});
afterAll(async () => {
  await despedir();
  await limpiarCierres();
});
beforeEach(async () => {
  await sinCierres();
  // Las que dejó la prueba anterior ya no están pendientes.
  await consultar('DELETE FROM estadias WHERE sede_id = $1', [hotelA.sedeId]);
  usadas = 0;
});
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
const una = (desde = -1, hasta = 1) =>
  reservada(hotelA.empresaId, ids[(usadas += 1) - 1]!, desde, hasta);
/** Rechaza sin decir cuál ni por qué, y no cambia nada. */
const noCierra = (marcas: readonly unknown[], cambios = {}, muestra?: string) =>
  sinCerrar(async () =>
    niega(await cerrar(alguien(), pedido(marcas, cambios)), 'cierre.cambio', muestra),
  );

describe('a quién', () => {
  it('ni a quien ya llegó, ni a quien entra después del último día que se cierra', async () => {
    const [llego, deHoy, vieja, manana] = [
      await una(-1, 2),
      await una(0, 2),
      await una(-3, 1),
      await una(1, 3),
    ];
    await alojada(alguien(), llego, { yaEstaba: true });
    for (const id of [llego, deHoy, manana]) await noCierra([marca(id)]);
    await cerradoHasta(hotelA, noche(-5));
    // Entró dentro del plazo, pero después de `hasta`.
    await noCierra([marca(vieja)], { desde: noche(-4), hasta: noche(-4) }, 'después de hasta');
    const r = await cerrar(
      alguien(),
      pedido([marca(vieja)], { desde: noche(-4), hasta: noche(-3) }),
    );
    sinFuga(r, 200, 'hasta su entrada');
    expect(await quedo(vieja)).toEqual(marcada());
    expect(await quedo(llego)).toEqual({ ...INTACTA, llego: true });
  });

  it('el plazo es de siete días: la de ocho se muestra y no se marca, aunque ese día siga sin cerrar', async () => {
    const [ocho, siete] = [await una(-8, 1), await una(-7, 1)];
    await cerradoHasta(hotelA, noche(-20));
    const llegadas = llegadasDe(await ver(alguien()));
    const vistas = llegadas.filter((l) => l.noLlego).map((l) => l.reservaId);
    // Quizá sí llegó y nadie lo anotó: eso todavía se arregla.
    expect(llegadas.find((l) => l.reservaId === ocho)).toMatchObject({ noLlego: null });
    // De madrugada el calendario va un día adelante de la noche.
    if (vistas.length > 0) expect(vistas).toEqual([siete]);
    const cambios = { desde: noche(-19) };
    await noCierra([marca(ocho)], cambios);
    if (vistas.length === 0) return;
    sinFuga(await cerrar(alguien(), pedido([marca(siete)], cambios)), 200, 'siete');
  });

  it('la cancelada por el huésped no se convierte en «no llegó»; tampoco la que ya terminó con salida', async () => {
    const [cancelada, salio] = [await una(5, 7), await una(-3, 1)];
    const motivo = { motivo: 'huesped', penalidadVista: '0.00' };
    sinFuga(
      await alguien()('POST', `${RESERVAS}/${cancelada}/cancelacion`, motivo),
      ...([200, 'cancelar'] as const),
    );
    await correr(cancelada, -1, 1);
    await alojada(alguien(), salio, { yaEstaba: true });
    for (const id of [cancelada, salio]) await noCierra([marca(id)]);
    expect((await quedo(cancelada)).cancelada).toBe('huesped 0.00');
  });

  it('marcada antes una por una: el cierre pasa, no cobra dos veces ni deja otro evento', async () => {
    const id = await una();
    const motivo = { motivo: 'no-show', penalidadVista: '0.00' };
    sinFuga(
      await alguien()('POST', `${RESERVAS}/${id}/cancelacion`, motivo),
      ...([200, 'marcar'] as const),
    );
    // El cobro que se veía ya no importa: quedó el de la primera vez.
    sinFuga(await cerrar(alguien(), pedido([marca(id, '99.00')])), 200, 'cerrar');
    expect(await quedo(id)).toEqual(marcada());
    const [hecho] = (await eventosDeCierre(hotelA.sedeId)).slice(-1);
    expect(hecho?.carga).toMatchObject({ desde: AYER, hasta: AYER });
  });
});

describe('cuánto', () => {
  it('ni gratis, ni de más, ni un centavo distinto; el evento lleva a quien puso su contraseña', async () => {
    const id = await una();
    await conAviso(hotelA.sedeId, 1);
    expect(llegadasDe(await ver(alguien()))[0]).toMatchObject({
      noLlego: { penalidad: '40000.00' },
    });
    for (const cobro of ['0.00', '39999.99', '40000.01', '200000.00', '040000.00'])
      await noCierra([marca(id, cobro)], {}, cobro);
    const quien = personal[0]!;
    sinFuga(await cerrar(quien.llamar, pedido([marca(id, '40000.00')])), 200, 'el debido');
    expect(await quedo(id)).toEqual(marcada('40000.00'));
    expect((await eventosDeCierre(hotelA.sedeId)).at(-1)?.usuario).toBe(quien.cuentaId);
    // Ya cerrado, no hay cómo volverlo gratis.
    await sinCerrar(async () => {
      sinFuga(await cerrar(alguien(), pedido([marca(id, '0.00')])), 200, 'repetido');
    });
    await conAviso(hotelA.sedeId, null);
  });
});

describe('todo o nada', () => {
  it('99 buenas y una mala, en cualquier lugar de la lista: ninguna; 100 buenas: todas', async () => {
    const buenas: string[] = [];
    for (let i = 0; i < 100; i += 1) buenas.push(await una());
    const deHoy = await una(0, 2);
    for (const lugar of [0, 50, 99]) {
      const lista = buenas.map((id) => marca(id));
      lista[lugar] = marca(deHoy);
      await noCierra(lista, {}, `mala en ${lugar}`);
      lista[lugar] = marca(buenas[lugar]!, '0.01');
      await noCierra(lista, {}, `cobro malo en ${lugar}`);
    }
    expect(await cerrados(hotelA.sedeId)).toEqual([]);
    const r = await cerrar(alguien(), pedido(buenas.map((id) => marca(id))));
    sinFuga(r, 200, '100 buenas');
    expect(r.json).toMatchObject({ ultimoCerrado: AYER, porCerrar: null, llegadas: [] });
    const [sueltas] = await consultar<{ n: number }>(
      "SELECT count(*)::int AS n FROM cancelaciones WHERE reserva_id = ANY($1) AND motivo = 'no-show'",
      [buenas],
    );
    expect([sueltas?.n, await contradichas()]).toEqual([100, 0]);
  });

  it('con más de cien pendientes lo dice, y lo que sobra sigue pendiente después de cerrar', async () => {
    for (let i = 0; i < 103; i += 1) await una();
    const r = await ver(alguien());
    expect([llegadasDe(r).length, r.json?.hayMasLlegadas]).toEqual([100, true]);
    const lista = llegadasDe(r).map((l) => marca(l.reservaId));
    const despues = await cerrar(alguien(), pedido(lista));
    sinFuga(despues, 200, 'las cien');
    expect([llegadasDe(despues).length, despues.json?.hayMasLlegadas]).toEqual([3, false]);
  });
});

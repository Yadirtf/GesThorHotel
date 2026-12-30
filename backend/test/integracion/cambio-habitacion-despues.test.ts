import { randomUUID } from 'node:crypto';
import type { Fecha } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { NombresCompaniasPg } from '../../src/modulos/companias/infraestructura/repositorio-companias-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { NombresHuespedesPg } from '../../src/modulos/huespedes/infraestructura/nombres-huespedes-pg';
import { ConsultarCalendario } from '../../src/modulos/reservas/aplicacion/consultar-calendario';
import { CalendarioPg } from '../../src/modulos/reservas/infraestructura/calendario-pg';
import { RepositorioEstadiasPg } from '../../src/modulos/reservas/infraestructura/repositorio-estadias-pg';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { a as lugar, cambiar, codigoDe } from './apoyo-cambios';
import { adentro, comoApp, estancia, limpieza, pasar, tramo } from './apoyo-cambio-habitacion';
import { noche } from './apoyo-cierre';
import { codigo, hotelNuevo } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { alojable, deshacer, limpiar, llegar } from './apoyo-llegadas';
import { dia, ejecutor, hotel } from './apoyo-reservas';
import { abonar, irse, noches } from './apoyo-salir-antes';
import { estadoDe, salir, siguiente, volver } from './apoyo-salidas';

const consultar = new ConsultarCalendario(
  new CalendarioPg(ejecutor, habitacionesVendiblesPg),
  new NombresHuespedesPg(ejecutor),
  new NombresCompaniasPg(ejecutor),
  { ahora: () => new Date() },
);
const estadias = new RepositorioEstadiasPg(ejecutor, habitacionesVendiblesPg);

/** Ya pasó de `a` a `b`, y durmió anoche en `a`. */
async function cambiado(hasta = 2, limpias = 1) {
  const x = await adentro(-1, hasta, limpias);
  expect(await pasar(x.id, x.b)).toBe('ok');
  return x;
}

describe('después de cambiar de habitación', () => {
  it('se alarga en la nueva y no en la anterior', async () => {
    const { id, a, b } = await cambiado();
    const alargar = async (habitacionId: string) =>
      codigoDe(
        await cambiar.ejecutar(hotel.centro, {
          ...lugar(id, habitacionId, -1, 3),
          ...{ versionVista: 3, totalVisto: noches(4) },
        }),
      );
    expect(await alargar(a)).toBe('reserva.ya_llego');
    expect(await alargar(b)).toBe('ok');
    expect(await estancia(id)).toEqual({
      habitacion: b,
      desde: dia(0),
      dejadas: [tramo(a, -1, 0)],
    });
  });

  it('se alarga aunque anoche otra persona haya dormido en la nueva', async () => {
    const { id } = await adentro();
    const x = await adentro(-1, 0);
    expect(await abonar(x.id, 120_000n, 120_000n)).toBe('ok');
    expect(await salir(x.id)).toBe('ok');
    await limpiar(x.a);
    expect(await pasar(id, x.a)).toBe('ok');
    const alargar = { ...lugar(id, x.a, -1, 3), versionVista: 3, totalVisto: noches(4) };
    expect(codigoDe(await cambiar.ejecutar(hotel.centro, alargar))).toBe('ok');
  });

  it('si vuelve el mismo día a la que dejó, limpieza la ve ocupada', async () => {
    const { id, a, b } = await cambiado();
    await limpiar(a);
    expect(await pasar(id, a, 3)).toBe('ok');
    expect((await limpieza()).get(a)).toEqual({ situacion: 'sigue', yaSalio: false });
    expect((await limpieza()).has(b)).toBe(false);
  });

  it('quien reservó desde ayer y llegó hoy no durmió en la que deja', async () => {
    const { id, habitacionId: a, otras } = await alojable(-1, 2, hotel.centro, 2);
    const [b = ''] = otras;
    await limpiar(b);
    expect(codigo(await llegar(id))).toBe('ok');
    expect(await pasar(id, b)).toBe('ok');
    // Entre la medianoche y las cinco, la noche en curso queda en la que deja (ADR-0037).
    const dejadas = noche(0) === dia(0) ? null : [`${a} ${dia(-1)} ${dia(0)}`];
    expect(await estancia(id)).toEqual({ habitacion: b, desde: dia(0), dejadas });
  });

  it('se puede ir el mismo día: paga la noche que durmió, y deshacer el check-out lo devuelve', async () => {
    const { id, a, b } = await cambiado();
    expect(await irse(id, 1, dia(0), undefined, undefined, 3)).toBe('ok');
    expect(await abonar(id, 120_000n, 120_000n)).toBe('ok');
    const salidaId: string = randomUUID();
    expect(await salir(id, salidaId)).toBe('ok');
    expect(await estadoDe(b)).toBe('sucia');
    expect((await limpieza()).get(a)).toEqual({ situacion: 'sale', yaSalio: true });
    expect(await volver(id, salidaId)).toBe('ok');
    expect(await estancia(id)).toMatchObject({ habitacion: b, desde: dia(0) });
  });

  it('con la que dejó ya entregada a otro, el check-out no la vuelve a ensuciar', async () => {
    const { id, a } = await cambiado();
    const nueva = await siguiente(a, a);
    await limpiar(a);
    expect(codigo(await llegar(nueva))).toBe('ok');
    expect((await limpieza()).get(a)).toEqual({ situacion: 'sale', yaSalio: false });
    expect(await irse(id, 1, dia(0), undefined, undefined, 3)).toBe('ok');
    expect(await abonar(id, 120_000n, 120_000n)).toBe('ok');
    expect(await salir(id)).toBe('ok');
    expect(await estadoDe(a)).toBe('limpia');
  });

  it('deshacer el check-in no borra dónde durmió, y se vuelve a recibir en la nueva', async () => {
    const { id, a, b, llegadaId } = await cambiado();
    expect(codigo(await deshacer(id, llegadaId))).toBe('ok');
    expect(await pasar(id, a, 4)).toBe('reserva.sin_llegada');
    expect(codigo(await llegar(id, { versionVista: 4 }))).toBe('ok');
    expect(await estancia(id)).toEqual({
      habitacion: b,
      desde: dia(0),
      dejadas: [tramo(a, -1, 0)],
    });
  });

  it('el calendario dice dónde está, desde cuándo y dónde estuvo', async () => {
    const { id, a, b } = await cambiado();
    const r = await consultar.ejecutar(hotel.centro, { desde: dia(-1), noches: 5 }, false);
    if (!r.ok) throw new Error('No se pudo leer');
    const de = (habitacionId: string) =>
      r.valor.habitaciones.find((h) => h.habitacionId === habitacionId);
    expect(de(a)).toMatchObject({
      estadias: [],
      dejadas: [{ reservaId: id, desde: dia(-1), hasta: dia(0) }],
    });
    expect(de(b)).toMatchObject({
      estadias: [{ reservaId: id, entrada: dia(-1), habitacionDesde: dia(0) }],
      dejadas: [],
    });
  });

  it('la noche de anoche no se vuelve a vender, ni desde la app ni por fuera de ella', async () => {
    const { a, b } = await cambiado();
    const anoche = { entrada: dia(-1), salida: dia(0) };
    const { ocupadas } = await estadias.leer(contextoDe(hotel.centro), anoche, dia(0));
    expect([ocupadas.has(a), ocupadas.has(b)]).toEqual([true, false]);
    const tramos = await estadias.ocupaciones(contextoDe(hotel.centro), anoche, dia(0));
    const suyos = tramos.filter((o) => o.habitacionId === a || o.habitacionId === b);
    expect(suyos).toEqual([{ habitacionId: a, ...anoche }]);
    const otra = await siguiente(a, a);
    const mover = filas('UPDATE estadias SET entrada = $2 WHERE reserva_id = $1', [otra, dia(-1)]);
    await expect(mover).rejects.toThrow(/alguien ya durmió ahí/);
  });
});

describe('la base no deja', () => {
  const de = (id: string) => sql`WHERE reserva_id = ${id}`;

  it('inventar, cambiar ni borrar dónde durmió alguien', async () => {
    const { id, c } = await cambiado();
    const [suya] = await filas<{ empresa_id: string; sede_id: string }>(
      'SELECT empresa_id, sede_id FROM estadias WHERE reserva_id = $1',
      [id],
    );
    const { empresa_id: empresa, sede_id: sede } = suya!;
    expect(
      await comoApp(sql`
        INSERT INTO habitaciones_dejadas (empresa_id, sede_id, reserva_id, habitacion_id, desde, hasta)
        VALUES (${empresa}, ${sede}, ${id}, ${c}, ${dia(-3)}, ${dia(-1)})`),
    ).toMatch(/se anota sola/);
    const negado = /permission denied/;
    expect(await comoApp(sql`UPDATE habitaciones_dejadas SET hasta = desde + 1 ${de(id)}`)).toMatch(
      negado,
    );
    expect(await comoApp(sql`DELETE FROM habitaciones_dejadas ${de(id)}`)).toMatch(negado);
    expect(await comoApp(sql`UPDATE estadias SET habitacion_desde = NULL ${de(id)}`)).toMatch(
      negado,
    );
    const suyas = sql`SELECT 1 FROM habitaciones_dejadas ${de(id)}`;
    const playa = contextoDe(hotel.playa);
    const soloPlaya = { ...playa, sedesPermitidas: [playa.sedeActivaId] };
    const otroHotel = contextoDe((await hotelNuevo()).centro);
    expect([await comoApp(suyas), await comoApp(suyas, soloPlaya)]).toEqual(['1', '0']);
    expect(await comoApp(suyas, otroHotel)).toBe('0');
  });

  it('cambiar de habitación a la vez que las fechas o el check-in, ni a quien se va hoy', async () => {
    const { id, b } = await adentro();
    const SOLO = /desde hoy y sin mover sus fechas/;
    const con = (resto: ReturnType<typeof sql>) =>
      comoApp(sql`UPDATE estadias SET habitacion_id = ${b}, ${resto} ${de(id)}`);
    expect(await con(sql`salida = ${dia(3)}`)).toMatch(SOLO);
    expect(await con(sql`llegada_id = NULL`)).toMatch(SOLO);
    const hoy = await adentro(-1, 0);
    expect(await comoApp(sql`UPDATE estadias SET habitacion_id = ${hoy.b} ${de(hoy.id)}`)).toMatch(
      SOLO,
    );
    const fecha: Fecha = dia(0);
    expect(await estancia(hoy.id)).not.toMatchObject({ desde: fecha });
  });
});

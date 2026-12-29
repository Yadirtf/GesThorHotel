import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { limpiarLlegadas, limpiasEnVenta, niega, sinFuga } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  COMPLETA,
  FALLO_DEL_SERVIDOR,
  paraHoy,
  pedido,
  rastro,
  recibido,
  recibir,
  SIN_RESERVA,
  sinRecibir,
} from './apoyo-sin-reserva';
import { ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Cuerpos, fechas y direcciones raras al recibir a alguien sin reserva (#103): 4xx y nada guardado. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let t: TipoSembrado;
let turno = 0;
const quien = () => personal[(turno += 1) % personal.length]!;
const alguien = (): Llamar => quien().llamar;
const con = (cambios: Record<string, unknown>) => pedido(t.tipoId, t.ids[0]!, cambios);

usarIpsDesde(47360);
beforeAll(async () => {
  await limpiarLlegadas();
  t = await limpiasEnVenta(await como('dueno'), 6);
  personal = await recepcionistas(12);
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
});
async function mala(cuerpo: unknown, campo?: string): Promise<Respuesta> {
  const muestra = JSON.stringify(cuerpo)?.slice(0, 200) ?? 'nada';
  const r = await recibir(alguien(), cuerpo);
  sinFuga(r, 400, muestra);
  if (campo) expect(Object.keys(r.json?.campos ?? {}), muestra).toContain(campo);
  return r;
}

describe('el cuerpo', () => {
  it('campos de más: ni para decir que ya estaba, ni para elegir sede, número o precio', () =>
    sinRecibir(async () => {
      for (const demas of [
        ...[{ yaEstaba: true }, { yaEstaba: false }, { versionVista: 1 }, { numero: 1 }],
        ...[{ empresaId: hotelA.empresaId }, { sedeId: hotelA.sedeSinRol }, { total: '1.00' }],
        ...[{ estado: 'limpia' }, { grupoId: randomUUID() }, { primeraNoche: dia(-3) }],
        ...[{ registradaEn: '2020-01-01T00:00:00Z' }, { notas: 'Ana' }, { politica: 1 }],
        { constructor: { prototype: { yaEstaba: true } } },
      ])
        await mala(con(demas));
    }));

  it('de menos o de otro tipo', () =>
    sinRecibir(async () => {
      for (const cuerpo of [null, [], 'x', 1, {}, [con({})]]) await mala(cuerpo);
      for (const campo of ['reservaId', 'llegadaId', 'habitacionId', 'tipoId'])
        for (const valor of [undefined, null, '', 'x', 1, [randomUUID()], `${randomUUID()}'--`])
          await mala(con({ [campo]: valor }), campo);
      for (const campo of ['huespedId', 'planId', 'companiaId'])
        for (const valor of ['', 'null', 0, {}, `${randomUUID()}\u0000`])
          await mala(con({ [campo]: valor }), campo);
    }));

  it('personas y dinero', () =>
    sinRecibir(async () => {
      for (const personas of [undefined, null, 0, -1, 1.5, '2', 21, 1e21, [2]])
        await mala(con({ personas }), 'personas');
      await mala(con({ personas: 3 }), 'personas');
      for (const totalVisto of [
        ...[undefined, null, 240000, 240000.0, '240000', '240000.0', '-240000.00', '2.4e5'],
        ...['240000,00', ' 240000.00', '240000.000', `${'9'.repeat(17)}.00`, 'NaN', '٢٤٠٠٠٠.٠٠'],
      ])
        await mala(con({ totalVisto }), 'totalVisto');
      for (const totalVisto of ['0.00', '239999.99', `${'9'.repeat(16)}.99`])
        niega(await recibir(alguien(), con({ totalVisto })), 'reserva.precio_cambio');
    }));

  it('fechas: solo hoy, y noches que existan', () =>
    sinRecibir(async () => {
      for (const entrada of [dia(1), dia(2), dia(-2), dia(-30), '2020-01-01'])
        await mala(con({ entrada, salida: dia(3) }));
      const manana = await mala(con({ entrada: dia(1), salida: dia(3) }), 'entrada');
      expect(manana.json?.codigo).toBe('llegada.entrada_no_es_hoy');
      for (const fechas of [
        ...[{ salida: dia(0) }, { salida: dia(-1) }, { salida: dia(4000) }, { salida: '' }],
        ...[{ salida: '2026-02-30' }, { salida: '9999-12-31' }, { salida: null }, { salida: 1 }],
        ...[{ entrada: `${dia(0)}T00:00` }, { entrada: ` ${dia(0)}`.slice(0, 10) }],
        ...[{ entrada: 'infinity' }, { entrada: 'today' }, { entrada: '٢٠٢٦-١٢-٢٩' }],
      ])
        await mala(con(fechas));
    }));

  it('JSON roto, contaminado, enorme o de otro tipo: 4xx sin trazas', () =>
    sinRecibir(async () => {
      const bien = JSON.stringify(con({}));
      for (const [crudo, tipo] of [
        [bien.slice(0, -1), 'application/json'],
        [`{"__proto__":{"yaEstaba":true},${bien.slice(1)}`, 'application/json'],
        [`{"x":"${'a'.repeat(2_000_000)}"}`, 'application/json'],
        ['personas=2', 'application/x-www-form-urlencoded'],
        [bien, 'text/plain'],
      ] as const) {
        const cabeceras = { Authorization: `Bearer ${quien().token}`, 'Content-Type': tipo };
        const r = await pedir('POST', SIN_RESERVA, {
          ...{ crudo, desde: ipNueva() },
          cabeceras: { ...cabeceras, 'X-Gesthor-Sede': hotelA.sedeId },
        });
        expect([400, 413, 415], tipo).toContain(r.estado);
        sinFuga(r, r.estado, tipo);
      }
    }));
});

describe('los ids', () => {
  it('en mayúscula son los mismos: el reintento no recibe dos veces', async () => {
    const p = pedido(t.tipoId, t.ids[1]!);
    const altos = ['reservaId', 'llegadaId', 'habitacionId', 'tipoId'] as const;
    const alta = {
      ...p,
      ...Object.fromEntries(altos.map((k) => [k, (p[k] as string).toUpperCase()])),
    };
    const r = await recibir(alguien(), alta);
    sinFuga(r, 201, 'mayúsculas');
    expect(r.json).toMatchObject({ reservaId: p.reservaId, llegada: { llegadaId: p.llegadaId } });
    await sinRecibir(async () => {
      expect((await recibir(alguien(), p)).json).toEqual(r.json);
      const otra = pedido(t.tipoId, t.ids[2]!, { llegadaId: p.llegadaId.toUpperCase() });
      niega(await recibir(alguien(), otra), 'llegada.id_en_uso');
    });
    expect(await rastro(p.reservaId)).toEqual(COMPLETA);
  });

  it('un tipo que no es el de la habitación no la vende al precio del otro', async () => {
    const barato = await limpiasEnVenta(await como('dueno'), 1);
    await sinRecibir(async () => {
      const r = await recibir(alguien(), pedido(barato.tipoId, t.ids[2]!));
      niega(r, 'reserva.habitacion_ocupada');
    });
  });

  it('los tres ids iguales no se confunden entre sí', async () => {
    const id = randomUUID();
    const { p } = await recibido(alguien(), t.tipoId, t.ids[3]!, { reservaId: id, llegadaId: id });
    expect(await rastro(p.reservaId)).toEqual(COMPLETA);
  });
});

it('la búsqueda: solo lo que se entiende, sin campos de más, y nada por otros métodos', () =>
  sinRecibir(async () => {
    for (const mal of [
      ...[{ personas: '0' }, { personas: '21' }, { personas: '2.0' }, { personas: '-1' }],
      ...[{ personas: '' }, { personas: '٢' }, { entrada: '' }, { salida: dia(0) }],
      ...[{ entrada: dia(1) }, { entrada: dia(-2) }, { salida: '2026-02-30' }, { sede: 'x' }],
      ...[{ salida: dia(4000) }, { salida: "' OR 1=1" }, { tipoId: t.tipoId }],
    ] as Record<string, string>[])
      sinFuga(await paraHoy(alguien(), mal), 400, JSON.stringify(mal));
    const repetida = `${SIN_RESERVA}?entrada=${dia(0)}&entrada=${dia(0)}&salida=${dia(2)}&personas=2`;
    for (const ruta of [SIN_RESERVA, repetida, `${SIN_RESERVA}?personas=2`])
      sinFuga(await alguien()('GET', ruta), 400, ruta);
    for (const metodo of ['PUT', 'PATCH', 'DELETE'])
      sinFuga(await alguien()(metodo, SIN_RESERVA, con({})), 404, metodo);
    // Ni «con-llegada» pasa por el id de una reserva en las demás rutas.
    sinFuga(await alguien()('GET', `${SIN_RESERVA}/llegada`), 404, 'como id');
    sinFuga(await alguien()('GET', `${RESERVAS}/con-llegada%00`), 404, 'con nulo');
  }));

it('nada de esto dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(FALLO_DEL_SERVIDOR));

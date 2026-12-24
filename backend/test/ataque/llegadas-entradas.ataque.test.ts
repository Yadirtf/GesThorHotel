import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  alojada,
  deshacer,
  entraHoy,
  envejecerLlegada,
  limpiarLlegadas,
  limpiasEnVenta,
  llegar,
  niega,
  noExiste,
  pedido,
  rutaLlegada,
  sinFuga,
  sinLlegar,
  ver,
} from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos y rutas raras en el check-in, y la hora que tiene recepción para deshacerlo (#98). */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let t: TipoSembrado;
let id: string;
let turno = 0;

usarIpsDesde(29952);
beforeAll(async () => {
  await limpiarLlegadas();
  dueno = await como('dueno');
  t = await limpiasEnVenta(dueno, 5);
  personal = await recepcionistas(8);
  id = await entraHoy(alguien(), t.tipoId, t.ids[0]!);
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
});
const quien = () => personal[(turno += 1) % personal.length]!;
const alguien = (): Llamar => quien().llamar;
const crudo = (metodo: string, ruta: string, texto: string, tipo = 'application/json') =>
  pedir(metodo, ruta, {
    ...{ crudo: texto, desde: ipNueva() },
    cabeceras: {
      ...{ Authorization: `Bearer ${quien().token}`, 'X-Gesthor-Sede': hotelA.sedeId },
      'Content-Type': tipo,
    },
  });

describe('cuerpos raros', () => {
  it('campos de más, de menos o de otro tipo: 400 y nada cambia', () =>
    sinLlegar(async () => {
      const { llegadaId, ...sinId } = pedido();
      for (const mal of [
        ...[null, [], 'x', 1, {}, [pedido()], sinId],
        ...[null, 1, '', 'x', `${llegadaId}'--`, [llegadaId], { $ne: null }].map((x) =>
          pedido({ llegadaId: x }),
        ),
        ...[undefined, '', 'null', 0, [], { id: llegadaId }, `${llegadaId}\u0000`].map((x) =>
          pedido({ huespedId: x }),
        ),
        ...[undefined, null, 0, -1, 1.5, '1', 1e21, true, [1]].map((x) =>
          pedido({ versionVista: x }),
        ),
        ...[null, 'true', 1, 0, [], {}].map((x) => pedido({ yaEstaba: x })),
        ...[
          { empresaId: hotelA.empresaId },
          { sedeId: hotelA.sedeSinRol },
          { reservaId: id },
          { registradaEn: '2020-01-01T00:00:00Z' },
          { primeraNoche: '2020-01-01' },
          { habitacionId: t.ids[1] },
          { constructor: { prototype: { yaEstaba: true } } },
        ].map((x) => pedido(x)),
      ])
        sinFuga(await llegar(alguien(), id, mal), 400, JSON.stringify(mal) ?? 'nada');
      for (const mal of [
        {},
        { llegadaId },
        { motivo: 'no-se-quedo' },
        ...['', 'otro', null, ['no-se-quedo'], '__proto__', 'x'.repeat(5000)].map((motivo) => ({
          ...{ llegadaId, motivo },
        })),
        { llegadaId, motivo: 'no-se-quedo', nota: 'Ana llegó' },
      ]) {
        const r = await alguien()('POST', `${rutaLlegada(id)}/deshacer`, mal);
        sinFuga(r, 400, JSON.stringify(mal).slice(0, 80));
        expect(r.texto).not.toContain('Ana');
      }
    }));

  it('JSON roto, contaminado, enorme o de otro tipo: 4xx sin trazas', () =>
    sinLlegar(async () => {
      const bien = JSON.stringify(pedido());
      for (const [texto, tipo, esperados] of [
        [bien.slice(0, -1), 'application/json', [400]],
        [`{"__proto__":{"yaEstaba":true},${bien.slice(1)}`, 'application/json', [400]],
        [`[${bien.slice(1)}`, 'application/json', [400]],
        [`{"x":"${'a'.repeat(2_000_000)}"}`, 'application/json', [400, 413]],
        ['llegadaId=1&versionVista=1', 'application/x-www-form-urlencoded', [400, 415]],
        [bien, 'text/plain', [400, 415]],
      ] as const)
        for (const [metodo, ruta] of [
          ['PUT', rutaLlegada(id)],
          ['POST', `${rutaLlegada(id)}/deshacer`],
        ] as const) {
          const r = await crudo(metodo, ruta, texto, tipo);
          expect(esperados as readonly number[], `${tipo} ${r.texto}`).toContain(r.estado);
          sinFuga(r, r.estado, tipo);
        }
    }));

  it('ids de ruta torcidos: la misma respuesta que una que no existe', () =>
    sinLlegar(async () => {
      for (const malo of [
        ...['x', '0', '%00', "1'%20OR%20'1'='1", 'numero', `${id}%0a`, randomUUID()],
        `%7B${id}%7D`,
      ]) {
        noExiste(await ver(alguien(), malo), malo);
        noExiste(await llegar(alguien(), malo), malo);
        noExiste(await deshacer(alguien(), malo, randomUUID()), malo);
      }
      for (const metodo of ['DELETE', 'PATCH', 'POST'])
        sinFuga(await alguien()(metodo, rutaLlegada(id), pedido()), 404, metodo);
    }));

  it('una versión enorme no es la que hay', () =>
    sinLlegar(async () => {
      for (const versionVista of [2, 2_147_483_648, Number.MAX_SAFE_INTEGER])
        niega(await llegar(alguien(), id, pedido({ versionVista })), 'reserva.cambio_entretanto');
    }));
});

describe('la hora para deshacer', () => {
  it('pasada la hora recepción no puede, aunque repita el check-in; el administrador sí', async () => {
    const una = await entraHoy(alguien(), t.tipoId, t.ids[1]!);
    const p = pedido();
    sinFuga(await llegar(alguien(), una, p), 200, 'check-in');
    await envejecerLlegada(p.llegadaId, 61);
    await sinLlegar(async () => {
      niega(await deshacer(alguien(), una, p.llegadaId), 'llegada.plazo_para_deshacer');
      // Repetirlo no le vuelve a dar la hora.
      sinFuga(await llegar(alguien(), una, p), 200, 'repetir');
      niega(await deshacer(alguien(), una, p.llegadaId), 'llegada.plazo_para_deshacer');
    });
    const jefe = await como('administrador');
    sinFuga(await deshacer(jefe, una, p.llegadaId), 200, 'administrador');
  });

  it('completar al huésped tarde no reabre el plazo, y a los 59 minutos todavía se puede', async () => {
    const una = await entraHoy(alguien(), t.tipoId, t.ids[2]!);
    const llegadaId = await alojada(alguien(), una);
    await envejecerLlegada(llegadaId, 59);
    sinFuga(await deshacer(alguien(), una, llegadaId), 200, 'a tiempo');
    // Repetir el deshacer pasado el plazo dice que ya está, sin tocar la reserva.
    await envejecerLlegada(llegadaId, 600);
    await sinLlegar(async () => sinFuga(await deshacer(alguien(), una, llegadaId), 200, 'repetir'));
  });
});

it('nada de esto dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/));

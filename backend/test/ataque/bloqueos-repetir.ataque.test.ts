import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  apartadasEn,
  apartado,
  apartar,
  eventosDe,
  guardado,
  integros,
  liberar,
  masPara,
  niega,
  pedidoBloqueo,
  plazo,
  sinFuga,
  sinTocar,
  vencer,
} from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { buscar, dia, libres, type TipoSembrado } from './apoyo-disponibilidad';
import { porTurnos, vendido } from './apoyo-grupos';
import { despedir, type Empleado, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Repetir un envío, con los mismos datos o con otros (#93, ADR-0027 puntos 6, 11 y 12). */
let personal: Empleado[];
let tipo: TipoSembrado;
let otro: TipoSembrado;
const quien = porTurnos(() => personal);

usarIpsDesde(12288);
beforeAll(async () => {
  await limpiar();
  const dueno = await como('dueno');
  tipo = await enVenta(dueno, 40);
  otro = await enVenta(dueno, 10);
  personal = await recepcionistas(10);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

describe('apartar otra vez', () => {
  it('idéntico: la misma respuesta y nada nuevo', async () => {
    const { p, r } = await apartado(quien(), tipo.tipoId, 2);
    await sinTocar(async () => {
      const otra = await apartar(quien(), p);
      sinFuga(otra, 201, 'repetido');
      expect(otra.json).toEqual(r.json);
    });
  });

  it('con el mismo id y cualquier otro dato: 409, sin decir qué hay', async () => {
    const { p } = await apartado(quien(), tipo.tipoId, 2);
    const { p: ajeno } = await apartado(quien(), tipo.tipoId);
    await sinTocar(async () => {
      for (const cambio of [
        { entrada: dia(9) },
        { salida: dia(13) },
        { habitaciones: [{ tipoId: tipo.tipoId, cuantas: 3 }] },
        { habitaciones: [{ tipoId: otro.tipoId, cuantas: 2 }] },
        { grupoId: randomUUID() },
        { grupoId: ajeno.grupoId, responsableId: undefined },
        { responsableId: randomUUID() },
        {
          habitaciones: [
            { tipoId: tipo.tipoId, cuantas: 1 },
            { tipoId: otro.tipoId, cuantas: 1 },
          ],
        },
      ])
        niega(
          await apartar(quien(), { ...p, ...cambio }),
          409,
          'bloqueo.id_en_uso',
          JSON.stringify(cambio),
        );
    });
  });

  it('un grupo existente mandado como nuevo, también uno vendido: 409', async () => {
    const { p } = await apartado(quien(), tipo.tipoId);
    const { p: conReservas } = await vendido(quien(), tipo.tipoId);
    await sinTocar(async () => {
      for (const { grupoId } of [p, conReservas])
        niega(
          await apartar(quien(), pedidoBloqueo(tipo.tipoId, 1, { grupoId })),
          409,
          'grupo.id_en_uso',
        );
    });
    // Sin responsable, sí: es agregarle.
    sinFuga(await apartar(quien(), masPara(conReservas.grupoId, tipo.tipoId)), 201, 'agregar');
  });

  it('repetido tarde, liberado o vencido, no vuelve a apartar', async () => {
    const { p: suelto } = await apartado(quien(), tipo.tipoId);
    const { p: vencido } = await apartado(quien(), tipo.tipoId);
    sinFuga(await liberar(quien(), suelto.bloqueoId), 200, 'liberar');
    await vencer(vencido.bloqueoId);
    await sinTocar(async () => {
      for (const p of [suelto, vencido]) {
        const r = await apartar(quien(), p);
        sinFuga(r, 201, 'tarde');
        expect(apartadasEn(r)).toEqual([]);
      }
    });
  });
});

describe('cambiar la fecha o liberar otra vez', () => {
  it('la misma fecha dos veces: 200 y un solo evento; con la vista vieja y otra: 409', async () => {
    const { p } = await apartado(quien(), tipo.tipoId);
    for (let i = 0; i < 2; i += 1) {
      const r = await plazo(quien(), p.bloqueoId, dia(3));
      sinFuga(r, 200, 'acortar');
      expect(apartadasEn(r)[0]?.hasta).toBe(dia(3));
    }
    await sinTocar(async () => {
      niega(await plazo(quien(), p.bloqueoId, dia(2)), 409, 'bloqueo.cambio_entretanto');
      // Mentir sobre lo visto para saltarse al responsable tampoco sirve.
      const miente = await plazo(quien(), p.bloqueoId, dia(6), '2100-01-01');
      niega(miente, 409, 'bloqueo.cambio_entretanto');
    });
    expect((await eventosDe(p.bloqueoId)).map((e) => e.tipo)).toEqual([
      'reservas.habitaciones-apartadas',
      'reservas.apartadas-prorrogadas',
    ]);
  });

  it('alargar hasta el día de la llegada: 200 y queda guardado', async () => {
    const { p } = await apartado(quien(), tipo.tipoId);
    const r = await plazo(quien(), p.bloqueoId, dia(10));
    sinFuga(r, 200, 'alargar');
    expect((await guardado(p.bloqueoId))?.hasta).toBe(dia(10));
  });

  it('alargar uno inventado: 404', async () => {
    niega(await plazo(quien(), randomUUID(), dia(7)), 404, 'bloqueo.no_encontrado');
  });

  it('pasada la llegada o antes de hoy: 400, y no cambia', async () => {
    const { p } = await apartado(quien(), tipo.tipoId);
    await sinTocar(async () => {
      for (const hasta of [dia(-1), '2020-01-01'])
        niega(await plazo(quien(), p.bloqueoId, hasta), 400, 'bloqueo.plazo_invalido', hasta);
      for (const hasta of [dia(11), '2100-12-31'])
        niega(await plazo(quien(), p.bloqueoId, hasta), 400, 'bloqueo.plazo_invalido', hasta);
    });
  });

  it('lo vencido o liberado no se prorroga ni se libera de nuevo, aunque otra lo haya comprado', async () => {
    const { p: vencido } = await apartado(quien(), otro.tipoId, 5);
    const { p: suelto } = await apartado(quien(), otro.tipoId, 5);
    sinFuga(await liberar(quien(), suelto.bloqueoId), 200, 'liberar');
    await vencer(vencido.bloqueoId);
    const r = await quien()('GET', buscar(dia(10), dia(12)));
    expect(libres(r)[otro.tipoId]).toBe(10);
    await vendida(quien(), otro.tipoId);
    await sinTocar(async () => {
      for (const { bloqueoId } of [vencido, suelto]) {
        for (const vista of [dia(5), dia(-1)])
          niega(await plazo(quien(), bloqueoId, dia(4), vista), 409, 'bloqueo.ya_liberado');
        const otraVez = await liberar(quien(), bloqueoId);
        sinFuga(otraVez, 200, 'liberar de nuevo');
        expect(apartadasEn(otraVez)).toEqual([]);
      }
    });
  });
});

it('todo lo apartado quedó completo', integros);

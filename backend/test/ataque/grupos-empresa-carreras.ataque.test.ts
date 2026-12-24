import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apartado, apartar, guardado, niega, pedidoBloqueo, plazo } from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { confirmar, integros, lote } from './apoyo-confirmar';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { agregar, crear, habitaciones, pedidoGrupo, vendido, venta } from './apoyo-grupos';
import { consultar, estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { gerentes, porTurnos } from './apoyo-planes';
import { despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** La empresa de un grupo a la vez (#246): archivarla mientras se usa y el mismo grupo pedido con varias. */
let alguien: () => Llamar;
let jefe: () => Llamar;
let tipo: TipoSembrado;

usarIpsDesde(21760);
beforeAll(async () => {
  await limpiar();
  await vaciarCompanias();
  tipo = await enVenta(await como('dueno'), 20);
  alguien = porTurnos(await recepcionistas(16));
  jefe = porTurnos(await gerentes(3));
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await vaciarCompanias();
});

/** La empresa de ese grupo en la base; ninguna fila si no existe. */
const empresaDe = async (grupoId: string) =>
  (
    await consultar<{ c: string | null }>('SELECT compania_id AS c FROM grupos WHERE id = $1', [
      grupoId,
    ])
  ).map(({ c }) => c);
/** Cada vuelta en sus propias noches. */
const noches = (i: number) => ({ entrada: dia(20 + 3 * i), salida: dia(22 + 3 * i) });

/** Lo hace y archiva a la vez, corriendo quién empieza. */
async function contraArchivar(i: number, c: CompaniaPedida, hacer: () => Promise<Respuesta>) {
  const [r, a] = await Promise.all([
    esperar(i % 2 ? 0 : i).then(hacer),
    esperar(i % 2 ? i : 0).then(() => jefe()('POST', archivar(c.companiaId))),
  ]);
  sinFuga(a, 204, 'archivar');
  return r;
}

describe('archivarla mientras tanto', () => {
  it('crear y apartar: queda con ella o no queda, nunca sin decirlo', async () => {
    const vistos = new Set<number>();
    for (let i = 0; i < 12; i += 1) {
      const c = await conCompania(jefe());
      const datos = { companiaId: c.companiaId, ...noches(i) };
      const p = pedidoGrupo(habitaciones(tipo.tipoId, 2), datos);
      const b = pedidoBloqueo(tipo.tipoId, 1, datos);
      const vende = i % 4 < 2;
      const hacer = () => (vende ? crear(alguien(), p) : apartar(alguien(), b));
      const { grupoId } = vende ? p : b;
      const r = await contraArchivar(i, c, hacer);
      vistos.add(r.estado);
      if (r.estado === 201) {
        expect(r.json?.responsable).toBe(c.razonSocial);
        expect(await empresaDe(grupoId)).toEqual([c.companiaId]);
        // El reintento recibe lo suyo aunque ya esté archivada.
        sinFuga(await hacer(), 201, 'reintento');
      } else {
        niega(r, 409, 'reserva.compania_no_disponible');
        expect(await empresaDe(grupoId)).toEqual([]);
      }
    }
    // Si nunca coinciden, la carrera no probó nada.
    expect([...vistos].sort()).toEqual([201, 409]);
    await integros();
  });

  it('agregar, confirmar y alargar: se hace completo o no se hace, y después ya no', async () => {
    for (let i = 0; i < 9; i += 1) {
      const c = await conCompania(jefe());
      const datos = { companiaId: c.companiaId, ...noches(i) };
      const l = await lote(alguien(), tipo.tipoId, 2, datos);
      const { p } = await vendido(alguien(), tipo.tipoId, 2, datos);
      const hacer = [
        () => agregar(alguien(), p.grupoId, venta(habitaciones(tipo.tipoId, 1), noches(i))),
        () => confirmar(alguien(), l, 1, noches(i)),
        () => plazo(alguien(), l.bloqueoId, dia(i % 2 ? 7 : 8)),
      ][i % 3];
      if (!hacer) throw new Error('Falta el ataque');
      const r = await contraArchivar(i, c, hacer);
      if (r.estado === 409) niega(r, 409, 'grupo.compania_archivada');
      else expect([200, 201], r.texto).toContain(r.estado);
      niega(await confirmar(alguien(), l, 1, noches(i)), 409, 'grupo.compania_archivada');
      const quedo = (await guardado(l.bloqueoId))?.hasta;
      niega(await plazo(alguien(), l.bloqueoId, dia(9), quedo), 409, 'grupo.compania_archivada');
    }
    await integros();
  });
});

describe('el mismo grupo a la vez', () => {
  it('con cuatro empresas: gana una y es la guardada', async () => {
    const companias = await Promise.all([1, 2, 3, 4].map(() => conCompania(jefe())));
    for (let i = 0; i < 3; i += 1) {
      const p = pedidoGrupo(habitaciones(tipo.tipoId, 2), noches(20 + i));
      const b = pedidoBloqueo(tipo.tipoId, 1, noches(20 + i));
      for (const [grupoId, hacer] of [
        [p.grupoId, (companiaId: string) => crear(alguien(), { ...p, companiaId })],
        [b.grupoId, (companiaId: string) => apartar(alguien(), { ...b, companiaId })],
      ] as const) {
        const rs = await Promise.all(companias.map((c) => hacer(c.companiaId)));
        expect(estados(rs)).toEqual({ 201: 1, 409: 3 });
        const cual = companias[rs.findIndex((r) => r.estado === 201)];
        expect(rs.find((r) => r.estado === 201)?.json?.responsable).toBe(cual?.razonSocial);
        expect(await empresaDe(grupoId)).toEqual([cual?.companiaId]);
      }
    }
    await integros();
  });

  it('el mismo pedido cinco veces: un grupo y cinco respuestas iguales', async () => {
    const { companiaId } = await conCompania(jefe());
    const p = pedidoGrupo(habitaciones(tipo.tipoId, 2), { companiaId, ...noches(30) });
    const rs = await Promise.all(Array.from({ length: 5 }, () => crear(alguien(), p)));
    expect(estados(rs)).toEqual({ 201: 5 });
    for (const r of rs) expect(r.json).toEqual(rs[0]?.json);
    const { r } = await apartado(alguien(), tipo.tipoId, 1, { companiaId, ...noches(31) });
    expect(r.json?.numero).not.toBe(rs[0]?.json?.numero);
    await integros();
  });
});

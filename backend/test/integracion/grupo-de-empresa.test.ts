import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { crearCompania } from './apoyo-companias';
import { codigo, hotelNuevo, s } from './apoyo-habitaciones';
import {
  apartador,
  cambiarApartadas,
  consultarGrupos,
  dia,
  hotel,
  tipoCon,
  vendedorDeGrupos,
} from './apoyo-reservas';

/** Una empresa o agencia responde por el grupo (#246). */
const vender = vendedorDeGrupos();
const pedido = (tipoId: string, companiaId: string | null, desde = 10) => ({
  ...{ grupoId: randomUUID(), responsableId: null, companiaId, planId: null },
  ...{ entrada: dia(desde), salida: dia(desde + 2), totalVisto: '480000.00' },
  habitaciones: [1, 2].map(() => ({ reservaId: randomUUID(), tipoId, personas: 2 })),
});
const enBase = (consulta: string, ...datos: unknown[]) => s.admin.pool.query(consulta, datos);

describe('el grupo de una empresa en PostgreSQL', () => {
  it('se guarda en el grupo y se lee en el detalle, la lista y sus reservas', async () => {
    const { tipoId } = await tipoCon(2);
    const companiaId = await crearCompania(hotel.empresaId, 'Andinos');
    const p = pedido(tipoId, companiaId);
    expect(codigo(await vender.crear(hotel.centro, p))).toBe('ok');
    const leido = await consultarGrupos.uno(hotel.centro, p.grupoId, false);
    if (!leido.ok) throw new Error('No se leyó el grupo');
    const nombre = leido.valor.responsable;
    expect(nombre).toContain('Andinos');
    expect(leido.valor.empresa).toMatchObject({ companiaId, archivada: false });
    expect(leido.valor.reservas.map((r) => [r.compania, r.grupo?.responsable])).toEqual([
      [null, nombre],
      [null, nombre],
    ]);
    const { grupos } = await consultarGrupos.vigentes(hotel.centro);
    expect(grupos.find((g) => g.grupoId === p.grupoId)).toMatchObject({ responsable: nombre });
  });

  it('archivada después, lo apartado no se alarga ni se confirma', async () => {
    const { tipoId } = await tipoCon(2);
    const companiaId = await crearCompania(hotel.empresaId, 'Pausada');
    const [bloqueoId, grupoId] = [randomUUID(), randomUUID()];
    const fechas = { entrada: dia(20), salida: dia(22) };
    const apartado = await apartador().ejecutar(hotel.centro, {
      ...{ bloqueoId, grupoId, ...fechas, hasta: dia(12) },
      responsable: { responsableId: null, companiaId },
      habitaciones: [{ tipoId, cuantas: 2 }],
    });
    expect(codigo(apartado)).toBe('ok');
    await enBase('UPDATE companias SET archivada = true WHERE id = $1', companiaId);
    const { habitaciones, totalVisto } = pedido(tipoId, null);
    const confirmar = { grupoId, bloqueoId, planId: null, ...fechas, habitaciones, totalVisto };
    expect(codigo(await vender.agregar(hotel.centro, confirmar))).toBe('grupo.compania_archivada');
    const plazo = (hasta: string) =>
      cambiarApartadas.cambiarPlazo(hotel.centro, bloqueoId, { hasta, hastaVista: dia(12) });
    expect(codigo(await plazo(dia(15)))).toBe('grupo.compania_archivada');
    await enBase('UPDATE companias SET archivada = false WHERE id = $1', companiaId);
    expect(codigo(await vender.agregar(hotel.centro, confirmar))).toBe('ok');
  });

  it('la de otro hotel es como si no existiera, y la base tampoco la admite', async () => {
    const { tipoId } = await tipoCon(2);
    const otro = await hotelNuevo();
    const ajena = await crearCompania(otro.empresaId, 'Ajena');
    const p = pedido(tipoId, ajena);
    expect(codigo(await vender.crear(hotel.centro, p))).toBe('reserva.compania_no_disponible');
    const propio = pedido(tipoId, null);
    expect(codigo(await vender.crear(hotel.centro, propio))).toBe('ok');
    await expect(
      enBase('UPDATE grupos SET compania_id = $1 WHERE id = $2', ajena, propio.grupoId),
    ).rejects.toMatchObject({ constraint: 'grupos_compania' });
    const suya = await crearCompania(hotel.empresaId, 'Suya');
    await expect(
      enBase('UPDATE reservas SET compania_id = $1 WHERE grupo_id = $2', suya, propio.grupoId),
    ).rejects.toMatchObject({ constraint: 'reservas_compania_o_grupo' });
    await expect(
      ejecutarEnEmpresa(s.app, contextoDe(hotel.centro), (tx) =>
        tx.execute(sql`UPDATE grupos SET compania_id = ${suya} WHERE id = ${propio.grupoId}`),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });
});

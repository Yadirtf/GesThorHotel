import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import type { EjecutorIdentidad } from '../../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import type { PurgarAcceso } from '../../../src/modulos/identidad/aplicacion/purgar-acceso';
import { PurgaPeriodica } from '../../../src/modulos/identidad/infraestructura/purga-periodica';
import { PurgaPg } from '../../../src/modulos/identidad/infraestructura/purga-pg';
import { TopesPg } from '../../../src/modulos/identidad/infraestructura/topes-pg';

const dialecto = new PgDialect();

/** Ejecutor que no toca la base: guarda cada sentencia y responde lo que se le diga. */
const ejecutorFalso = (respuesta: { rows?: unknown[]; rowCount?: number | null }) => {
  const sentencias: { sql: string; params: unknown[] }[] = [];
  const ejecutor: EjecutorIdentidad = {
    ejecutar: (contexto, trabajo) => {
      expect(contexto).toEqual({ cuentaId: null, empresaId: null });
      const tx = {
        execute: (consulta: SQL) => {
          sentencias.push(dialecto.sqlToQuery(consulta));
          return Promise.resolve({ rows: [], ...respuesta });
        },
      };
      return trabajo(tx as never);
    },
  };
  return { ejecutor, sentencias };
};

describe('TopesPg', () => {
  it('cuenta con un upsert atómico cuya clave no lleva el correo en claro', async () => {
    const { ejecutor, sentencias } = ejecutorFalso({ rows: [{ intentos: 4 }] });
    expect(await new TopesPg(ejecutor).contar('ana@hotel.co', new Date())).toBe(4);
    expect(sentencias[0]?.sql).toMatch(/ON CONFLICT \(clave\) DO UPDATE/);
    const clave = sentencias[0]?.params[0] as Buffer;
    expect(clave).toHaveLength(32);
    expect(clave.toString('utf8')).not.toContain('ana@hotel.co');
  });

  it('sin fila devuelta cuenta 1 y descontar nunca baja de 1', async () => {
    const { ejecutor, sentencias } = ejecutorFalso({ rows: [] });
    const topes = new TopesPg(ejecutor);
    expect(await topes.contar('ana@hotel.co', new Date())).toBe(1);
    await topes.descontar('ana@hotel.co');
    expect(sentencias[1]?.sql).toMatch(/intentos > 1/);
  });
});

describe('PurgaPg', () => {
  it('borra frenos y topes por lotes con SKIP LOCKED y cuenta las filas', async () => {
    const { ejecutor, sentencias } = ejecutorFalso({ rowCount: 7 });
    const purga = new PurgaPg(ejecutor);
    const antes = new Date('2026-12-15T12:00:00Z');
    expect(await purga.frenos(antes, 50)).toBe(7);
    expect(await purga.topes(antes, 50)).toBe(7);
    for (const s of sentencias) {
      expect(s.sql).toMatch(/LIMIT \$\d+ FOR UPDATE SKIP LOCKED/);
      expect(s.params).toEqual(expect.arrayContaining([antes.toISOString(), 50]));
    }
  });

  it('sin rowCount cuenta 0; sesiones e invitaciones van por funciones de gesthor_identidad', async () => {
    const vacio = ejecutorFalso({ rowCount: null });
    expect(await new PurgaPg(vacio.ejecutor).frenos(new Date(), 1)).toBe(0);
    const { ejecutor, sentencias } = ejecutorFalso({ rows: [{ cantidad: '3' }] });
    expect(await new PurgaPg(ejecutor).sesiones(100)).toBe(3);
    expect(await new PurgaPg(ejecutor).invitaciones(100)).toBe(3);
    expect(sentencias[0]?.sql).toMatch(/plataforma\.purgar_sesiones/);
    expect(sentencias[1]?.sql).toMatch(/plataforma\.purgar_invitaciones/);
    expect(await new PurgaPg(ejecutorFalso({ rows: [] }).ejecutor).sesiones(1)).toBe(0);
  });
});

describe('PurgaPeriodica', () => {
  it('arranca y se detiene con la aplicación; sin conexión de sesión no hace nada', async () => {
    const ejecutar = vi.fn(() => Promise.resolve(0));
    const periodica = new PurgaPeriodica({ ejecutar } as unknown as PurgarAcceso);
    periodica.onApplicationBootstrap();
    await vi.waitFor(() => expect(ejecutar).toHaveBeenCalledTimes(1));
    await periodica.onApplicationShutdown();
    const sinBase = new PurgaPeriodica(null);
    sinBase.onApplicationBootstrap();
    await sinBase.onApplicationShutdown();
  });
});

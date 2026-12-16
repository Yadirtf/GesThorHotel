import { describe, expect, it, vi } from 'vitest';
import type { EjecutorIdentidad } from '../../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import { PurgarInvitaciones } from '../../../src/modulos/empresas/aplicacion/purgar-invitaciones';
import { RETENCION_VENCIDA_MS, retiraEn } from '../../../src/modulos/empresas/dominio/invitacion';
import { PurgaInvitacionesPeriodica } from '../../../src/modulos/empresas/infraestructura/purga-invitaciones-periodica';
import { PurgaInvitacionesPg } from '../../../src/modulos/empresas/infraestructura/purga-invitaciones-pg';

const AHORA = new Date('2026-12-16T12:00:00Z');

describe('retiro de invitaciones vencidas (#170)', () => {
  it('se retira 30 días después de vencer', () => {
    expect(RETENCION_VENCIDA_MS).toBe(30 * 24 * 60 * 60 * 1000);
    expect(retiraEn(AHORA).toISOString()).toBe('2027-01-15T12:00:00.000Z');
  });

  it('pide retirar las vencidas antes de hace 30 días, con su lote', async () => {
    const retirarVencidas = vi.fn(() => Promise.resolve(4));
    const purgar = new PurgarInvitaciones({ retirarVencidas }, { ahora: () => AHORA }, 25);
    expect(await purgar.ejecutar()).toBe(4);
    expect(retirarVencidas).toHaveBeenCalledWith(new Date('2026-11-16T12:00:00Z'), 25);
  });

  it('llama a la función sin contexto de empresa y cuenta lo retirado', async () => {
    const llamadas: { contexto: unknown; sql: string }[] = [];
    const ejecutor = (filas: unknown[]): EjecutorIdentidad => ({
      ejecutar: (contexto, trabajo) =>
        trabajo({
          execute: (consulta: { queryChunks: unknown[] }) => {
            llamadas.push({ contexto, sql: JSON.stringify(consulta.queryChunks) });
            return Promise.resolve({ rows: filas });
          },
        } as never),
    });
    const fecha = new Date('2026-11-16T12:00:00Z');
    expect(
      await new PurgaInvitacionesPg(ejecutor([{ retiradas: '3' }])).retirarVencidas(fecha, 9),
    ).toBe(3);
    expect(await new PurgaInvitacionesPg(ejecutor([])).retirarVencidas(fecha, 9)).toBe(0);
    expect(llamadas[0]?.contexto).toEqual({ cuentaId: null, empresaId: null });
    expect(llamadas[0]?.sql).toMatch(/plataforma\.purgar_invitaciones/);
  });

  it('el bucle arranca y se detiene con la aplicación; sin base no hace nada', async () => {
    const ejecutar = vi.fn(() => Promise.resolve(0));
    const periodica = new PurgaInvitacionesPeriodica({ ejecutar } as unknown as PurgarInvitaciones);
    periodica.onApplicationBootstrap();
    await vi.waitFor(() => {
      expect(ejecutar).toHaveBeenCalled();
    });
    await periodica.onApplicationShutdown();
    const sinBase = new PurgaInvitacionesPeriodica(null);
    sinBase.onApplicationBootstrap();
    await expect(sinBase.onApplicationShutdown()).resolves.toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { NombresInventarioPg } from '../../src/modulos/habitaciones/infraestructura/nombres-inventario-pg';
import { hotelNuevo, s, tipoNuevo, tipos } from './apoyo-habitaciones';

/** Los nombres con los que se cuenta el registro de actividad (#67). */
describe('los nombres del inventario', () => {
  const inventario = new NombresInventarioPg({
    ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(s.app, ctx, trabajo),
  });

  it('se leen aunque la sede ya no esté entre las del dueño, y nunca los de otra empresa', async () => {
    const [h, otra] = [await hotelNuevo(), await hotelNuevo()];
    const [propio, ajeno] = [tipoNuevo(), tipoNuevo()];
    await tipos.crear(h.centro, propio);
    await tipos.crear(otra.centro, ajeno);
    const contexto = { ...contextoDe(h.centro), sedesPermitidas: [] };
    const nombres = await inventario.leer(contexto, [
      h.centro.acceso.sedeActivaId,
      otra.centro.acceso.sedeActivaId,
    ]);
    expect(nombres.get(propio.tipoId)).toBe(propio.nombre);
    expect(nombres.has(ajeno.tipoId)).toBe(false);
  });
});

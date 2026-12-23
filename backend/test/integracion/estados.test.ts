import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { permisosDe } from '../../src/compartido/dominio/permisos';
import { CambiarEstadoDelDia } from '../../src/modulos/habitaciones/aplicacion/cambiar-estado-del-dia';
import { ConsultarEstados } from '../../src/modulos/habitaciones/aplicacion/consultar-estados';
import type { EstadoDelDia } from '../../src/modulos/habitaciones/dominio/estado-del-dia';
import { EstadosDelDiaPg } from '../../src/modulos/habitaciones/infraestructura/estados-del-dia-pg';
import { codigo, habitaciones, s } from './apoyo-habitaciones';
import { crear, ejecutor, hotel, libres, pedido, tipoCon } from './apoyo-reservas';

/** El estado del día (#81) sobre la base real: gesthor_app con RLS y el candado de la habitación. */
const estados = new EstadosDelDiaPg(ejecutor);
const caso = new CambiarEstadoDelDia(estados, { ahora: () => new Date() });
const consultar = new ConsultarEstados(estados);
const conTodo = (quien: Solicitante): Solicitante => ({
  ...quien,
  acceso: { ...quien.acceso, permisos: permisosDe('dueno') },
});
const marcar = async (
  id: string,
  estado: EstadoDelDia,
  estadoVisto: EstadoDelDia,
  en = hotel.centro,
) => codigo(await caso.ejecutar(conTodo(en), id, { estado, estadoVisto }));
const estadoDe = async (id: string, en = hotel.centro) =>
  (await consultar.ejecutar(en)).habitaciones.find((h) => h.habitacionId === id)?.estado;
const hechos = async (id: string) => {
  const { rows } = await s.admin.pool.query<{ carga: unknown }>(
    `SELECT carga FROM auditoria WHERE tipo = 'habitaciones.estado-cambiado' AND carga->>'habitacionId' = $1`,
    [id],
  );
  return rows.length;
};

describe('estado del día en PostgreSQL', () => {
  it('se marca, se registra y no se ve ni se cambia desde otra sede', async () => {
    const { ids } = await tipoCon(1);
    const id = ids[0]!;
    expect(await estadoDe(id)).toBe('sucia');
    expect(await marcar(id, 'limpia', 'sucia')).toBe('ok');
    expect(await marcar(id, 'limpia', 'sucia')).toBe('ok');
    expect(await marcar(id, 'inspeccionada', 'sucia')).toBe('habitacion.estado_cambio');
    expect(await estadoDe(id)).toBe('limpia');
    expect(await hechos(id)).toBe(1);
    expect(await estadoDe(id, hotel.playa)).toBeUndefined();
    expect(await marcar(id, 'sucia', 'limpia', hotel.playa)).toBe('habitacion.no_encontrada');
  });

  it('dos a la vez sobre una sin marcar: una queda y la otra se entera', async () => {
    const { ids } = await tipoCon(1);
    const r = await Promise.all([
      marcar(ids[0]!, 'limpia', 'sucia'),
      marcar(ids[0]!, 'fuera-de-servicio', 'sucia'),
    ]);
    expect(r.sort()).toEqual(['habitacion.estado_cambio', 'ok']);
    expect(await hechos(ids[0]!)).toBe(1);
  });

  it('si el evento no se puede guardar, el estado tampoco queda', async () => {
    const { ids } = await tipoCon(1);
    const roto = new CambiarEstadoDelDia(estados, { ahora: () => new Date(Number.NaN) });
    const cambio = { estado: 'limpia', estadoVisto: 'sucia' } as const;
    await expect(roto.ejecutar(conTodo(hotel.centro), ids[0]!, cambio)).rejects.toThrow();
    expect(await estadoDe(ids[0]!)).toBe('sucia');
  });

  it('reactivarla la deja sucia, salvo que esté fuera de servicio; eliminarla borra su estado', async () => {
    const { ids } = await tipoCon(2);
    const [limpia, danada] = ids as [string, string];
    await marcar(limpia, 'limpia', 'sucia');
    await marcar(danada, 'fuera-de-servicio', 'sucia');
    for (const id of ids) {
      await habitaciones.cambiarEstado(hotel.centro, id, 'inactiva');
      expect(await marcar(id, 'sucia', 'limpia')).toBe('habitacion.inactiva');
      await habitaciones.cambiarEstado(hotel.centro, id, 'activa');
    }
    expect([await estadoDe(limpia), await estadoDe(danada)]).toEqual([
      'sucia',
      'fuera-de-servicio',
    ]);
    expect(codigo(await habitaciones.eliminar(hotel.centro, danada))).toBe('ok');
    const { rows } = await s.admin.pool.query(
      'SELECT 1 FROM estados_habitacion WHERE habitacion_id = $1',
      [danada],
    );
    expect(rows).toEqual([]);
  });

  it('fuera de servicio no se vende hoy; desde mañana sí', async () => {
    const { tipoId, ids } = await tipoCon(1);
    await marcar(ids[0]!, 'fuera-de-servicio', 'sucia');
    expect([await libres(tipoId, 0, 1), await libres(tipoId, 1, 2)]).toEqual([0, 1]);
    const hoy = await crear.ejecutar(hotel.centro, pedido(tipoId, 0, 1));
    expect(codigo(hoy)).toBe('disponibilidad.agotada');
    expect(codigo(await crear.ejecutar(hotel.centro, pedido(tipoId, 1, 2)))).toBe('ok');
  });

  it('para mañana se vende de última', async () => {
    const { tipoId, ids } = await tipoCon(2);
    await marcar(ids[0]!, 'fuera-de-servicio', 'sucia');
    const vendida = async () => {
      const p = pedido(tipoId, 1, 2);
      expect(codigo(await crear.ejecutar(hotel.centro, p))).toBe('ok');
      const { rows } = await s.admin.pool.query<{ id: string }>(
        'SELECT habitacion_id AS id FROM estadias WHERE reserva_id = $1',
        [p.reservaId],
      );
      return rows[0]?.id;
    };
    expect([await vendida(), await vendida()]).toEqual([ids[1], ids[0]]);
  });

  it('si la están sacando de servicio, la venta de hoy espera y ya no la ofrece', async () => {
    const { tipoId, ids } = await tipoCon(1);
    let venta: Promise<string | undefined> | undefined;
    const alMarcar = { estado: 'fuera-de-servicio', estadoVisto: 'sucia' } as const;
    const lento = new CambiarEstadoDelDia(
      {
        leer: (contexto) => estados.leer(contexto),
        cambiar: (contexto, id, trabajo) =>
          estados.cambiar(contexto, id, async (cambios, actual) => {
            const r = await trabajo(cambios, actual);
            // Ya está escrita y sin confirmar: la venta debe esperar aquí.
            venta = crear.ejecutar(hotel.centro, pedido(tipoId, 0, 1)).then(codigo);
            const pasado = new Promise((listo) => setTimeout(listo, 400, 'espera'));
            expect(await Promise.race([venta, pasado])).toBe('espera');
            return r;
          }),
      },
      { ahora: () => new Date() },
    );
    expect(codigo(await lento.ejecutar(conTodo(hotel.centro), ids[0]!, alMarcar))).toBe('ok');
    expect(await venta).toBe('disponibilidad.agotada');
  });
});

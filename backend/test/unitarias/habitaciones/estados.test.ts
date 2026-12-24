import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { permisosDe, type RolEfectivo, ROLES_SEDE } from '../../../src/compartido/dominio/permisos';
import { CambiarEstadoDelDia } from '../../../src/modulos/habitaciones/aplicacion/cambiar-estado-del-dia';
import { ConsultarEstados } from '../../../src/modulos/habitaciones/aplicacion/consultar-estados';
import { GestionarHabitaciones } from '../../../src/modulos/habitaciones/aplicacion/gestionar-habitaciones';
import {
  type EstadoDelDia,
  ESTADOS_DEL_DIA,
} from '../../../src/modulos/habitaciones/dominio/estado-del-dia';
import { estadosEnMemoria } from './estados-en-memoria';
import { habitacion, inventarioEnMemoria, piso, uuid } from './inventario-en-memoria';

const reloj = { ahora: () => new Date('2026-12-23T15:00:00Z') };
const con = (rol: RolEfectivo) =>
  ({
    empresaId: uuid(90),
    cuentaId: uuid(91),
    acceso: { sedeActivaId: uuid(92), sedes: [{ sedeId: uuid(92) }], permisos: permisosDe(rol) },
  }) as unknown as Solicitante;

function armar() {
  const memoria = estadosEnMemoria(
    [habitacion(10), habitacion(2, { pisoId: uuid(51) }), habitacion(3, { estado: 'inactiva' })],
    [piso(52, 'Piso 10'), piso(51, 'Piso 2')],
  );
  const caso = new CambiarEstadoDelDia(memoria.repositorio, reloj);
  const marcar = async (
    estado: EstadoDelDia,
    estadoVisto: EstadoDelDia,
    { rol = 'dueno', id = uuid(10) }: { rol?: RolEfectivo; id?: string } = {},
  ) => {
    const r = await caso.ejecutar(con(rol), id, { estado, estadoVisto });
    return r.ok ? 'ok' : r.error.codigo;
  };
  return { ...memoria, marcar, consultar: new ConsultarEstados(memoria.repositorio) };
}

describe('estado del día de una habitación', () => {
  it('el tablero trae las activas en orden, y sin marcar están sucias', async () => {
    const { consultar, estados } = armar();
    estados.set(uuid(2), 'inspeccionada');
    expect(await consultar.ejecutar(con('ama-de-llaves'))).toEqual({
      pisos: [piso(51, 'Piso 2'), piso(52, 'Piso 10')],
      habitaciones: [
        { habitacionId: uuid(2), numero: '2', pisoId: uuid(51), estado: 'inspeccionada' },
        { habitacionId: uuid(10), numero: '10', pisoId: null, estado: 'sucia' },
      ],
    });
  });

  it('pasa de cualquiera a cualquiera y registra de cuál a cuál', async () => {
    for (const desde of ESTADOS_DEL_DIA) {
      for (const hasta of ESTADOS_DEL_DIA) {
        const { marcar, estados, horas, eventos } = armar();
        estados.set(uuid(10), desde);
        horas.set(uuid(10), reloj.ahora());
        expect(await marcar(hasta, desde)).toBe('ok');
        expect(estados.get(uuid(10))).toBe(hasta);
        expect(eventos.map((e) => e.carga)).toEqual(
          desde === hasta
            ? []
            : [{ habitacionId: uuid(10), numero: '10', anterior: desde, nuevo: hasta }],
        );
      }
    }
  });

  it('si otra persona la cambió antes, no la pisa; si ya quedó igual, está bien', async () => {
    const { marcar, estados, eventos } = armar();
    estados.set(uuid(10), 'fuera-de-servicio');
    expect(await marcar('limpia', 'sucia')).toBe('habitacion.estado_cambio');
    expect(await marcar('fuera-de-servicio', 'sucia')).toBe('ok');
    expect(eventos).toEqual([]);
  });

  it('confirmar que sigue limpia deja dicho quién fue, una vez por día', async () => {
    const { marcar, estados, horas, eventos } = armar();
    estados.set(uuid(10), 'limpia');
    // A las 4 a. m. de hoy todavía era la noche de ayer.
    horas.set(uuid(10), new Date('2026-12-23T09:00:00Z'));
    // Un pedido atrasado, de cuando se veía sucia, no responde por ella.
    expect(await marcar('limpia', 'sucia')).toBe('ok');
    expect(eventos).toEqual([]);
    expect(await marcar('limpia', 'limpia')).toBe('ok');
    expect(eventos.map((e) => [e.tipo, e.carga])).toEqual([
      [
        'habitaciones.limpieza-confirmada',
        { habitacionId: uuid(10), numero: '10', estado: 'limpia' },
      ],
    ]);
    horas.set(uuid(10), new Date('2026-12-23T10:00:00Z'));
    expect(await marcar('limpia', 'limpia')).toBe('ok');
    expect(eventos).toHaveLength(1);
  });

  it('una inactiva o que no existe no se marca', async () => {
    const { marcar } = armar();
    expect(await marcar('limpia', 'sucia', { id: uuid(3) })).toBe('habitacion.inactiva');
    expect(await marcar('limpia', 'sucia', { id: uuid(4) })).toBe('habitacion.no_encontrada');
  });

  it('cada rol deja solo los estados que le tocan', async () => {
    const puede: Record<string, EstadoDelDia[]> = {};
    for (const rol of ROLES_SEDE) {
      puede[rol] = [];
      for (const estado of ESTADOS_DEL_DIA) {
        const { marcar } = armar();
        if ((await marcar(estado, 'sucia', { rol })) === 'ok') puede[rol].push(estado);
      }
    }
    expect(puede).toEqual({
      administrador: [...ESTADOS_DEL_DIA],
      recepcion: ['sucia', 'limpia', 'fuera-de-servicio'],
      'ama-de-llaves': [...ESTADOS_DEL_DIA],
      camarera: [],
      mantenimiento: ['sucia', 'fuera-de-servicio'],
      contador: [],
    });
  });

  it('al reactivarla vuelve a estar sucia; al desactivarla no cambia', async () => {
    const memoria = inventarioEnMemoria({ habitaciones: [habitacion(10)] });
    const caso = new GestionarHabitaciones(memoria.repositorio, reloj);
    await caso.cambiarEstado(con('dueno'), uuid(10), 'inactiva');
    expect(memoria.olvidadas).toEqual([]);
    await caso.cambiarEstado(con('dueno'), uuid(10), 'activa');
    expect(memoria.olvidadas).toEqual([uuid(10)]);
  });
});

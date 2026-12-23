import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { EventoPublicado } from '../../../src/compartido/aplicacion/puertos/eventos';
import { ConsultarImportacion } from '../../../src/modulos/habitaciones/aplicacion/consultar-importacion';
import { ProcesarImportacion } from '../../../src/modulos/habitaciones/aplicacion/procesar-importacion';
import { SolicitarImportacion } from '../../../src/modulos/habitaciones/aplicacion/solicitar-importacion';
import { manejadorImportaciones } from '../../../src/modulos/habitaciones/infraestructura/manejador-importaciones';
import { errorImportacion } from '../../../src/modulos/habitaciones/dominio/errores-importacion';
import { importacionesEnMemoria } from './importaciones-en-memoria';
import { inventarioEnMemoria, tipo, uuid } from './inventario-en-memoria';

/** La vida de una carga desde Excel (#78): pedirla, procesarla en la cola y ver cómo va. */
const quien = {
  cuentaId: uuid(900),
  empresaId: uuid(901),
  acceso: { sedeActivaId: uuid(902), sedes: [{ sedeId: uuid(902) }] },
} as unknown as Solicitante;
const INICIO = new Date('2026-12-23T12:00:00Z').getTime();
const MIN = 60_000;
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);

let ahora = INICIO;
let n = 5000;
let m: ReturnType<typeof inventarioEnMemoria>;
let cargas: ReturnType<typeof importacionesEnMemoria>;
let solicitar: SolicitarImportacion;
let consultar: ConsultarImportacion;
const alertas: string[] = [];
const reportador = {
  reportarError: () => undefined,
  reportarAlerta: (mensaje: string) => void alertas.push(mensaje),
};
let procesar: (id: string) => Promise<void>;
beforeEach(() => {
  ahora = INICIO;
  alertas.length = 0;
  const reloj = { ahora: () => new Date(ahora) };
  m = inventarioEnMemoria({ tipos: [tipo(1, { nombre: 'Doble' })] });
  cargas = importacionesEnMemoria(m);
  solicitar = new SolicitarImportacion(cargas.repositorio, reloj, () => uuid(n++), reportador);
  consultar = new ConsultarImportacion(cargas.repositorio, reloj);
  const manejador = manejadorImportaciones(
    new ProcesarImportacion(cargas.repositorio, reloj, () => uuid(n++), reportador),
  );
  procesar = (importacionId) =>
    manejador.manejar({
      empresaId: uuid(901),
      sedeId: uuid(902),
      usuarioId: uuid(900),
      carga: { importacionId },
    } as EventoPublicado);
});
const filas = (...numeros: string[]) =>
  numeros.map((numero) => ({ numero, tipo: 'Doble', piso: 'Piso 1' }));
const pedir = (id: number, ...numeros: string[]) =>
  solicitar.ejecutar(quien, { importacionId: uuid(id), filas: filas(...numeros) });
const estado = async (id: number) => {
  const r = await consultar.ejecutar(quien, uuid(id));
  return r.ok ? r.valor : r.error;
};

describe('carga de habitaciones desde Excel', () => {
  it('queda pendiente, la cola la crea y entregarla dos veces no repite nada', async () => {
    const pedida = await pedir(1, '101', '102');
    expect(pedida.ok && pedida.valor).toMatchObject({ estado: 'pendiente', cuantas: 2 });
    expect(m.actual().habitaciones).toEqual([]);
    await procesar(uuid(1));
    await procesar(uuid(1));
    expect(await estado(1)).toMatchObject({ estado: 'lista', creadas: 2, fallos: [] });
    expect(m.actual().habitaciones.map((h) => h.numero)).toEqual(['101', '102']);
    expect(m.tipos()).toEqual(['habitaciones.importacion-solicitada', 'habitaciones.importadas']);
    expect(m.eventos[1]?.carga).toEqual({ importacionId: uuid(1), creadas: 2, pisosCreados: 1 });
  });

  it('repetir la petición responde como va, aunque ya haya terminado; con otras filas, no', async () => {
    await pedir(1, '101');
    expect(codigo(await pedir(1, '101'))).toBe('ok');
    await procesar(uuid(1));
    const repetida = await pedir(1, '101');
    expect(repetida.ok && repetida.valor.estado).toBe('lista');
    expect(codigo(await pedir(1, '102'))).toBe('importacion.id_en_uso');
    expect(m.tipos()).toHaveLength(2);
  });

  it('con filas malas o sin nada nuevo no guarda ni publica nada', async () => {
    const mala = await pedir(1, '10/1');
    expect(codigo(mala)).toBe('importacion.filas_invalidas');
    expect(!mala.ok && mala.error.fallos).toHaveLength(1);
    await pedir(2, '101');
    await procesar(uuid(2));
    expect(codigo(await pedir(3, '101'))).toBe('importacion.nada_por_crear');
    expect([...cargas.guardadas.keys()]).toEqual([uuid(2)]);
  });

  it('una a la vez; a los 2 minutos otra la reemplaza y la vieja ya no se procesa', async () => {
    await pedir(1, '101');
    ahora = INICIO + 2 * MIN - 1;
    expect(codigo(await pedir(2, '102'))).toBe('importacion.en_curso');
    ahora = INICIO + 2 * MIN;
    expect(codigo(await pedir(2, '102'))).toBe('ok');
    await procesar(uuid(1));
    await procesar(uuid(2));
    expect(await estado(1)).toMatchObject({
      estado: 'fallida',
      fallos: [{ codigo: 'importacion.vencida' }],
    });
    expect(alertas).toEqual(['Una carga de habitaciones se demoró y se reemplazó']);
    expect(m.actual().habitaciones.map((h) => h.numero)).toEqual(['102']);
  });

  it('a la hora ya no se crea: se ve fallida antes de que llegue la cola, y después también', async () => {
    await pedir(1, '101');
    ahora = INICIO + 60 * MIN - 1;
    expect(await estado(1)).toMatchObject({ estado: 'pendiente' });
    ahora = INICIO + 60 * MIN;
    expect(await estado(1)).toMatchObject({ estado: 'fallida' });
    await procesar(uuid(1));
    expect(cargas.guardadas.get(uuid(1))?.estado).toBe('fallida');
    expect(alertas).toEqual(['Una carga de habitaciones no se pudo crear']);
    expect(m.actual().habitaciones).toEqual([]);
  });

  it('si mientras tanto cambió el inventario: lo ya creado se omite y un tipo que no está la deja fallida', async () => {
    await pedir(1, '101', '102');
    await m.repositorio.cambiar({} as never, async (c) => {
      await c.crearHabitaciones([
        {
          habitacionId: uuid(7),
          numero: '101',
          tipoId: uuid(1),
          pisoId: null,
          estado: 'activa',
        },
      ]);
      return { ok: true, valor: undefined };
    });
    await procesar(uuid(1));
    expect(await estado(1)).toMatchObject({ estado: 'lista', cuantas: 2, creadas: 1 });
    await pedir(2, '103');
    await m.repositorio.cambiar({} as never, async (c) => {
      await c.eliminarTipo(uuid(1));
      return { ok: true, valor: undefined };
    });
    await procesar(uuid(2));
    expect(await estado(2)).toMatchObject({
      estado: 'fallida',
      fallos: [{ fila: 0, campo: 'tipo', codigo: 'importacion.tipo_desconocido', valor: 'Doble' }],
    });
    expect(m.actual().habitaciones).toHaveLength(2);
  });

  it('la última es la de las últimas 24 horas, y las terminadas se retiran a los 30 días', async () => {
    expect(await consultar.ultima(quien)).toBeNull();
    await pedir(1, '101');
    await procesar(uuid(1));
    expect((await consultar.ultima(quien))?.importacionId).toBe(uuid(1));
    ahora = INICIO + 24 * 60 * MIN + 1;
    expect(await consultar.ultima(quien)).toBeNull();
    ahora = INICIO + 30 * 24 * 60 * MIN + 1;
    await pedir(2, '102');
    expect(await estado(1)).toMatchObject({ codigo: 'importacion.no_encontrada' });
  });

  it('un choque de nombres que solo ve la base la deja fallida con su motivo, sin reintentar', async () => {
    await pedir(1, '101');
    const { cambiar } = cargas.repositorio;
    const choque = errorImportacion('importacion.inventario_choca');
    vi.spyOn(cargas.repositorio, 'cambiar')
      .mockResolvedValueOnce({ ok: false, error: choque })
      .mockImplementation(cambiar);
    await procesar(uuid(1));
    expect(await estado(1)).toMatchObject({
      estado: 'fallida',
      fallos: [{ codigo: 'importacion.nombres_parecidos' }],
    });
    expect(alertas).toHaveLength(1);
  });

  it('un evento con otra carga no ejecuta nada', async () => {
    expect(() => procesar('no-es-uuid')).toThrow();
    await procesar(uuid(99));
    expect(m.eventos).toEqual([]);
  });
});

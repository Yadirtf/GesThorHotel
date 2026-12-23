import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EntregarEvento } from '../../src/aplicacion/entregar-evento.js';
import {
  type EventoGuardado,
  GUARDA_MS,
  PLAZO_MS,
  type RespuestaEntrega,
} from '../../src/dominio/entrega.js';

const EVENTO = { transaccionId: 'tx-1', crudo: '{}' };
const INICIO = 1_800_000_000_000;

/** Un buzón con reloj y alarma de mentira: `sonar` adelanta el reloj hasta la alarma puesta. */
function armar() {
  const estado = {
    ahora: INICIO,
    guardado: null as EventoGuardado | null,
    alarma: null as number | null,
    respuesta: 'sin-respuesta' as RespuestaEntrega,
  };
  const fallan = new Set<string>();
  const escribir = (cual: string, hacer: () => void): Promise<void> => {
    if (fallan.has(cual)) return Promise.reject(new Error('almacén caído'));
    hacer();
    return Promise.resolve();
  };
  const avisar = vi.fn(() => Promise.resolve(estado.respuesta));
  const avisos = { entregado: vi.fn(), abandonado: vi.fn() };
  const entrega = new EntregarEvento(
    {
      leer: () => Promise.resolve(estado.guardado),
      guardar: (e) => escribir('guardar', () => (estado.guardado = e)),
      despertarEn: (m) => escribir('despertarEn', () => (estado.alarma = m)),
      borrar: () => Promise.resolve(void ((estado.guardado = null), (estado.alarma = null))),
    },
    { avisar },
    avisos,
    () => estado.ahora,
  );
  const sonar = async () => {
    estado.ahora = Math.max(estado.ahora, estado.alarma ?? estado.ahora);
    estado.alarma = null;
    await entrega.despertar();
  };
  return { estado, fallan, avisar, avisos, entrega, sonar };
}
let t: ReturnType<typeof armar>;
beforeEach(() => {
  t = armar();
});

describe('la vida de un evento', () => {
  it('se guarda una vez y se entrega enseguida', async () => {
    expect(await t.entrega.recibir(EVENTO)).toBe('recibido');
    expect(await t.entrega.recibir({ ...EVENTO, crudo: 'otro' })).toBe('repetido');
    expect(t.estado).toMatchObject({ alarma: INICIO, guardado: { crudo: '{}' } });
    t.estado.respuesta = 'atendido';
    await t.sonar();
    expect(t.avisar).toHaveBeenCalledExactlyOnceWith('tx-1');
    expect(t.estado.alarma).toBe(INICIO + GUARDA_MS);
  });

  it('si falla al guardarlo, el reenvío de Wompi entra limpio y se entrega', async () => {
    t.fallan.add('guardar');
    await expect(t.entrega.recibir(EVENTO)).rejects.toThrow();
    await t.sonar();
    expect(t.avisar).not.toHaveBeenCalled();
    t.fallan.clear();
    t.fallan.add('despertarEn');
    await expect(t.entrega.recibir(EVENTO)).rejects.toThrow();
    t.fallan.clear();
    expect(await t.entrega.recibir(EVENTO)).toBe('recibido');
    await t.sonar();
    expect(t.avisar).toHaveBeenCalledOnce();
  });

  it('repetido después de entregado no se vuelve a entregar', async () => {
    t.estado.respuesta = 'atendido';
    await t.entrega.recibir(EVENTO);
    await t.sonar();
    expect(await t.entrega.recibir(EVENTO)).toBe('repetido');
    expect(t.estado.alarma).toBe(INICIO + GUARDA_MS);
  });

  it('insiste hasta que el núcleo conteste y anota cada intento', async () => {
    await t.entrega.recibir(EVENTO);
    await t.sonar();
    expect(t.estado.alarma).toBe(INICIO + 60_000);
    await t.sonar();
    t.estado.respuesta = 'atendido';
    await t.sonar();
    expect(t.estado.guardado?.intentos.map((i) => i.respuesta)).toEqual([
      'sin-respuesta',
      'sin-respuesta',
      'atendido',
    ]);
    expect(t.avisos.entregado).toHaveBeenLastCalledWith('tx-1', 'atendido', 3);
  });

  it('una referencia desconocida no se repite', async () => {
    t.estado.respuesta = 'desconocido';
    await t.entrega.recibir(EVENTO);
    await t.sonar();
    expect(t.estado.alarma).toBe(INICIO + GUARDA_MS);
  });

  it('a los tres días deja de insistir, avisa una vez y a los 30 días se borra', async () => {
    await t.entrega.recibir(EVENTO);
    for (let i = 0; i < 100 && t.estado.guardado; i++) await t.sonar();
    const llamadas = t.avisar.mock.calls.length;
    expect(llamadas).toBeGreaterThan(10);
    expect(llamadas).toBeLessThan(25);
    expect(t.avisos.abandonado).toHaveBeenCalledExactlyOnceWith('tx-1', llamadas);
    expect(t.estado).toMatchObject({ ahora: INICIO + GUARDA_MS, guardado: null, alarma: null });
  });

  it('si el proceso muere mientras avisa, la alarma siguiente ya estaba puesta', async () => {
    await t.entrega.recibir(EVENTO);
    t.avisar.mockRejectedValueOnce(new Error('se cayó'));
    await expect(t.sonar()).rejects.toThrow();
    expect(t.estado.alarma).toBe(INICIO + 60_000);
  });

  it('una alarma tardía después del plazo intenta una vez si nunca se intentó', async () => {
    await t.entrega.recibir(EVENTO);
    t.estado.ahora = INICIO + PLAZO_MS + 1;
    await t.sonar();
    await t.sonar();
    expect(t.avisar).toHaveBeenCalledOnce();
    expect(t.avisos.abandonado).toHaveBeenCalledOnce();
  });

  it('sin nada guardado o ya entregado, la alarma no llama al núcleo', async () => {
    await t.entrega.despertar();
    t.estado.guardado = {
      ...EVENTO,
      recibidoEn: INICIO,
      intentos: [{ en: INICIO, respuesta: 'atendido' }],
    };
    await t.entrega.despertar();
    expect(t.avisar).not.toHaveBeenCalled();
    expect(t.estado.alarma).toBe(INICIO + GUARDA_MS);
  });
});

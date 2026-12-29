import { describe, expect, it } from 'vitest';

import { conMarcas, contarHabitaciones, encolar, type Marca, rechazar, vigentes } from './marcas';
import type { TareaPropia } from './reparto';

const QUIEN = { sedeId: 's1', miembroId: 'm1' };
const TAREA: TareaPropia = {
  ...{ habitacionId: 'h101', numero: '101', pisoId: null, estado: 'sucia' },
  ...{ situacion: null, yaSalio: false, cambioId: 'visto' },
};
const FECHA = '2026-12-23';
const marca = (id: string, extra: Partial<Marca> = {}): Marca => ({
  ...{ ...QUIEN, id, orden: 1, habitacionId: 'h101', numero: '101', nuevo: 'limpia' },
  ...{ sobre: 'visto', fecha: FECHA, intentada: false, rechazo: null },
  ...extra,
});
const nueva = (nuevo: Marca['nuevo']) => ({ ...QUIEN, tarea: TAREA, nuevo, fecha: FECHA });
const CON = { id: 'z', ahora: 5 };

describe('encolar', () => {
  it('la primera se apoya en lo que se veía', () => {
    expect(encolar([], nueva('limpia'), CON)).toEqual({
      quitar: [],
      poner: marca('z', { orden: 5 }),
    });
  });
  it('deshacer una que no ha salido la quita, y una que quizá llegó se corrige encima', () => {
    const previa = marca('a');
    expect(encolar([previa], nueva('sucia'), CON)).toEqual({ quitar: [previa], poner: null });
    const salio = marca('a', { intentada: true });
    expect(encolar([salio], nueva('sucia'), CON).poner).toMatchObject({ sobre: 'a', orden: 5 });
  });
  it('va detrás de las demás aunque el reloj se haya atrasado, y no toca las de otra persona', () => {
    const ajena = marca('b', { miembroId: 'm2', orden: 900 });
    const { quitar, poner } = encolar([ajena], nueva('sucia'), CON);
    expect(quitar).toEqual([]);
    expect(poner).toMatchObject({ orden: 901, sobre: 'visto' });
  });
  it('marcar de nuevo da por contado el rechazo anterior', () => {
    const contada = marca('a', { rechazo: 'cambio-otro' });
    const { quitar, poner } = encolar([contada], nueva('limpia'), CON);
    expect(quitar).toEqual([contada]);
    expect(poner?.sobre).toBe('visto');
  });
});

describe('rechazar', () => {
  it('arrastra lo que se apoyaba en ella y deja un solo aviso', () => {
    const [a, b, c] = [
      marca('a'),
      marca('b', { nuevo: 'sucia', sobre: 'a' }),
      marca('c', { sobre: 'b' }),
    ];
    const otra = marca('d', { habitacionId: 'h102' });
    expect(rechazar([a, b, c, otra], a, 'cambio-otro')).toEqual({
      quitar: [b, c],
      poner: { ...a, rechazo: 'cambio-otro' },
    });
  });
  it('si la había desmarcado, no hay nada que contar', () => {
    const [a, b] = [marca('a'), marca('b', { nuevo: 'sucia', sobre: 'a' })];
    expect(rechazar([a, b], a, 'otro-dia')).toEqual({ quitar: [a, b], poner: null });
  });
});

describe('lo que se ve', () => {
  const datos = { fecha: FECHA, pisos: [], tareas: [TAREA] };
  const estado = (marcas: readonly Marca[], de = datos) => conMarcas(de, marcas).tareas[0]?.estado;
  it('manda la última que falta por enviar, no la rechazada ni la de otro día', () => {
    expect(estado([marca('a')])).toBe('limpia');
    expect(estado([marca('a'), marca('b', { nuevo: 'sucia' })])).toBe('sucia');
    expect(estado([marca('a', { rechazo: 'cambio-otro' })])).toBe('sucia');
    expect(estado([marca('a', { fecha: '2026-12-22' })])).toBe('sucia');
  });
  it('lo que otra persona decidió después manda', () => {
    const cerrada = { ...datos, tareas: [{ ...TAREA, estado: 'fuera-de-servicio' as const }] };
    expect(estado([marca('a')], cerrada)).toBe('fuera-de-servicio');
  });
  it('marcada y deshecha es una sola habitación', () => {
    expect(contarHabitaciones([marca('a'), marca('b', { nuevo: 'sucia' })])).toBe(1);
  });
  it('a los tres días se olvidan', () => {
    const dia = 86_400_000;
    expect(vigentes([marca('a'), marca('b', { orden: 2 * dia })], 3 * dia + 1)).toHaveLength(1);
    expect(vigentes([marca('a', { orden: 2 * dia })], 0)).toHaveLength(0);
  });
});

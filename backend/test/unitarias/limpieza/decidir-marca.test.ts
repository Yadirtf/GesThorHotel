import { describe, expect, it } from 'vitest';
import {
  decidirMarca,
  esDeOtroDia,
  type Marca,
  type MarcaGuardada,
  yaSeAplico,
} from '../../../src/modulos/limpieza/dominio/decidir-marca';
import type { HabitacionPorRepartir } from '../../../src/modulos/limpieza/dominio/reparto';

const marca = (otros: Partial<MarcaGuardada> = {}): MarcaGuardada => ({
  ...{ estado: 'limpia', operacionId: 'op', sobre: 'visto', fecha: '2026-12-29' },
  ...otros,
});
const con = (
  estado: HabitacionPorRepartir['estado'],
  cambioId: string | null,
  pedida: Marca = marca(),
) => {
  const r = decidirMarca({ estado, cambioId }, pedida);
  return r.ok ? r.valor : r.error.codigo;
};
const CAMBIO = 'limpieza.estado_cambio';

describe('una marca hecha sin señal', () => {
  it('vale si nadie tocó la habitación desde que se vio', () => {
    expect(con('sucia', 'visto')).toBe('guardar');
    expect(con('sucia', null, marca({ sobre: null }))).toBe('guardar');
    expect(con('limpia', 'visto', marca({ estado: 'sucia' }))).toBe('guardar');
  });

  it('no vale si se usó después, aunque siga sucia', () => {
    expect(con('sucia', 'otro')).toBe(CAMBIO);
    expect(con('sucia', 'otro', marca({ sobre: null }))).toBe(CAMBIO);
  });

  it('repetirla, o que ya esté limpia o inspeccionada, no escribe nada', () => {
    expect(con('limpia', 'op')).toBe('ya-esta');
    expect(con('limpia', 'otro')).toBe('ya-esta');
    expect(con('inspeccionada', 'otro')).toBe('ya-esta');
    expect(yaSeAplico({ estado: 'limpia', cambioId: 'op' }, marca())).toBe(true);
    expect(yaSeAplico({ estado: 'limpia', cambioId: 'otro' }, marca())).toBe(false);
  });

  it('el mismo id con otro estado no se da por hecho', () => {
    const otra = marca({ estado: 'sucia' });
    expect(yaSeAplico({ estado: 'limpia', cambioId: 'op' }, otra)).toBe(false);
    expect(con('limpia', 'op', otra)).toBe(CAMBIO);
  });

  it('no saca de servicio ni de inspeccionada, aunque se haya visto ese cambio', () => {
    expect(con('fuera-de-servicio', 'visto')).toBe(CAMBIO);
    expect(con('fuera-de-servicio', 'visto', marca({ estado: 'sucia' }))).toBe(CAMBIO);
    expect(con('inspeccionada', 'visto', marca({ estado: 'sucia' }))).toBe(CAMBIO);
  });

  it('deshacer no pisa lo que marcó otra persona', () => {
    const deshacer = marca({ estado: 'sucia', operacionId: 'op2', sobre: 'op' });
    expect(con('limpia', 'op', deshacer)).toBe('guardar');
    expect(con('limpia', 'otro', deshacer)).toBe(CAMBIO);
  });

  it('solo sirve el día en que se hizo', () => {
    expect(esDeOtroDia(marca(), '2026-12-29')).toBe(false);
    expect(esDeOtroDia(marca(), '2026-12-30')).toBe(true);
    expect(esDeOtroDia({ estado: 'limpia', estadoVisto: 'sucia' }, '2026-12-30')).toBe(false);
  });
});

it('con señal se compara el estado que se veía', () => {
  const ya = { estado: 'limpia', estadoVisto: 'sucia' } as const;
  expect(con('sucia', 'x', ya)).toBe('guardar');
  expect(con('limpia', 'x', ya)).toBe('ya-esta');
  expect(con('inspeccionada', 'x', ya)).toBe(CAMBIO);
});

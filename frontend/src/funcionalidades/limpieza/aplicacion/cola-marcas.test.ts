import { describe, expect, it } from 'vitest';

import { celular, numeros, preparar } from './apoyo-cola';

describe('cola de marcas (#104)', () => {
  it('salen una por una, en el orden en que se marcaron, y se quitan del celular', async () => {
    const { cola, mandadas, marcar, enviar, guardadas } = preparar();
    for (const n of ['103', '101', '102']) await marcar(n);
    expect(guardadas.size).toBe(3);
    await enviar();
    expect(numeros(mandadas)).toEqual(['103', '101', '102']);
    expect(guardadas.size).toBe(0);
    expect(cola.ver()).toMatchObject({ marcas: [], enviando: false, corte: null, llegaron: [] });
  });

  it('sin señal se detiene en la primera; al volver salen todas con el mismo id y se cuenta', async () => {
    let senal = false;
    const { cola, mandadas, marcar, enviar } = preparar(() => (senal ? null : 'sin-conexion'));
    await marcar('101');
    await marcar('102');
    await enviar();
    expect(numeros(mandadas)).toEqual(['101']);
    expect(cola.ver()).toMatchObject({ corte: 'sin-conexion' });
    senal = true;
    await enviar();
    expect(numeros(mandadas)).toEqual(['101', '101', '102']);
    expect(mandadas[0]?.id).toBe(mandadas[1]?.id);
    expect(cola.ver()).toMatchObject({ corte: null, marcas: [] });
    expect(numeros(cola.ver().llegaron)).toEqual(['101', '102']);
  });

  it('una que falla sola no detiene a las demás; dos seguidas sí', async () => {
    const sola = preparar((m) => (m.numero === '101' ? 'inesperado' : null));
    for (const n of ['101', '102', '103']) await sola.marcar(n);
    await sola.enviar();
    expect(numeros(sola.cola.ver().marcas)).toEqual(['101']);
    expect(sola.cola.ver().corte).toBe('servicio');
    const caido = preparar(() => 'inesperado');
    for (const n of ['101', '102', '103']) await caido.marcar(n);
    await caido.enviar();
    expect(numeros(caido.mandadas)).toEqual(['101', '102']);
  });

  it('deshacer antes de que salga no manda nada; después, manda la corrección sobre la primera', async () => {
    const { mandadas, marcar, enviar, guardadas } = preparar(() => 'sin-conexion');
    await marcar('101');
    await marcar('101', 'sucia');
    await enviar();
    expect(mandadas).toHaveLength(0);
    await marcar('101');
    await enviar();
    await marcar('101', 'sucia');
    const [primera, segunda] = [...guardadas.values()];
    expect(segunda).toMatchObject({ nuevo: 'sucia', sobre: primera?.id });
  });

  it('un rechazo se queda para contarlo, arrastra lo de esa habitación y siguen las demás', async () => {
    let senal = false;
    const { cola, marcar, enviar, mandadas } = preparar((m) =>
      senal ? (m.numero === '101' ? 'cambio-otro' : null) : 'sin-conexion',
    );
    await marcar('101');
    await enviar();
    await marcar('101', 'sucia');
    await marcar('101');
    await marcar('102');
    senal = true;
    await enviar();
    expect(numeros(mandadas)).toEqual(['101', '101', '102']);
    expect(cola.ver().marcas).toMatchObject([{ numero: '101', rechazo: 'cambio-otro' }]);
    await cola.entendido(cola.ver().marcas);
    expect(cola.ver().marcas).toEqual([]);
  });

  it('lo que se marca mientras envía sale en la misma vuelta', async () => {
    const partes = preparar((m) => {
      if (m.numero === '101') void partes.marcar('102');
      return null;
    });
    await partes.marcar('101');
    const primera = partes.enviar();
    void partes.enviar();
    await primera;
    expect(numeros(partes.mandadas)).toEqual(['101', '102']);
  });

  it('si el celular no deja guardar, la manda de una vez y dice cómo le fue', async () => {
    const bien = preparar(() => null, celular({ sirve: false }));
    expect((await bien.marcar('101')).ok).toBe(true);
    expect(numeros(bien.mandadas)).toEqual(['101']);
    expect(bien.cola.ver().marcas).toEqual([]);
    const mal = preparar(() => 'sin-conexion', celular({ sirve: false }));
    expect((await mal.marcar('101')).ok).toBe(false);
  });

  it('las que la API no entiende se apartan y no detienen a las buenas', async () => {
    const { mandadas, marcar, enviar, cola, veces } = preparar((m) =>
      m.numero === '103' ? null : 'no-valida',
    );
    for (const n of ['101', '102', '103']) await marcar(n);
    await enviar();
    expect(numeros(mandadas)).toEqual(['101', '102', '103']);
    expect(cola.ver()).toMatchObject({ corte: null });
    expect(cola.ver().marcas.map((m) => m.rechazo)).toEqual(['cambio-otro', 'cambio-otro']);
    expect(veces.leida).toBe(1);
  });
});

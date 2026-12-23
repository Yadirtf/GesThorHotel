import { describe, expect, it, vi } from 'vitest';
import { ConexionesVivas } from '../../../src/modulos/tiempo-real/aplicacion/conexiones-vivas';
import { type Cupo, CuposDeRed } from '../../../src/modulos/tiempo-real/aplicacion/cupos-de-red';

const esCupo = (tomado: Cupo | null): Cupo => {
  if (!tomado) throw new Error('sin cupo');
  return tomado;
};

describe('CuposDeRed', () => {
  const topes = { enInstancia: 2, esperando: 4, esperandoPorRed: 2, porMinuto: 3 };
  const nada = () => undefined;

  it('una red sin autorizar no pasa de su tope, y al autorizarse deja el lugar', () => {
    const cupos = new CuposDeRed(() => 0, topes);
    const primera = esCupo(cupos.tomar('a', nada));
    esCupo(cupos.tomar('a', nada));
    expect(cupos.tomar('a', nada)).toBeNull();
    expect(cupos.tomar('b', nada)).not.toBeNull();
    expect(primera.autorizar()).toBe(true);
    expect(cupos.tomar('a', nada)).not.toBeNull();
  });

  it('abrir y cerrar sin parar también topa, hasta el minuto siguiente', () => {
    let ahora = 0;
    const cupos = new CuposDeRed(() => ahora, topes);
    for (let i = 0; i < 3; i += 1) esCupo(cupos.tomar('a', nada)).soltar();
    expect(cupos.tomar('a', nada)).toBeNull();
    ahora = 60_000;
    expect(cupos.tomar('a', nada)).not.toBeNull();
  });

  it('con la espera llena sale la más antigua, y ya no puede entrar', () => {
    const cupos = new CuposDeRed(() => 0, topes);
    const cortes = ['a', 'b', 'c', 'd', 'e'].map((red) => {
      const cortar = vi.fn();
      return { cortar, cupo: esCupo(cupos.tomar(red, cortar)) };
    });
    expect(cortes.map((c) => c.cortar.mock.calls.length)).toEqual([1, 0, 0, 0, 0]);
    expect(cortes[0]?.cupo.autorizar()).toBe(false);
    expect(cortes[1]?.cupo.autorizar()).toBe(true);
  });

  it('las autorizadas tienen su propio tope, y soltar dos veces no regala lugares', () => {
    const cupos = new CuposDeRed(() => 0, topes);
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((red) => esCupo(cupos.tomar(red, nada)));
    expect([a?.autorizar(), b?.autorizar(), c?.autorizar()]).toEqual([true, true, false]);
    a?.soltar();
    a?.soltar();
    expect([c?.autorizar(), d?.autorizar()]).toEqual([true, false]);
  });

  it('limpiar olvida las redes viejas, pero no una que sigue esperando', () => {
    let ahora = 0;
    const cupos = new CuposDeRed(() => ahora, { ...topes, porMinuto: 100 });
    esCupo(cupos.tomar('a', nada));
    esCupo(cupos.tomar('a', nada));
    ahora = 120_000;
    cupos.limpiar();
    expect(cupos.tomar('a', nada)).toBeNull();
  });
});

describe('ConexionesVivas', () => {
  const EN = { empresaId: 'e1', sedeId: 's1', sesionId: 'x', temas: ['calendario'] as const };

  it('avisa solo a su empresa, su sede y sus temas', () => {
    const vivas = new ConexionesVivas();
    const avisar = { mia: vi.fn(), otraSede: vi.fn(), otraEmpresa: vi.fn(), limpieza: vi.fn() };
    vivas.agregar({ avisar: avisar.mia }, EN);
    vivas.agregar({ avisar: avisar.otraSede }, { ...EN, sedeId: 's2' });
    vivas.agregar({ avisar: avisar.otraEmpresa }, { ...EN, empresaId: 'e2' });
    vivas.agregar({ avisar: avisar.limpieza }, { ...EN, temas: ['limpieza'] });
    vivas.repartir({ empresaId: 'e1', sedeId: 's1', temas: ['calendario'] });
    expect(avisar.mia).toHaveBeenCalledExactlyOnceWith('calendario');
    for (const otro of [avisar.otraSede, avisar.otraEmpresa, avisar.limpieza]) {
      expect(otro).not.toHaveBeenCalled();
    }
  });

  it('cuenta por sesión en todas sus sedes y por sede, y al irse deja el lugar', () => {
    const vivas = new ConexionesVivas({ porSesion: 2, porSede: 3, porEmpresa: 5 });
    const nueva = () => ({ avisar: vi.fn() });
    const primera = nueva();
    expect(vivas.agregar(primera, EN)).toBe(true);
    expect(vivas.agregar(nueva(), { ...EN, sedeId: 's2' })).toBe(true);
    expect(vivas.agregar(nueva(), EN)).toBe(false);
    expect(vivas.agregar(nueva(), { ...EN, sesionId: 'y' })).toBe(true);
    expect(vivas.agregar(nueva(), { ...EN, sesionId: 'z' })).toBe(true);
    expect(vivas.agregar(nueva(), { ...EN, sesionId: 'w' })).toBe(false);
    vivas.quitar(primera);
    vivas.quitar(primera);
    expect(vivas.agregar(nueva(), EN)).toBe(true);
    // El hotel ya tiene cuatro entre sus sedes.
    expect(vivas.agregar(nueva(), { ...EN, sedeId: 's3', sesionId: 'u' })).toBe(true);
    expect(vivas.agregar(nueva(), { ...EN, sedeId: 's4', sesionId: 'v' })).toBe(false);
    expect(vivas.agregar(nueva(), { ...EN, empresaId: 'e2', sesionId: 'v' })).toBe(true);
  });
});

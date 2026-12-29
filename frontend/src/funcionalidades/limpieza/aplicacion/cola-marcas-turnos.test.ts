import { describe, expect, it } from 'vitest';

import { celular, numeros, preparar } from './apoyo-cola';

describe('cola de marcas: otra persona, otra sede u otra pestaña (#104)', () => {
  it('lo de otra persona ni se envía ni se toca', async () => {
    const { mandadas, marcar, enviar, guardadas } = preparar();
    await marcar('101', 'limpia', { sedeId: 's1', miembroId: 'bea' });
    await marcar('102', 'limpia', { sedeId: 's2', miembroId: 'ana' });
    await enviar();
    expect(mandadas).toHaveLength(0);
    expect(guardadas.size).toBe(2);
  });

  it('si cambia la persona a mitad de camino, lo que falta no sale con otra sesión', async () => {
    const partes = preparar(() => {
      partes.cambio.abort();
      return null;
    });
    await partes.marcar('101');
    await partes.marcar('102');
    await partes.enviar();
    expect(numeros(partes.mandadas)).toEqual(['101']);
    expect(numeros(partes.cola.ver().marcas)).toEqual(['102']);
  });

  it('deshacer una que otra pestaña ya envió también se envía: no puede quedar limpia', async () => {
    const aparato = celular();
    const una = preparar(() => null, aparato, 'una');
    const otra = preparar(() => null, aparato, 'otra');
    await una.marcar('101');
    await otra.enviar();
    expect(otra.mandadas).toHaveLength(1);
    await una.marcar('101', 'sucia');
    await una.enviar();
    expect(una.mandadas).toMatchObject([{ nuevo: 'sucia', sobre: 'una1' }]);
  });

  it('una que otra pestaña deshizo ya no sale', async () => {
    const aparato = celular();
    const una = preparar(() => null, aparato, 'una');
    await una.marcar('101');
    const cargar = aparato.almacen.leer;
    aparato.almacen.leer = async () => {
      const leidas = await cargar();
      aparato.guardadas.clear();
      return leidas;
    };
    await una.enviar();
    expect(una.mandadas).toHaveLength(0);
    expect(una.cola.ver().marcas).toEqual([]);
  });

  it('si cambia de sede mientras se guarda, no sale con la otra y sigue guardada', async () => {
    const aparato = celular();
    const una = preparar(() => null, aparato);
    await una.marcar('101');
    const intentar = aparato.almacen.intentar;
    aparato.almacen.intentar = (marca) => {
      una.activa.sedeId = 's2';
      return intentar(marca);
    };
    await una.enviar();
    expect(una.mandadas).toHaveLength(0);
    expect(aparato.guardadas.size).toBe(1);
  });

  it('quien sigue no ve lo que le pasó a los envíos de quien se fue', async () => {
    let senal = false;
    const { cola, marcar, enviar } = preparar(() => (senal ? null : 'sin-conexion'));
    await marcar('101');
    await enviar();
    senal = true;
    await enviar();
    expect(cola.ver().llegaron).toMatchObject([{ miembroId: 'ana' }]);
    cola.soltar();
    expect(cola.ver()).toMatchObject({ llegaron: [], corte: null });
  });

  it('dos pestañas: la que no tiene el turno no envía, y ve lo que la otra dejó', async () => {
    const aparato = celular();
    const una = preparar(() => null, aparato);
    const otra = preparar(() => null, {
      ...aparato,
      almacen: { ...aparato.almacen, enTurno: () => Promise.resolve() },
    });
    await una.marcar('101');
    await otra.cola.cargar();
    expect(numeros(otra.cola.ver().marcas)).toEqual(['101']);
    await otra.enviar();
    expect(otra.mandadas).toHaveLength(0);
    await una.enviar();
    await otra.cola.cargar();
    expect(otra.cola.ver().marcas).toEqual([]);
  });
});

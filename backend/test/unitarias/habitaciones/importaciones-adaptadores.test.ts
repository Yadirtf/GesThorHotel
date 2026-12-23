import { describe, expect, it, vi } from 'vitest';
import type { ContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';
import { ChoqueDeBase } from '../../../src/compartido/infraestructura/base-datos/choques';
import type { EjecutorEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { cambiosEn } from '../../../src/modulos/habitaciones/infraestructura/cambios-inventario-pg';
import { ImportacionesPg } from '../../../src/modulos/habitaciones/infraestructura/importaciones-pg';
import { turnoDeInventario } from '../../../src/modulos/habitaciones/infraestructura/turno-de-inventario';

// Lo que depende de la base se prueba en test/integracion/importaciones; aquí, solo lo que decide el adaptador.
const contexto = { empresaId: 'e', sedeActivaId: 's' } as ContextoEmpresa;
const ejecutorQueLanza = (causa: Error): EjecutorEmpresa => ({
  ejecutar: () => Promise.reject(causa),
});

describe('adaptadores de la carga de habitaciones', () => {
  it('el inventario y las cargas comparten el turno de una misma base', () => {
    const [una, otra] = [ejecutorQueLanza(new Error()), ejecutorQueLanza(new Error())];
    expect(turnoDeInventario(una)).toBe(turnoDeInventario(una));
    expect(turnoDeInventario(una)).not.toBe(turnoDeInventario(otra));
  });

  it.each([
    ['importacion.id_en_uso', 'importacion.id_en_uso'],
    ['piso.nombre_repetido', 'importacion.inventario_choca'],
  ])('un choque %s se responde como %s', async (choque, codigo) => {
    const cargas = new ImportacionesPg(ejecutorQueLanza(new ChoqueDeBase(choque)));
    const r = await cargas.cambiar(contexto, vi.fn());
    expect(r).toMatchObject({ ok: false, error: { codigo } });
  });

  it('una falla técnica sigue su camino para que la cola la reintente', async () => {
    const cargas = new ImportacionesPg(ejecutorQueLanza(new Error('sin conexión')));
    await expect(cargas.cambiar(contexto, vi.fn())).rejects.toThrow('sin conexión');
  });

  it('crea todos los pisos en una sola consulta, y ninguna si no hay', async () => {
    const execute = vi.fn(() => Promise.resolve({ rowCount: 2 }));
    const cambios = cambiosEn({ execute } as unknown as Transaccion);
    await cambios.crearPisos([]);
    expect(execute).not.toHaveBeenCalled();
    await cambios.crearPisos([
      { pisoId: '1', nombre: 'Piso 1' },
      { pisoId: '2', nombre: 'Piso 2' },
    ]);
    expect(execute).toHaveBeenCalledTimes(1);
  });
});

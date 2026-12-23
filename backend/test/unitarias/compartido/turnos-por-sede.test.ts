import { exito } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { ContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../src/compartido/infraestructura/base-datos/escrituras-por-sede';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { EstadosDelDiaPg } from '../../../src/modulos/habitaciones/infraestructura/estados-del-dia-pg';

const en = (sedeActivaId: string) => ({ empresaId: 'e', sedeActivaId }) as ContextoEmpresa;

/** Una base que cuenta cuántas transacciones hay abiertas y no termina ninguna hasta que se le diga. */
function baseLenta() {
  const abiertas: string[] = [];
  let soltar: () => void = () => undefined;
  const puerta = new Promise<void>((listo) => (soltar = listo));
  const tx = { execute: () => Promise.resolve({ rows: [] }) } as unknown as Transaccion;
  const ejecutor: EjecutorEmpresa = {
    ejecutar: async (contexto, trabajo) => {
      abiertas.push(contexto.sedeActivaId);
      await puerta;
      return trabajo(tx);
    },
  };
  const alAsentarse = () => new Promise((listo) => setImmediate(listo));
  return {
    abiertas,
    ejecutor,
    soltar: () => {
      soltar();
    },
    alAsentarse,
  };
}

/** Quien espera su turno no ocupa una de las conexiones que comparten todos los hoteles. */
describe('conexiones que puede ocupar una sede', () => {
  it('marcar habitaciones: tres a la vez, y otra sede no espera', async () => {
    const { abiertas, ejecutor, soltar, alAsentarse } = baseLenta();
    const estados = new EstadosDelDiaPg(ejecutor);
    const marcar = (sede: string) =>
      estados.cambiar(en(sede), 'h', (_, actual) => Promise.resolve(exito(actual)));
    const todas = [...Array.from({ length: 12 }, () => marcar('centro')), marcar('playa')];
    await alAsentarse();
    expect(abiertas).toEqual(['centro', 'centro', 'centro', 'playa']);
    soltar();
    expect(await Promise.all(todas)).toEqual(todas.map(() => exito(null)));
    expect(abiertas).toHaveLength(13);
  });

  it('las demás escrituras: de una en una', async () => {
    const { abiertas, ejecutor, soltar, alAsentarse } = baseLenta();
    const escrituras = new EscriturasPorSede(ejecutor, 'tarifas');
    const orden: number[] = [];
    const todas = [1, 2, 3].map((n) =>
      escrituras.ejecutar(en('centro'), () => Promise.resolve(void orden.push(n))),
    );
    await alAsentarse();
    expect(abiertas).toEqual(['centro']);
    soltar();
    await Promise.all(todas);
    expect(orden).toEqual([1, 2, 3]);
  });
});

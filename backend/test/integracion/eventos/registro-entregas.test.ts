import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Entrega } from '../../../src/compartido/aplicacion/puertos/eventos';
import { DespachadorOutbox } from '../../../src/compartido/infraestructura/eventos/despachador-outbox';
import { RegistroEntregasPg } from '../../../src/compartido/infraestructura/eventos/registro-entregas-pg';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp, IDS } from '../rls/conexion-como-app';
import * as apoyo from './apoyo-eventos';

/** Reclamo de entregas e intentos contados en la base: dos trabajos no ejecutan la misma entrega. */
const admin = conectarBasePrueba();
const app = conectarComoApp();
const worker = conectarComoApp('gesthor_worker');
afterAll(() => Promise.all([admin.pool.end(), app.pool.end(), worker.pool.end()]));
beforeEach(() => apoyo.vaciarOutbox(admin));

const sinCola = { encolar: () => Promise.resolve(), reencolar: () => Promise.resolve() };

async function unaEntrega(): Promise<Entrega> {
  await apoyo.registrarComoEmpresa(app, IDS.empresaA);
  const ejecutor = apoyo.ejecutorSobre(worker);
  await new DespachadorOutbox(ejecutor, sinCola, () => [
    'facturacion.facturar',
  ]).publicarPendientes();
  const [fila] = await apoyo.leerEntregas(admin);
  return { eventoId: fila?.evento_id ?? '', manejador: 'facturacion.facturar' };
}

describe('RegistroEntregasPg', () => {
  it('un segundo trabajo encuentra la entrega ocupada; al liberarla cuenta el siguiente intento', async () => {
    const entrega = await unaEntrega();
    const registro = new RegistroEntregasPg(apoyo.ejecutorSobre(worker));
    const primero = await registro.reclamar(entrega);
    expect(primero).toMatchObject({
      estado: 'reclamada',
      intento: 1,
      evento: { sedeId: IDS.sedeA1 },
    });
    expect(await registro.reclamar(entrega)).toEqual({ estado: 'ocupada' });
    if (primero.estado !== 'reclamada') return;

    await registro.anotarFallo(entrega, primero, 'Error: caído');
    const segundo = await registro.reclamar(entrega);
    expect(segundo).toMatchObject({ estado: 'reclamada', intento: 2 });
    if (segundo.estado !== 'reclamada') return;
    await registro.marcarProcesada(entrega, segundo);
    expect(await registro.reclamar(entrega)).toEqual({ estado: 'terminada' });
    expect((await apoyo.leerIntentos(admin)).map((i) => i.resultado)).toEqual(['fallo', 'exito']);
  });

  it('con el reclamo de otro no se cierra, libera ni abandona la entrega', async () => {
    const entrega = await unaEntrega();
    const registro = new RegistroEntregasPg(apoyo.ejecutorSobre(worker));
    const vigente = await registro.reclamar(entrega);
    if (vigente.estado !== 'reclamada') throw new Error('debía quedar reclamada');
    const ajeno = { reclamo: '33333333-3333-4333-8333-333333333333', intento: 24 };
    await registro.marcarProcesada(entrega, ajeno);
    await registro.anotarFallo(entrega, ajeno, 'x');
    await registro.abandonar(entrega, 'x', ajeno);
    await registro.abandonar(entrega, 'x'); // sin reclamo: no mientras otro la ejecuta
    expect(await apoyo.leerEntregas(admin)).toMatchObject([
      { procesada: false, abandonada: false },
    ]);
    expect(await apoyo.leerIntentos(admin)).toEqual([]);
    expect(await registro.reclamar(entrega)).toEqual({ estado: 'ocupada' });
  });

  it('un reclamo vencido (el proceso cayó) se puede retomar', async () => {
    const entrega = await unaEntrega();
    const registro = new RegistroEntregasPg(apoyo.ejecutorSobre(worker));
    await registro.reclamar(entrega);
    await admin.pool.query(
      `UPDATE plataforma.entregas SET en_curso_hasta = now() - interval '1 second'`,
    );
    expect(await registro.reclamar(entrega)).toMatchObject({ estado: 'reclamada', intento: 1 });
  });

  it('abandonar marca la entrega y anota el intento; sin entrega no hace nada', async () => {
    const entrega = await unaEntrega();
    const registro = new RegistroEntregasPg(apoyo.ejecutorSobre(worker));
    await registro.abandonar(entrega, 'Error: x');
    await registro.abandonar({ ...entrega, eventoId: '22222222-2222-4222-8222-222222222222' }, 'x');
    expect(await registro.reclamar(entrega)).toEqual({ estado: 'terminada' });
    expect(await apoyo.leerIntentos(admin)).toEqual([
      { manejador: entrega.manejador, intento: 1, resultado: 'abandonado', error: 'Error: x' },
    ]);
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { ColaEventos, Entrega } from '../../../src/compartido/aplicacion/puertos/eventos';
import { DespachadorOutbox } from '../../../src/compartido/infraestructura/eventos/despachador-outbox';
import { ReconciliadorOutbox } from '../../../src/compartido/infraestructura/eventos/reconciliador-outbox';
import { RegistroEntregasPg } from '../../../src/compartido/infraestructura/eventos/registro-entregas-pg';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp, IDS } from '../rls/conexion-como-app';
import { ejecutorSobre, leerEntregas, registrarComoEmpresa, vaciarOutbox } from './apoyo-eventos';

/** Si Redis pierde trabajos, el reconciliador vuelve a encolar las entregas pendientes (y solo esas). */
const admin = conectarBasePrueba();
const app = conectarComoApp();
const worker = conectarComoApp('gesthor_worker');
afterAll(() => Promise.all([admin.pool.end(), app.pool.end(), worker.pool.end()]));
beforeEach(() => vaciarOutbox(admin));

function colaQueAnota(): ColaEventos & { recibidas: Entrega[] } {
  const recibidas: Entrega[] = [];
  const encolar = (e: readonly Entrega[]) => Promise.resolve(void recibidas.push(...e));
  return { recibidas, encolar, reencolar: encolar };
}

/** Simula que las entregas se encolaron hace `minutos`. */
const envejecer = (minutos: number) =>
  admin.pool.query(
    `UPDATE plataforma.entregas SET encolada_en = now() - make_interval(mins => $1)`,
    [minutos],
  );

describe('ReconciliadorOutbox', () => {
  it('reencola lo pendiente de hace rato, no lo terminado, y rota para no atascarse', async () => {
    await registrarComoEmpresa(app, IDS.empresaA, 3);
    const ejecutor = ejecutorSobre(worker);
    await new DespachadorOutbox(ejecutor, colaQueAnota(), () => [
      'facturacion.facturar',
    ]).publicarPendientes();
    const [procesada, abandonada] = await leerEntregas(admin);
    const registro = new RegistroEntregasPg(ejecutor);
    const deProcesada = { eventoId: procesada?.evento_id ?? '', manejador: 'facturacion.facturar' };
    const reclamo = await registro.reclamar(deProcesada);
    if (reclamo.estado !== 'reclamada') throw new Error('debía quedar reclamada');
    await registro.marcarProcesada(deProcesada, reclamo);
    await registro.abandonar(
      { eventoId: abandonada?.evento_id ?? '', manejador: 'facturacion.facturar' },
      'x',
    );

    const cola = colaQueAnota();
    const reconciliador = new ReconciliadorOutbox(ejecutor, cola);
    expect(await reconciliador.reencolarPerdidas()).toBe(0); // recién encoladas: siguen en la cola

    await envejecer(20);
    expect(await reconciliador.reencolarPerdidas()).toBe(1);
    expect(cola.recibidas).toHaveLength(1);
    expect(cola.recibidas[0]?.eventoId).not.toBe(procesada?.evento_id);
    expect(cola.recibidas[0]?.eventoId).not.toBe(abandonada?.evento_id);
    // Le corrió la marca: la siguiente vuelta revisa otras.
    expect(await reconciliador.reencolarPerdidas()).toBe(0);
  });

  it('un manejador nuevo no recibe eventos viejos: solo hay entregas de los suscritos al publicar', async () => {
    await registrarComoEmpresa(app, IDS.empresaA, 2);
    const ejecutor = ejecutorSobre(worker);
    await new DespachadorOutbox(ejecutor, colaQueAnota(), () => []).publicarPendientes();
    await envejecer(60);
    expect(await new ReconciliadorOutbox(ejecutor, colaQueAnota()).reencolarPerdidas()).toBe(0);
  });
});

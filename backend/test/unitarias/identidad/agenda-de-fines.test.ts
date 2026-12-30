import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  contextoActual,
  ejecutarConContexto,
} from '../../../src/compartido/infraestructura/observabilidad/contexto-peticion';
import { AgendaEnMemoria } from '../../../src/modulos/identidad/infraestructura/agenda-de-fines';

const MINUTO = 60_000;
const en = (ms: number) => new Date(Date.now() + ms);

describe('anotar el fin de un acceso de soporte', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('una vez, ya vencido, y sin la persona ni el equipo de quien lo abrió', async () => {
    const contextos: unknown[] = [];
    const terminar = vi.fn(() => Promise.resolve(contextos.push(contextoActual())));
    const agenda = new AgendaEnMemoria(terminar);
    ejecutarConContexto({ idPeticion: 'la-que-abrio' }, () => agenda.alVencer(en(30 * MINUTO)));
    await vi.advanceTimersByTimeAsync(30 * MINUTO);
    expect(terminar).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60 * MINUTO);
    expect(contextos).toEqual([undefined]);
  });

  it('si falla solo avisa: queda para la purga', async () => {
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    new AgendaEnMemoria(() => Promise.reject(new TypeError('secreto'))).alVencer(en(0));
    await vi.advanceTimersByTimeAsync(MINUTO);
    expect(aviso).toHaveBeenCalledExactlyOnceWith(
      'No se pudo anotar el fin de un acceso: TypeError',
    );
  });

  it('al apagar cancela lo pendiente y espera lo que está en curso', async () => {
    let soltar = (): void => undefined;
    const terminar = vi.fn(() => new Promise<void>((listo) => (soltar = listo)));
    const agenda = new AgendaEnMemoria(terminar);
    agenda.alVencer(en(0));
    agenda.alVencer(en(30 * MINUTO));
    await vi.advanceTimersByTimeAsync(MINUTO);
    let apagada = false;
    const apagado = agenda.onApplicationShutdown().then(() => (apagada = true));
    await vi.advanceTimersByTimeAsync(60 * MINUTO);
    expect(apagada).toBe(false);
    soltar();
    await apagado;
    expect(terminar).toHaveBeenCalledTimes(1);
  });
});

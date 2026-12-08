import { describe, expect, it, vi } from 'vitest';
import { VigilarTasaErrores } from '../../../src/compartido/aplicacion/observabilidad/vigilar-tasa-errores';

const OPCIONES = { ventanaMs: 60_000, minimo5xx: 3, proporcion: 0.5, enfriamientoMs: 120_000 };

function crear() {
  let ahora = 0;
  const reloj = { ahora: () => new Date(ahora) };
  const reportador = { reportarError: vi.fn(), reportarAlerta: vi.fn() };
  const vigilante = new VigilarTasaErrores(reloj, reportador, OPCIONES);
  const avanzar = (ms: number) => {
    ahora += ms;
  };
  return { vigilante, reportador, avanzar };
}

describe('VigilarTasaErrores', () => {
  it('alerta cuando los 5xx superan el mínimo y la proporción en la ventana', () => {
    const { vigilante, reportador } = crear();
    vigilante.registrar(200);
    vigilante.registrar(500);
    vigilante.registrar(503);
    expect(reportador.reportarAlerta).not.toHaveBeenCalled();
    vigilante.registrar(502);
    expect(reportador.reportarAlerta).toHaveBeenCalledExactlyOnceWith(
      'Tasa de errores 5xx sobre el umbral',
      { errores_5xx: 3, respuestas: 4, ventana_min: 1 },
    );
  });

  it('no alerta si los 5xx son pocos frente al tráfico', () => {
    const { vigilante, reportador } = crear();
    for (let i = 0; i < 10; i++) vigilante.registrar(200);
    for (let i = 0; i < 3; i++) vigilante.registrar(500);
    expect(reportador.reportarAlerta).not.toHaveBeenCalled();
  });

  it('los 4xx no cuentan como errores del servidor', () => {
    const { vigilante, reportador } = crear();
    for (let i = 0; i < 5; i++) vigilante.registrar(429);
    expect(reportador.reportarAlerta).not.toHaveBeenCalled();
  });

  it('olvida lo que sale de la ventana', () => {
    const { vigilante, reportador, avanzar } = crear();
    vigilante.registrar(500);
    vigilante.registrar(500);
    avanzar(61_000);
    vigilante.registrar(500);
    expect(reportador.reportarAlerta).not.toHaveBeenCalled();
  });

  it('no repite la alerta durante el enfriamiento y vuelve a avisar después', () => {
    const { vigilante, reportador, avanzar } = crear();
    for (let i = 0; i < 5; i++) vigilante.registrar(500);
    expect(reportador.reportarAlerta).toHaveBeenCalledOnce();
    avanzar(60_000);
    for (let i = 0; i < 5; i++) vigilante.registrar(500);
    expect(reportador.reportarAlerta).toHaveBeenCalledOnce();
    avanzar(61_000);
    for (let i = 0; i < 3; i++) vigilante.registrar(500);
    expect(reportador.reportarAlerta).toHaveBeenCalledTimes(2);
  });
});

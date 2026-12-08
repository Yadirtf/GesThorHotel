import { describe, expect, it, vi } from 'vitest';
import { VigilarTasaErrores } from '../../../src/compartido/aplicacion/observabilidad/vigilar-tasa-errores';

const OPCIONES = {
  ventanaMs: 60_000,
  minimo5xx: 3,
  proporcion: 0.5,
  maximo5xx: 8,
  enfriamientoMs: 120_000,
};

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

const repetir = (veces: number, accion: () => void) => {
  for (let i = 0; i < veces; i++) accion();
};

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

  it('no alerta por proporción si los 5xx son pocos frente al tráfico', () => {
    const { vigilante, reportador } = crear();
    repetir(10, () => vigilante.registrar(200));
    repetir(3, () => vigilante.registrar(500));
    expect(reportador.reportarAlerta).not.toHaveBeenCalled();
  });

  it('alerta por cantidad absoluta aunque haya mucho tráfico sano', () => {
    const { vigilante, reportador } = crear();
    repetir(1000, () => vigilante.registrar(200));
    repetir(8, () => vigilante.registrar(500));
    expect(reportador.reportarAlerta).toHaveBeenCalledOnce();
  });

  it('los 4xx no cuentan ni diluyen la tasa (404 y 429 baratos de un atacante)', () => {
    const { vigilante, reportador } = crear();
    repetir(500, () => vigilante.registrar(429));
    repetir(500, () => vigilante.registrar(404));
    repetir(3, () => vigilante.registrar(500));
    expect(reportador.reportarAlerta).toHaveBeenCalledWith(expect.any(String), {
      errores_5xx: 3,
      respuestas: 3,
      ventana_min: 1,
    });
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
    repetir(5, () => vigilante.registrar(500));
    expect(reportador.reportarAlerta).toHaveBeenCalledOnce();
    avanzar(60_000);
    repetir(5, () => vigilante.registrar(500));
    expect(reportador.reportarAlerta).toHaveBeenCalledOnce();
    avanzar(61_000);
    repetir(3, () => vigilante.registrar(500));
    expect(reportador.reportarAlerta).toHaveBeenCalledTimes(2);
  });

  it('un millón de respuestas cuesta poco y no crece en memoria', () => {
    const { vigilante, avanzar } = crear();
    const inicio = performance.now();
    repetir(1_000_000, () => {
      avanzar(1);
      vigilante.registrar(200);
    });
    expect(performance.now() - inicio).toBeLessThan(2_000);
  });
});

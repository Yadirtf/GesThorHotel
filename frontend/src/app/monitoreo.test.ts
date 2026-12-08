import { describe, expect, it, vi } from 'vitest';

const iniciarMonitoreo = vi.hoisted(() => vi.fn(() => () => undefined));
vi.mock('@/compartido/infraestructura/observabilidad/monitoreo', () => ({ iniciarMonitoreo }));

import { crearReportador } from './monitoreo';

describe('crearReportador', () => {
  it('inicia el monitoreo con el entorno validado', () => {
    crearReportador({
      VITE_API_URL: 'https://a.co',
      VITE_SENTRY_DSN: 'https://c@o1.ingest.sentry.io/2',
    });
    expect(iniciarMonitoreo).toHaveBeenCalledWith(
      expect.objectContaining({ dsnSentry: 'https://c@o1.ingest.sentry.io/2' }),
    );
  });

  it('con configuración inválida no inicia nada', () => {
    iniciarMonitoreo.mockClear();
    const reportar = crearReportador({});
    expect(() => {
      reportar(new Error('x'));
    }).not.toThrow();
    expect(iniciarMonitoreo).not.toHaveBeenCalled();
  });
});

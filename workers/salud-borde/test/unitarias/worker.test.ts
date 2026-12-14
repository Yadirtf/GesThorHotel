import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearApp, crearVigilancia } from '../../src/composicion.js';
import worker from '../../src/index.js';

const SECRETO = 'k'.repeat(40);
const lineas = () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  return () =>
    [...log.mock.calls, ...error.mock.calls].map(
      (l) => JSON.parse(String(l[0])) as Record<string, unknown>,
    );
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Worker salud-borde: HTTP', () => {
  it('GET /salud responde ok con cabeceras de seguridad, sin consultar al núcleo', async () => {
    const r = await crearApp().request('/salud');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ estado: 'ok', servicio: 'salud-borde' });
    expect(r.headers.get('content-security-policy')).toContain("default-src 'none'");
  });

  it('la entrada del Worker atiende peticiones con la misma app', async () => {
    const contexto = {
      waitUntil: () => undefined,
      passThroughOnException: () => undefined,
    } as unknown as ExecutionContext;
    const r = await worker.fetch(new Request('https://borde.test/no-existe'), {}, contexto);
    expect(r.status).toBe(404);
  });
});

describe('Worker salud-borde: vigilancia programada', () => {
  it('firma la petición al núcleo y registra conectado', async () => {
    const leer = lineas();
    let recibida: Request | undefined;
    const vigilancia = crearVigilancia(
      { NUCLEO_URL: 'https://nucleo.test', SECRETO_NUCLEO: SECRETO },
      (entrada, init) => {
        recibida = new Request(entrada, init);
        return Promise.resolve(Response.json({ estado: 'ok' }));
      },
    );
    expect(await vigilancia?.ejecutar()).toMatchObject({ estado: 'conectado' });
    expect(recibida?.url).toBe('https://nucleo.test/api/v1/salud/borde');
    expect(recibida?.headers.get('x-gesthor-firma')).toMatch(
      /^k=salud-borde,t=\d+,n=[\w-]+,v1=[0-9a-f]{64}$/,
    );
    expect(leer()).toContainEqual(expect.objectContaining({ nivel: 'info', estado: 'conectado' }));
  });

  it('si el núcleo rechaza la firma lo registra como error', async () => {
    const leer = lineas();
    const vigilancia = crearVigilancia(
      { NUCLEO_URL: 'https://nucleo.test', SECRETO_NUCLEO: SECRETO },
      () => Promise.resolve(Response.json({ codigo: 'no-autorizado' }, { status: 401 })),
    );
    await vigilancia?.ejecutar();
    expect(leer()).toContainEqual(
      expect.objectContaining({ nivel: 'error', estado: 'firma-rechazada' }),
    );
  });

  it('si el núcleo no responde lo registra como error', async () => {
    const leer = lineas();
    const vigilancia = crearVigilancia(
      { NUCLEO_URL: 'https://nucleo.test', SECRETO_NUCLEO: SECRETO },
      () => Promise.reject(new Error('red caída')),
    );
    await vigilancia?.ejecutar();
    expect(leer()).toContainEqual(
      expect.objectContaining({ nivel: 'error', estado: 'sin-respuesta' }),
    );
  });

  it.each([
    [{ SECRETO_NUCLEO: SECRETO }, { origen: 'origen-invalido', secreto: 'ok' }],
    [
      { NUCLEO_URL: 'http://nucleo.test', SECRETO_NUCLEO: SECRETO },
      { origen: 'origen-invalido', secreto: 'ok' },
    ],
    [
      { NUCLEO_URL: 'https://nucleo.test', SECRETO_NUCLEO: 'corto' },
      { origen: 'ok', secreto: 'secreto-debil' },
    ],
  ])(
    'con configuración inválida no llama a la red y registra error sin el secreto (%#)',
    (entorno, campos) => {
      const leer = lineas();
      const fetchEspia = vi.fn<typeof fetch>();
      expect(crearVigilancia(entorno, fetchEspia)).toBeNull();
      expect(fetchEspia).not.toHaveBeenCalled();
      const registradas = leer();
      expect(registradas).toContainEqual(expect.objectContaining({ nivel: 'error', ...campos }));
      expect(JSON.stringify(registradas)).not.toContain(SECRETO);
    },
  );

  it('el cron no hace nada si falta configuración y espera la vigilancia si la hay', async () => {
    lineas();
    const pendientes: Promise<unknown>[] = [];
    const contexto = {
      waitUntil: (p: Promise<unknown>) => pendientes.push(p),
      passThroughOnException: () => undefined,
    } as unknown as ExecutionContext;
    const controlador = {
      cron: '*/10 * * * *',
      scheduledTime: 0,
      noRetry: () => undefined,
    } as unknown as ScheduledController;
    worker.scheduled(controlador, {}, contexto);
    expect(pendientes).toHaveLength(0);
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ estado: 'ok' })));
    worker.scheduled(
      controlador,
      { NUCLEO_URL: 'https://nucleo.test', SECRETO_NUCLEO: SECRETO },
      contexto,
    );
    expect(pendientes).toHaveLength(1);
    await Promise.all(pendientes);
    vi.unstubAllGlobals();
  });
});

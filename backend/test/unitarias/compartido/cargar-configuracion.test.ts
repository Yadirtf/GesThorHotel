import { describe, expect, it } from 'vitest';
import { cargarConfiguracion } from '../../../src/compartido/infraestructura/configuracion/cargar-configuracion';

const URL_BD = 'postgresql://u:clave-secreta@host/bd?sslmode=require';
const TURNSTILE = { TURNSTILE_SECRETO: '0x4AAAAAAAprueba_de_turnstile' };

describe('cargarConfiguracion', () => {
  it('usa valores por defecto en desarrollo', () => {
    const configuracion = cargarConfiguracion({});
    expect(configuracion).toMatchObject({
      entorno: 'development',
      puerto: 3000,
      version: 'local',
      proxyDelante: 'ninguno',
    });
    expect(configuracion.urlBaseDatos).toBeUndefined();
  });

  it('lee orígenes CORS separados por coma y la versión del commit', () => {
    const configuracion = cargarConfiguracion({
      ORIGENES_CORS: 'http://localhost:5173, https://app.gesthor.co',
      RENDER_GIT_COMMIT: 'abcdef1234567',
      DATABASE_URL: URL_BD,
    });
    expect(configuracion.origenesCors).toEqual(['http://localhost:5173', 'https://app.gesthor.co']);
    expect(configuracion.version).toBe('abcdef1');
  });

  it('exige DATABASE_URL y CORS con https en producción', () => {
    expect(() => cargarConfiguracion({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
    expect(() =>
      cargarConfiguracion({
        NODE_ENV: 'production',
        DATABASE_URL: URL_BD,
        ORIGENES_CORS: 'http://x.co',
      }),
    ).toThrow(/https/);
  });

  it('exige al menos un origen CORS en producción', () => {
    expect(() => cargarConfiguracion({ NODE_ENV: 'production', DATABASE_URL: URL_BD })).toThrow(
      /al menos un origen/,
    );
    const valida = cargarConfiguracion({
      ...TURNSTILE,
      NODE_ENV: 'production',
      DATABASE_URL: URL_BD,
      ORIGENES_CORS: 'https://app.gesthor.co',
    });
    expect(valida.entorno).toBe('production');
  });

  it('rechaza URLs que no son de PostgreSQL sin mostrar su valor', () => {
    try {
      cargarConfiguracion({ DATABASE_URL: 'mysql://u:clave-secreta@host/bd' });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).toMatch(/DATABASE_URL/);
      expect(String(error)).not.toMatch(/clave-secreta/);
    }
  });

  it('una variable vacía es lo mismo que no ponerla: Render las crea así', () => {
    const vacias = cargarConfiguracion({
      SECRETO_BORDE: '',
      TURNSTILE_SECRETO: '',
      SENTRY_DSN: '',
      REDIS_URL: '',
      NODE_ENV: 'test',
    });
    expect(vacias).toMatchObject({ secretosBorde: [], urlRedis: undefined, dsnSentry: undefined });
    expect(vacias.secretoTurnstile).toBeUndefined();
    const sinLlaves = cargarConfiguracion({
      NODE_ENV: 'production',
      DATABASE_URL: URL_BD,
      ORIGENES_CORS: 'https://app.gesthor.co',
      ...TURNSTILE,
      CLAVE_SESION: '',
      CLAVE_CIFRADO_IDENTIDAD: '',
    });
    expect([sinLlaves.llavesSesion, sinLlaves.llavesCifradoIdentidad]).toEqual([[], []]);
  });

  it('trata DATABASE_URL vacía como no configurada', () => {
    expect(cargarConfiguracion({ DATABASE_URL: '' }).urlBaseDatos).toBeUndefined();
  });

  it('lee la conexión del despachador y Redis, y rechaza Redis con otro protocolo sin mostrarlo', () => {
    const configuracion = cargarConfiguracion({
      DATABASE_URL_DESPACHADOR: URL_BD,
      REDIS_URL: 'rediss://default:clave-redis@red-abc:6379',
    });
    expect(configuracion.urlBaseDatosDespachador).toBe(URL_BD);
    // Sin DATABASE_URL_SESION: fuera de producción sirve DATABASE_URL; en producción no hay sesiones.
    expect(cargarConfiguracion({ DATABASE_URL: URL_BD }).urlBaseDatosSesion).toBe(URL_BD);
    expect(
      cargarConfiguracion({
        ...TURNSTILE,
        NODE_ENV: 'production',
        DATABASE_URL: URL_BD,
        ORIGENES_CORS: 'https://app.gesthor.co',
      }).urlBaseDatosSesion,
    ).toBeUndefined();
    expect(configuracion.urlRedis).toBe('rediss://default:clave-redis@red-abc:6379');
    expect(cargarConfiguracion({ REDIS_URL: '' }).urlRedis).toBeUndefined();
    expect(() => cargarConfiguracion({ REDIS_URL: 'http://u:clave-redis@host' })).toThrow(
      /REDIS_URL/,
    );
    try {
      cargarConfiguracion({ REDIS_URL: 'http://u:clave-redis@host' });
    } catch (error) {
      expect(String(error)).not.toMatch(/clave-redis/);
    }
  });

  it('confía en los proxies de Render solo en producción, salvo que se indique', () => {
    const produccion = {
      ...TURNSTILE,
      NODE_ENV: 'production',
      DATABASE_URL: URL_BD,
      ORIGENES_CORS: 'https://a.co',
    };
    expect(cargarConfiguracion(produccion).proxyDelante).toBe('render');
    expect(cargarConfiguracion({ ...produccion, PROXY_DELANTE: 'ninguno' }).proxyDelante).toBe(
      'ninguno',
    );
    expect(cargarConfiguracion({ PROXY_DELANTE: 'render' }).proxyDelante).toBe('render');
    expect(() => cargarConfiguracion({ PROXY_DELANTE: '3' })).toThrow(/PROXY_DELANTE/);
  });

  it('lee los secretos del borde (vigente primero) y rechaza uno corto sin mostrarlo', () => {
    expect(cargarConfiguracion({}).secretosBorde).toEqual([]);
    expect(cargarConfiguracion({ SECRETO_BORDE: '' }).secretosBorde).toEqual([]);
    const vigente = 'v'.repeat(32);
    const anterior = 'a'.repeat(40);
    expect(
      cargarConfiguracion({ SECRETO_BORDE: vigente, SECRETO_BORDE_ANTERIOR: anterior })
        .secretosBorde,
    ).toEqual([vigente, anterior]);
    const corto = 'corto-pero-secreto';
    expect(() => cargarConfiguracion({ SECRETO_BORDE: corto })).toThrow(
      /SECRETO_BORDE: Debe tener/,
    );
    expect(() => cargarConfiguracion({ SECRETO_BORDE: corto })).not.toThrow(new RegExp(corto));
  });

  it('exige el secreto de Turnstile en producción, abierto o no el registro, sin mostrarlo', () => {
    const produccion = {
      NODE_ENV: 'production',
      DATABASE_URL: URL_BD,
      ORIGENES_CORS: 'https://app.x.co',
    };
    expect(() => cargarConfiguracion({ ...produccion, REGISTRO_ABIERTO: 'si' })).toThrow(
      /TURNSTILE_SECRETO/,
    );
    expect(() => cargarConfiguracion(produccion)).toThrow(/TURNSTILE_SECRETO/);
    // La de prueba de Cloudflare aprueba todo: en producción equivale a no tener Turnstile.
    const prueba = { TURNSTILE_SECRETO: '1x0000000000000000000000000000000AA' };
    expect(() => cargarConfiguracion({ ...produccion, ...prueba })).toThrow(/TURNSTILE_SECRETO/);
    expect(cargarConfiguracion(prueba).secretoTurnstile).toBe(prueba.TURNSTILE_SECRETO);
    expect(cargarConfiguracion({}).secretoTurnstile).toBeUndefined();
    const secreto = '0x4AAAAAAAprueba_de_turnstile';
    const abierta = cargarConfiguracion({
      ...produccion,
      REGISTRO_ABIERTO: 'si',
      TURNSTILE_SECRETO: secreto,
    });
    expect(abierta).toMatchObject({ registroAbierto: true, secretoTurnstile: secreto });
    let mensaje = '';
    try {
      cargarConfiguracion({ ...produccion, TURNSTILE_SECRETO: 'corta "inyectada"' });
    } catch (error) {
      mensaje = (error as Error).message;
    }
    expect(mensaje).toMatch(/TURNSTILE_SECRETO/);
    expect(mensaje).not.toContain('inyectada');
  });

  it('en producción, sin variables, los huéspedes quedan cerrados y sin llave (#72)', () => {
    const produccion = {
      NODE_ENV: 'production',
      DATABASE_URL: URL_BD,
      ORIGENES_CORS: 'https://app.x.co',
      TURNSTILE_SECRETO: '0x4AAAAAAAprueba_de_turnstile',
    };
    expect(cargarConfiguracion(produccion)).toMatchObject({
      huespedesAbiertos: false,
      llavesDatosHuespedes: [],
    });
    const [vigente, anterior] = ['ab'.repeat(32), 'cd'.repeat(32)];
    expect(
      cargarConfiguracion({
        ...produccion,
        HUESPEDES_ABIERTO: 'si',
        CLAVE_DATOS_HUESPEDES: vigente,
        CLAVE_DATOS_HUESPEDES_ANTERIOR: anterior,
      }),
    ).toMatchObject({ huespedesAbiertos: true, llavesDatosHuespedes: [vigente, anterior] });
    // Si se borra la vigente, la anterior no la reemplaza: mejor un 503 que seguir guardando con ella.
    const sinVigente = { ...produccion, CLAVE_DATOS_HUESPEDES_ANTERIOR: anterior };
    expect(cargarConfiguracion(sinVigente).llavesDatosHuespedes).toEqual([]);
    const local = cargarConfiguracion({});
    expect(local.huespedesAbiertos).toBe(true);
    expect(local.llavesDatosHuespedes).toHaveLength(1);
    expect(() => cargarConfiguracion({ CLAVE_DATOS_HUESPEDES: 'corta' })).toThrow(
      /CLAVE_DATOS_HUESPEDES/,
    );
  });
});

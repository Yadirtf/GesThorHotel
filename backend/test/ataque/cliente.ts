import { request } from 'node:http';
import { inject } from 'vitest';
import { codigoVigente } from './segundo-factor-sembrado';

export interface Respuesta {
  readonly estado: number;
  readonly cabeceras: Record<string, string | string[] | undefined>;
  readonly texto: string;
  readonly json: Record<string, unknown> | null;
  /** Valor de la cookie de sesión que puso la respuesta, si la puso. */
  readonly refresh: string | null;
}

export interface Opciones {
  readonly cuerpo?: unknown;
  /** Cuerpo crudo, tal cual (para JSON roto o enorme). */
  readonly crudo?: string;
  readonly cabeceras?: Record<string, string>;
  /** Desde dónde sale la petición, contando desde 127.0.0.0 (300 es 127.0.1.44): cada una es otra IP para los límites. */
  readonly desde?: number;
}

const COOKIE = '__Host-gesthor_sesion';
let siguienteIp = 2;

/** Una IP de loopback nueva: así cada prueba tiene su propio cupo del limitador y del freno. La 254 es de oferta-publica. */
export const ipNueva = (): number => {
  siguienteIp = siguienteIp === 253 ? 2 : siguienteIp + 1;
  return siguienteIp;
};

/**
 * Desde qué IP cuenta este archivo. Todos empiezan en 127.0.0.3 y entrar admite 10 por minuto e IP: los archivos
 * que entran al empezar usan otro tramo para no gastar el cupo de los demás.
 */
export const usarIpsDesde = (octeto: number): void => {
  siguienteIp = octeto;
};

/** Cabeceras que manda la app legítima en un POST (origen exacto y marca anti-CSRF). */
export const deLaApp = (): Record<string, string> => ({
  Origin: inject('entorno').origen,
  'X-Gesthor-Csrf': '1',
});

/** Pide a la API del entorno de ataque. Solo puede hablar con ella: la URL base no se puede cambiar. */
export function pedir(metodo: string, ruta: string, opciones: Opciones = {}): Promise<Respuesta> {
  const base = new URL(inject('entorno').api);
  const cuerpo =
    opciones.crudo ?? (opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo));
  return new Promise((resolver, rechazar) => {
    const peticion = request(
      {
        host: base.hostname,
        port: base.port,
        method: metodo,
        path: ruta,
        localAddress: `127.0.${(opciones.desde ?? 2) >> 8}.${(opciones.desde ?? 2) & 255}`,
        headers: {
          // Con la longitud: Node no la pone en un DELETE con cuerpo y la conexión se corta a veces.
          ...(cuerpo === undefined
            ? {}
            : {
                'Content-Type': 'application/json',
                'Content-Length': String(Buffer.byteLength(cuerpo)),
              }),
          ...opciones.cabeceras,
        },
      },
      (res) => {
        const partes: Buffer[] = [];
        res.on('data', (parte: Buffer) => partes.push(parte));
        res.on('end', () => {
          const texto = Buffer.concat(partes).toString('utf8');
          resolver({
            estado: res.statusCode ?? 0,
            cabeceras: res.headers,
            texto,
            json: leerJson(texto),
            refresh: leerRefresh(res.headers['set-cookie']),
          });
        });
      },
    );
    peticion.on('error', rechazar);
    if (cuerpo !== undefined) peticion.write(cuerpo);
    peticion.end();
  });
}

/** Cookie tal como la devolvería el navegador. */
export const conCookie = (refresh: string): Record<string, string> => ({
  Cookie: `${COOKIE}=${refresh}`,
});

/** La cookie de sesión completa (con sus atributos), para revisar sus banderas. */
export const cookieSesion = (r: Respuesta): string | undefined =>
  ([] as string[]).concat(r.cabeceras['set-cookie'] ?? []).find((c) => c.startsWith(`${COOKIE}=`));

function leerRefresh(cookies: string[] | undefined): string | null {
  const cookie = (cookies ?? []).find((c) => c.startsWith(`${COOKIE}=`));
  const valor = cookie?.split(';')[0]?.slice(COOKIE.length + 1);
  return valor ? valor : null;
}

function leerJson(texto: string): Record<string, unknown> | null {
  try {
    const valor: unknown = JSON.parse(texto);
    return typeof valor === 'object' && valor !== null ? (valor as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

type Quien = 'dueno' | 'administrador' | 'recepcion';

/** Entra como la dueña (o el personal) del hotel indicado y devuelve el token y el refresh. */
export async function entrarComo(
  hotel: 'hotelA' | 'hotelB',
  desde = ipNueva(),
  quien: Quien = 'dueno',
) {
  const sembrado = inject('entorno')[hotel];
  const credencial = quien === 'dueno' ? sembrado : sembrado[quien];
  const { correo, contrasena } = credencial;
  const conContrasena = await pedir('POST', '/api/v1/sesion', {
    cuerpo: { correo, contrasena },
    cabeceras: deLaApp(),
    desde,
  });
  const r =
    conContrasena.json?.estado === 'segundo-factor' && credencial.secretoTotp
      ? await pedir('POST', '/api/v1/sesion/segundo-factor', {
          cuerpo: {
            desafio: conContrasena.json.desafio,
            codigo: await codigoVigente(credencial.miembroId, credencial.secretoTotp),
          },
          cabeceras: deLaApp(),
          desde,
        })
      : conContrasena;
  if (r.estado !== 200) throw new Error(`No se pudo entrar como ${hotel}: ${r.estado} ${r.texto}`);
  const token = r.json?.tokenAcceso;
  if (typeof token !== 'string' || !r.refresh) {
    throw new Error('La respuesta de entrar no trae token o cookie');
  }
  return { token, refresh: r.refresh, respuesta: r };
}

import type { RetoHumano } from '@/compartido/dominio/reto-humano';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render } from '@testing-library/react';

import { componerProveedores } from '@/app/composicion/componer-proveedores';
import { funcionalidadesRegistradas } from '@/app/composicion/funcionalidades-registradas';
import { crearEnrutador, ProveedorEnrutador } from '@/app/enrutador/enrutador';
import { crearAlmacenVisita } from '@/compartido/infraestructura/http/almacen-visita';
import {
  crearClienteConVisita,
  crearSedeConVisita,
} from '@/compartido/infraestructura/http/cliente-con-visita';
import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import { crearAlmacenSedeActiva } from '@/compartido/infraestructura/http/sede-activa';
import { crearAlmacenTokenAcceso } from '@/compartido/infraestructura/http/token-acceso';
import { exito, fallo, type Resultado } from '@gesthor/dominio';

/** Una llamada que la app hizo a la API falsa, con la sede que llevaba. */
export interface Llamada {
  readonly clave: string;
  readonly cuerpo: unknown;
  readonly parametros: Readonly<Record<string, string>> | undefined;
  /** Lo que va en la dirección después de «?». */
  readonly consulta: Readonly<Record<string, string>> | undefined;
  readonly sede: string | null;
  /** Fue con el acceso de soporte y no con la sesión (#118). */
  readonly deVisita: boolean;
}

type Respuesta = Resultado<unknown, ErrorHttp>;
type Textos = Readonly<Record<string, string>> | undefined;
/** Responde a «MÉTODO /ruta/{param}» según el cuerpo, los parámetros y la consulta; con una promesa, demorado. */
export type Manejadores = Record<
  string,
  (cuerpo: unknown, parametros: Textos, consulta: Textos) => Respuesta | Promise<Respuesta>
>;

export const error = (estado: number, codigo?: string, mensaje = 'Mensaje de la API'): Respuesta =>
  fallo({ tipo: 'respuesta', estado, cuerpo: { estado, mensaje, ...(codigo ? { codigo } : {}) } });

export const PERFIL = {
  nombre: 'Ana Gómez',
  correo: 'ana@hotel.co',
  empresaId: 'e1',
  dispositivo: null as string | null,
  conPin: false,
  operador: false,
};

/** La sesión se recupera sola con la cookie, como al abrir la app con una sesión viva. */
export const CON_SESION: Manejadores = {
  'POST /api/v1/sesion/renovar': () =>
    exito({ tokenAcceso: 't', venceEn: new Date(Date.now() + 600_000).toISOString() }),
  'GET /api/v1/sesion/yo': () => exito(PERFIL),
};

export const SIN_SESION: Manejadores = {
  'POST /api/v1/sesion/renovar': () => error(401, 'sesion.invalida'),
};

type Responder = (
  metodo: string,
  ruta: string,
  cuerpo: unknown,
  opciones: unknown,
  deVisita: boolean,
) => Promise<Respuesta>;

const clienteFalso = (responder: Responder) => (deVisita: boolean) =>
  ({
    obtener: (r: string, _e: unknown, opciones?: unknown) =>
      responder('GET', r, undefined, opciones, deVisita),
    enviar: (r: string, c: unknown, _e: unknown, opciones?: unknown) =>
      responder('POST', r, c, opciones, deVisita),
    reemplazar: (r: string, c: unknown, _e: unknown, opciones?: unknown) =>
      responder('PUT', r, c, opciones, deVisita),
    actualizar: (r: string, c: unknown, _e: unknown, opciones?: unknown) =>
      responder('PATCH', r, c, opciones, deVisita),
    eliminar: (r: string, opciones?: unknown) =>
      responder('DELETE', r, undefined, opciones, deVisita),
  }) as unknown as ClienteHttp;

/**
 * Solo para pruebas (src/app/flujos/*.test.tsx); nada de la app lo importa.
 * La app entera (rutas y funcionalidades reales) sobre una API falsa: prueba los flujos como los vive la
 * persona, sin red. Lo que no tiene manejador responde 404.
 */
export function renderizarApp(
  ruta: string,
  manejadores: Manejadores,
  estado?: object,
  retoHumano: RetoHumano | null = null,
  abrirSocket: (() => WebSocket) | null = null,
  /** Lo que ya había en sessionStorage, como al recargar. */
  enPestana: Readonly<Record<string, string>> = {},
) {
  const llamadas: Llamada[] = [];
  globalThis.localStorage.clear();
  globalThis.sessionStorage.clear();
  for (const [clave, valor] of Object.entries(enPestana))
    globalThis.sessionStorage.setItem(clave, valor);
  const visita = crearAlmacenVisita();
  const sedeActiva = crearSedeConVisita(crearAlmacenSedeActiva(), visita);
  const responder: Responder = (metodo, ruta, cuerpo, opciones, deVisita) => {
    const { parametros, consulta } = (opciones ?? {}) as { parametros?: Textos; consulta?: Textos };
    const clave = `${metodo} ${ruta}`;
    llamadas.push({ clave, cuerpo, parametros, consulta, sede: sedeActiva.leer(), deVisita });
    const manejador = manejadores[clave];
    return Promise.resolve(manejador ? manejador(cuerpo, parametros, consulta) : error(404));
  };
  const cliente = clienteFalso(responder);
  const historial = createMemoryHistory({ initialEntries: ['/'] });
  historial.replace(ruta, estado);
  const enrutador = crearEnrutador(historial);
  const Proveedores = componerProveedores(funcionalidadesRegistradas, {
    clienteHttp: crearClienteConVisita({
      propio: cliente(false),
      delHotel: cliente(true),
      visita,
    }),
    visita,
    tokenAcceso: crearAlmacenTokenAcceso(),
    sedeActiva,
    retoHumano,
    abrirSocket,
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Proveedores>
        <ProveedorEnrutador enrutador={enrutador} />
      </Proveedores>
    </QueryClientProvider>,
  );
  return { llamadas, enrutador, de: (clave: string) => llamadas.filter((l) => l.clave === clave) };
}

import { randomUUID } from 'node:crypto';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import { CortesiasDeHotel } from '../../src/modulos/consola/aplicacion/cortesias-de-hotel';
import { BuscadorHotelesPg } from '../../src/modulos/empresas/infraestructura/buscador-hoteles-pg';
import { CambiarDerechos } from '../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { ConsultarCoberturas } from '../../src/modulos/suscripciones/aplicacion/consultar-coberturas';
import { DarCortesia } from '../../src/modulos/suscripciones/aplicacion/dar-cortesia';
import { DerechosDePago } from '../../src/modulos/suscripciones/aplicacion/derechos-de-pago';
import { RetirarCortesia } from '../../src/modulos/suscripciones/aplicacion/retirar-cortesia';
import { RepositorioDerechosPg } from '../../src/modulos/suscripciones/infraestructura/repositorio-derechos-pg';
import { conectarComoApp, contexto } from '../integracion/rls/conexion-como-app';
import { CATALOGO_ABIERTO, FUENTE } from '../unitarias/suscripciones/derechos-en-memoria';
import type { Operadora } from './apoyo-clientes';
import { sembrarCortesia } from './apoyo-cortesias';
import { sidDe } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { duenaDeHotelNuevo, type Hotel, hotelDe } from './apoyo-hotel-nuevo';
import { enviar, quitarOperadores } from './apoyo-oferta';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a la ficha y a retirar pruebas y regalos (#112, 0066 y 0067). */
export const RETIROS = '/api/v1/consola/cortesias/retiros';
export const FICHA = '/api/v1/consola/hoteles';
export type Duena = Operadora & { readonly hotel: Hotel };

const nuevos: Hotel[] = [];
/** Dueña de un hotel propio, con sus topes sin gastar. */
export async function duena(): Promise<Duena> {
  const { token, cuentaId } = await duenaDeHotelNuevo();
  const hotel = hotelDe(token);
  nuevos.push(hotel);
  return { token, refresh: '', cuentaId, hotel };
}
/** Al terminar: fuera sus derechos, los operadores y sus hoteles de la lista de clientes, que otros archivos cuentan. */
export async function limpiar(): Promise<void> {
  for (const hotel of nuevos) await vaciar(hotel);
  await quitarOperadores();
  await consultar('DELETE FROM plataforma.nits_registrados WHERE empresa_id = ANY($1)', [
    nuevos.map((h) => h.empresaId),
  ]);
}
export async function operadora(): Promise<Duena> {
  const op = await duena();
  await consultar('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [op.cuentaId]);
  return op;
}

export const ficha = (token: string | null, hotelId: string, extra = {}): Promise<Respuesta> =>
  enviar(token, 'GET', `${FICHA}/${hotelId}`, undefined, extra);
export const retirar = (token: string | null, cuerpo: unknown, extra = {}): Promise<Respuesta> =>
  enviar(token, 'POST', RETIROS, cuerpo, extra);
export const retiro = (hotel: Hotel, venceEn: string, cambios: Record<string, unknown> = {}) => ({
  hotelId: hotel.empresaId,
  sedeId: hotel.sedeId,
  modulos: [{ modulo: 'servicios', venceEn }] as unknown,
  motivo: 'Ya no lo usa',
  ...cambios,
});

/** Deja la bitácora del hotel con un regalo recién dado y devuelve su vencimiento. */
export async function conRegalo(
  hotel: Hotel,
  actor: string,
  dias = 20,
  que: { modulo?: string; origen?: string } = {},
): Promise<string> {
  await sembrarCortesia(hotel, actor, dias, que);
  const [fila] = await consultar<{ vence_en: Date }>(
    'SELECT vence_en FROM movimientos_derecho WHERE sede_id = $1 ORDER BY id DESC LIMIT 1',
    [hotel.sedeId],
  );
  return fila!.vence_en.toISOString();
}
/** Como si un pago lo hubiera encendido hasta esa fecha. */
export const conPago = (hotel: Hotel, venceEn: string, modulo = 'servicios') =>
  consultar(
    `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, pago_ref, actor_id)
     VALUES ($1, $2, $3, 'otorgar', 'suscripcion', now() - interval '1 day', $4, $5, gen_random_uuid())`,
    [hotel.empresaId, hotel.sedeId, modulo, venceEn, `pago-${randomUUID()}`],
  );
export const vaciar = (hotel: Hotel) =>
  consultar('DELETE FROM movimientos_derecho WHERE empresa_id = $1', [hotel.empresaId]);

export interface Fila {
  readonly sede_id: string;
  readonly modulo: string;
  readonly tipo: string;
  readonly origen: string;
  readonly actor_id: string;
}
export const bitacora = (hotel: Hotel): Promise<Fila[]> =>
  consultar('SELECT * FROM movimientos_derecho WHERE empresa_id = $1 ORDER BY id', [
    hotel.empresaId,
  ]);
export const cortes = async (hotel: Hotel): Promise<Fila[]> =>
  (await bitacora(hotel)).filter((f) => f.tipo === 'revocar');

/** La consola con todos los módulos a la venta y los mismos roles de la base: retirar, dar y pagar a la vez. */
export function consolaDeManana() {
  const conexion = conectarComoApp();
  const repositorio = new RepositorioDerechosPg({
    ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(conexion, ctx, trabajo),
  });
  const cambiar = new CambiarDerechos(repositorio, FUENTE);
  const pago = new DerechosDePago(cambiar);
  const consola = new CortesiasDeHotel(
    new BuscadorHotelesPg(crearEjecutorIdentidad(conexion)),
    new ConsultarCoberturas(repositorio, { ahora: () => new Date() }, ['servicios', 'lavanderia']),
    new DarCortesia(cambiar),
    new RetirarCortesia(cambiar),
  );
  const sesion = (op: Operadora) => ({
    cuentaId: op.cuentaId,
    empresaId: hotelDe(op.token).empresaId,
    sesionId: sidDe(op.token),
  });
  const contar = async (
    trabajo: Promise<{ ok: true } | { ok: false; error: { codigo: string } }>,
  ): Promise<string> => {
    try {
      const r = await trabajo;
      return r.ok ? 'hecho' : r.error.codigo;
    } catch (error) {
      return `falla: ${(error as { cause?: { code?: string } }).cause?.code ?? String(error)}`;
    }
  };
  return {
    dar: (op: Operadora, h: Hotel, modulos: string[], dias = 15) =>
      contar(
        consola.otorgar(
          sesion(op),
          { hotelId: h.empresaId, sedeId: h.sedeId },
          { modulos, dias, origen: 'regalo', motivo: 'Feria', solicitudId: randomUUID() },
        ),
      ),
    retirar: (op: Operadora, h: Hotel, venceEn: string, modulos = ['servicios']) =>
      contar(
        consola.retirar(
          sesion(op),
          { hotelId: h.empresaId, sedeId: h.sedeId },
          {
            modulos: modulos.map((modulo) => ({ modulo, venceEn: new Date(venceEn) })),
            motivo: 'Fin',
          },
        ),
      ),
    pagar: (h: Hotel, venceEn: string, pagoRef: string, modulos = ['servicios']) =>
      contar(
        pago.otorgar(contexto(h.empresaId, h.sedeId), {
          modulos,
          pagoRef,
          desde: new Date(),
          venceEn: new Date(venceEn),
          catalogoVersion: CATALOGO_ABIERTO.version,
        }),
      ),
    devolver: (h: Hotel, pagoRef: string) =>
      contar(pago.retirar(contexto(h.empresaId, h.sedeId), pagoRef)),
    cerrar: () => conexion.pool.end(),
  };
}

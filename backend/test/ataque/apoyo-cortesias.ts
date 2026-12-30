import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import { CortesiasDeHotel } from '../../src/modulos/consola/aplicacion/cortesias-de-hotel';
import { BuscadorHotelesPg } from '../../src/modulos/empresas/infraestructura/buscador-hoteles-pg';
import { CambiarDerechos } from '../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { ConsultarCoberturas } from '../../src/modulos/suscripciones/aplicacion/consultar-coberturas';
import { DarCortesia } from '../../src/modulos/suscripciones/aplicacion/dar-cortesia';
import { RetirarCortesia } from '../../src/modulos/suscripciones/aplicacion/retirar-cortesia';
import { RepositorioDerechosPg } from '../../src/modulos/suscripciones/infraestructura/repositorio-derechos-pg';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { FUENTE } from '../unitarias/suscripciones/derechos-en-memoria';
import { type Sesion, sidDe } from './apoyo-dispositivos';
import { consultar, limpio } from './apoyo-habitaciones';
import { enviar } from './apoyo-oferta';
import type { Respuesta } from './cliente';
import type { HotelSembrado } from './contexto';

/** Apoyo de los ataques a las pruebas y regalos de módulos (#74, ADR-0011). */
export const CONSULTAS = '/api/v1/consola/hoteles/consultas';
export const CORTESIAS = '/api/v1/consola/cortesias';
export const AVISOS = '/api/v1/avisos-de-modulos';

/** Funciones, tablas y columnas de 0032: ni en una respuesta ni en el registro. */
export const FUGA_CORTESIAS =
  /plataforma\.|empresa_para_operador|operador_vigente|exigir_operador|movimientos_derecho|nits_registrados|solicitud_id|empresaId|empresa_id|actor|plpgsql|22P0|\b23505\b|\b42501\b/;

export async function nitDe({ empresaId }: HotelSembrado): Promise<string> {
  const filas = await consultar<{ nit: string }>('SELECT nit FROM empresas WHERE empresa_id = $1', [
    empresaId,
  ]);
  return filas[0]!.nit;
}

/** Una cortesía en regla para la primera sede del hotel B; hoy da 409 porque ningún módulo está a la venta. */
export const cortesia = (hotelId: string, cambios: Record<string, unknown> = {}) => ({
  solicitudId: randomUUID() as string,
  hotelId,
  sedeId: inject('entorno').hotelB.sedeId,
  modulos: ['servicios'] as unknown,
  origen: 'regalo',
  dias: 15,
  motivo: 'Quiere probarlo',
  ...cambios,
});
export const buscar = (token: string | null, cuerpo: unknown, extra = {}): Promise<Respuesta> =>
  enviar(token, 'POST', CONSULTAS, cuerpo, extra);
export const dar = (token: string | null, cuerpo: unknown, extra = {}): Promise<Respuesta> =>
  enviar(token, 'POST', CORTESIAS, cuerpo, extra);
export const avisos = (token: string | null, sede: string, resto = ''): Promise<Respuesta> =>
  enviar(token, 'GET', AVISOS + resto, undefined, { 'X-Gesthor-Sede': sede });

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  limpio(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_CORTESIAS);
}

/** Derechos y hechos por contar de los dos hoteles, sin RLS: igual antes y después de atacar. */
export async function fotoDerechos(): Promise<unknown> {
  const { hotelA, hotelB } = inject('entorno');
  const empresas = [[hotelA.empresaId, hotelB.empresaId]];
  return Promise.all([
    consultar('SELECT * FROM movimientos_derecho WHERE empresa_id = ANY($1) ORDER BY id', empresas),
    consultar(
      `SELECT id FROM plataforma.outbox WHERE empresa_id = ANY($1) AND tipo LIKE 'suscripciones.%' ORDER BY id`,
      empresas,
    ),
  ]);
}
export const limpiarDerechos = async (): Promise<void> => {
  const { hotelA, hotelB } = inject('entorno');
  await consultar('DELETE FROM movimientos_derecho WHERE empresa_id = ANY($1)', [
    [hotelA.empresaId, hotelB.empresaId],
  ]);
};

/** Pone una cortesía directo en la base, a nombre de esa operadora, que vence en `dias` (negativo: ya venció). */
export const sembrarCortesia = (
  hotel: Pick<HotelSembrado, 'empresaId' | 'sedeId'>,
  actor: string,
  dias: number,
  { modulo = 'servicios', origen = 'regalo' } = {},
): Promise<object[]> =>
  consultar(
    `INSERT INTO movimientos_derecho
       (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, motivo, solicitud_id, actor_id)
     VALUES ($1, $2, $3, 'otorgar', $4, now() - interval '40 days',
             now() + $5::int * interval '1 day' + interval '1 hour', 'Motivo secreto', gen_random_uuid(), $6)`,
    [hotel.empresaId, hotel.sedeId, modulo, origen, dias, actor],
  );

/**
 * La consola compilada con el catálogo de mañana: el mismo código y los mismos roles de la base que la API, con los
 * módulos a la venta, para atacar lo que hoy por HTTP se queda en el 409.
 */
export function consolaAbierta() {
  const conexion = conectarComoApp();
  const repositorio = new RepositorioDerechosPg({
    ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(conexion, ctx, trabajo),
  });
  const cambiar = new CambiarDerechos(repositorio, FUENTE);
  const consola = new CortesiasDeHotel(
    new BuscadorHotelesPg(crearEjecutorIdentidad(conexion)),
    new ConsultarCoberturas(repositorio, { ahora: () => new Date() }, ['servicios', 'lavanderia']),
    new DarCortesia(cambiar),
    new RetirarCortesia(cambiar),
  );
  return {
    /** «dado», el código del rechazo, o «falla: …» con el código de PostgreSQL si por HTTP sería un 500. */
    async dar(
      op: Sesion & { cuentaId: string },
      empresaId: string,
      { hotelId, sedeId, ...resto }: ReturnType<typeof cortesia>,
    ): Promise<string> {
      const sesion = { cuentaId: op.cuentaId, empresaId, sesionId: sidDe(op.token) };
      try {
        const r = await consola.otorgar(sesion, { hotelId, sedeId }, resto as never);
        return r.ok ? 'dado' : r.error.codigo;
      } catch (error) {
        return `falla: ${(error as { cause?: { code?: string } }).cause?.code ?? String(error)}`;
      }
    },
    cerrar: () => conexion.pool.end(),
  };
}

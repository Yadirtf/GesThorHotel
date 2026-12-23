import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import type { TipoEvento } from '../../src/compartido/dominio/tipos-evento';
import type { EventoPublicado } from '../../src/compartido/aplicacion/puertos/eventos';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { ProcesarImportacion } from '../../src/modulos/habitaciones/aplicacion/procesar-importacion';
import { ImportacionesPg } from '../../src/modulos/habitaciones/infraestructura/importaciones-pg';
import { manejadorImportaciones } from '../../src/modulos/habitaciones/infraestructura/manejador-importaciones';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { personalCon } from './apoyo-estados';
import { consultar, HABITACIONES, limpio, tipo, TIPOS } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import type { Empleado } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a la carga desde Excel (#78): la API de ataque arranca sin Redis y el manejador corre aquí. */
export const IMPORTACIONES = `${HABITACIONES}/importaciones`;
export const TIPO = 'Doble Ataque';
type Hotel = 'hotelA' | 'hotelB';

const FUGA_IMPORTACIONES =
  /importaciones_habitaciones|nombre_unico|jsonb|\b22P05\b|\b22P02\b|\b23505\b|\b23514\b|\b42501\b|huella|empresa_id|sede_id/;
export function sinRastro(r: Respuesta, estado: number, muestra: string): void {
  limpio(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_IMPORTACIONES);
}

export const fila = (numero: unknown, cambios: Record<string, unknown> = {}) => ({
  numero,
  tipo: TIPO as unknown,
  piso: null as unknown,
  ...cambios,
});
export const carga = (filas: readonly unknown[], importacionId: string = randomUUID()) => ({
  importacionId,
  filas,
});
export const subir = (llamar: Llamar, cuerpo: unknown): Promise<Respuesta> =>
  llamar('POST', IMPORTACIONES, cuerpo);
export const ver = (llamar: Llamar, id: string): Promise<Respuesta> =>
  llamar('GET', `${IMPORTACIONES}/${id}`);

/**
 * Una administradora nueva: sube seis por minuto cada cuenta. Su sesión se marca con segundo factor en la base, como si
 * hubiera escrito el código; que sin él no valga (#62) lo atacan otras pruebas.
 */
export async function admin(hotel: Hotel = 'hotelA', sede?: string): Promise<Empleado> {
  const e = await personalCon('administrador', hotel, sede);
  await consultar("UPDATE plataforma.sesiones SET metodo = 'otp' WHERE cuenta_id = $1", [
    e.cuentaId,
  ]);
  return e;
}

export async function conTipo(llamar: Llamar): Promise<string> {
  const t = tipo({ nombre: TIPO });
  limpio(await llamar('POST', TIPOS, t), 201, 'tipo');
  return t.tipoId;
}

export async function aceptada(llamar: Llamar, filas: readonly unknown[]): Promise<string> {
  const c = carga(filas);
  sinRastro(await subir(llamar, c), 202, 'aceptada');
  return c.importacionId;
}

const EMPRESAS = () => {
  const { hotelA, hotelB } = inject('entorno');
  return [hotelA.empresaId, hotelB.empresaId];
};
export async function limpiarImportaciones(): Promise<void> {
  await consultar('DELETE FROM importaciones_habitaciones WHERE empresa_id = ANY($1)', [
    EMPRESAS(),
  ]);
  await restaurarHoteles();
}

/** Cargas, inventario y eventos de los dos hoteles, sin RLS. */
export const fotoTodo = (): Promise<object[]> =>
  consultar(
    `${['importaciones_habitaciones', 'habitaciones', 'pisos', 'tipos_habitacion']
      .map((t) => `SELECT to_jsonb(x)::text AS f FROM ${t} x WHERE empresa_id = ANY($1)`)
      .join(' UNION ALL ')}
      UNION ALL SELECT id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo LIKE 'habitaciones.%' ORDER BY 1`,
    [EMPRESAS()],
  );

export const envejecerCarga = (id: string, minutos: number) =>
  consultar(
    'UPDATE importaciones_habitaciones SET creada_en = now() - make_interval(mins => $2) WHERE id = $1',
    [id, minutos],
  );

export interface Origen {
  readonly empresaId: string;
  readonly sedeId: string;
  readonly carga: unknown;
}
const evento = ({ empresaId, sedeId, carga: datos }: Origen): EventoPublicado => ({
  id: randomUUID(),
  empresaId,
  sedeId,
  usuarioId: randomUUID(),
  tipo: 'habitaciones.importacion-solicitada' satisfies TipoEvento,
  version: 1,
  carga: datos,
  ocurridoEn: new Date(),
});

/** Corre `trabajo` con un manejador como el de producción: gesthor_app, su propio turno y RLS. */
export async function conManejador<T>(
  trabajo: (m: ReturnType<typeof manejadorImportaciones>) => Promise<T>,
): Promise<T> {
  const app = conectarComoApp();
  const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(app, ctx, t) };
  const SIN_REPORTAR = { reportarError: () => undefined, reportarAlerta: () => undefined };
  const reloj = { ahora: () => new Date() };
  try {
    return await trabajo(
      manejadorImportaciones(
        new ProcesarImportacion(new ImportacionesPg(ejecutor), reloj, randomUUID, SIN_REPORTAR),
      ),
    );
  } finally {
    await app.pool.end();
  }
}
export const entregar = (origen: Origen): Promise<void> =>
  conManejador((m) => m.manejar(evento(origen)));

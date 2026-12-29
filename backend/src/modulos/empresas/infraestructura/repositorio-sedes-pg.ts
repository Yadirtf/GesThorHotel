import { fallo, lugarDeMunicipio, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CambiosSedes, RepositorioSedes } from '../aplicacion/puertos/sedes';
import {
  type CambiosSede,
  type CodigoErrorSede,
  type ErrorSede,
  errorSede,
  type EstadoSede,
  type Sede,
} from '../dominio/sede';
import { leerMiembro } from './repositorio-equipo-pg';

type FilaSede = {
  id: string;
  nombre: string;
  municipio_codigo: string | null;
  rnt: string | null;
  estado: EstadoSede;
};

const SEDES = sql`SELECT id, nombre, municipio_codigo, rnt, estado FROM sedes ORDER BY creada_en, id`;

const aSede = (f: FilaSede): Sede => ({
  sedeId: f.id,
  nombre: f.nombre,
  municipioCodigo: f.municipio_codigo,
  rnt: f.rnt,
  estado: f.estado,
});

/**
 * `ciudad` se sigue escribiendo, derivada del código, mientras alguna versión desplegada la lea (paso 1 de 2 de
 * la migración 0014). El dominio ya validó el código: si no tiene nombre es un error de programación.
 */
const ciudadDe = (codigo: string): string => {
  const lugar = lugarDeMunicipio(codigo);
  if (!lugar) throw new Error(`Municipio sin nombre: ${codigo}`);
  return lugar;
};

/** Sedes en PostgreSQL, con gesthor_app y RLS por empresa (ADR-0005). */
export class RepositorioSedesPg implements RepositorioSedes {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  listar(contexto: ContextoEmpresa): Promise<readonly Sede[]> {
    return this.ejecutor.ejecutar(contexto, async (tx) => leerSedes(tx));
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosSedes) => Promise<Resultado<T, ErrorSede>>,
  ): Promise<Resultado<T, ErrorSede>> {
    try {
      return await this.ejecutor.ejecutar(contexto, async (tx) => {
        // El mismo bloqueo que el equipo y las invitaciones (#170): los cambios de la empresa van de uno en uno.
        await tx.execute(
          sql`SELECT 1 FROM empresas WHERE empresa_id = ${contexto.empresaId} FOR NO KEY UPDATE`,
        );
        return trabajo(cambiosEn(tx));
      });
    } catch (causa) {
      const codigo = choqueConocido(causa);
      if (codigo) return fallo(errorSede(codigo));
      throw causa;
    }
  }
}

const CHOQUES: Readonly<Record<string, CodigoErrorSede>> = {
  // Disparador que pone el módulo de reservas (migración 0025, ADR-0014): no se desactiva con noches vendidas.
  sedes_con_noches_vendidas: 'sede.con_reservas',
  // Disparador del módulo de folios (migración 0052, ADR-0030).
  sedes_con_cajas_abiertas: 'sede.con_cajas_abiertas',
  // Y el de las empresas que le deben (migración 0055, ADR-0033).
  sedes_con_cuentas_por_cobrar: 'sede.con_cuentas_por_cobrar',
  sedes_nombre_unico: 'sede.nombre_repetido',
  sedes_rnt_unico: 'sede.rnt_repetido',
  sedes_pkey: 'sede.id_en_uso',
};

const CODIGOS: readonly unknown[] = ['23505', '23503'];

/** La base es la última palabra: su choque se traduce al error que ya conoce la pantalla. */
function choqueConocido(causa: unknown): CodigoErrorSede | null {
  const origen = (causa as { cause?: { code?: unknown; constraint?: unknown } }).cause;
  if (!CODIGOS.includes(origen?.code) || typeof origen?.constraint !== 'string') return null;
  return CHOQUES[origen.constraint] ?? null;
}

async function leerSedes(tx: Transaccion): Promise<readonly Sede[]> {
  const { rows } = await tx.execute<FilaSede>(SEDES);
  return rows.map(aSede);
}

function cambiosEn(tx: Transaccion): CambiosSedes {
  return {
    miembro: (miembroId) => leerMiembro(tx, miembroId),
    sedes: () => leerSedes(tx),
    async crear(sedeId, datos) {
      await tx.execute(sql`
        INSERT INTO sedes (empresa_id, id, nombre, municipio_codigo, ciudad, rnt)
        VALUES (public.app_empresa_id(), ${sedeId}, ${datos.nombre}, ${datos.municipioCodigo},
                ${ciudadDe(datos.municipioCodigo)}, ${datos.rnt})`);
    },
    async actualizar(sedeId, cambios: CambiosSede) {
      const asignaciones = [
        cambios.nombre !== undefined && sql`nombre = ${cambios.nombre}`,
        cambios.municipioCodigo !== undefined &&
          sql`municipio_codigo = ${cambios.municipioCodigo}, ciudad = ${ciudadDe(cambios.municipioCodigo)}`,
        cambios.rnt !== undefined && sql`rnt = ${cambios.rnt}`,
      ].filter((a) => a !== false);
      if (asignaciones.length === 0) return;
      await tx.execute(
        sql`UPDATE sedes SET ${sql.join(asignaciones, sql`, `)} WHERE id = ${sedeId}`,
      );
    },
    async cambiarEstado(sedeId, estado) {
      await tx.execute(sql`UPDATE sedes SET estado = ${estado} WHERE id = ${sedeId}`);
    },
    async conInvitacionesPendientes(sedeId) {
      const { rows } = await tx.execute(sql`
        SELECT 1 FROM invitaciones
         WHERE estado = 'pendiente'
           AND roles @> jsonb_build_array(jsonb_build_object('sedeId', ${sedeId}::text))
         LIMIT 1`);
      return rows.length > 0;
    },
    registrar: (evento) => registrarEventos(tx, [evento]),
  };
}

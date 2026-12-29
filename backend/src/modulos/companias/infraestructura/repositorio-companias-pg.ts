import { fallo, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  ChoqueDeBase,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CambiosCompanias, RepositorioCompanias } from '../aplicacion/puertos/companias';
import type { NombresCompanias } from '../aplicacion/puertos/nombres-companias';
import type { Busqueda } from '../dominio/busqueda';
import type { Compania } from '../dominio/compania';
import { errorCompanias, type ErrorCompanias } from '../dominio/errores-companias';
import { buscarCompanias, EN_EMPRESA, leerUna } from './leer-companias-pg';

/** Compañías en PostgreSQL (#92), con gesthor_app y RLS por empresa: las ven todas las sedes. */
export class RepositorioCompaniasPg implements RepositorioCompanias {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa, companiaId: string): Promise<Compania | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerUna(tx, sql`id = ${companiaId}`),
    );
  }

  buscar(
    contexto: ContextoEmpresa,
    busqueda: Busqueda & { readonly archivadas: boolean },
    maximo: number,
  ): Promise<{ halladas: readonly Compania[]; hayArchivadas: boolean }> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const halladas = await buscarCompanias(tx, busqueda, maximo);
      const { rowCount } = await tx.execute(
        sql`SELECT 1 FROM companias WHERE ${EN_EMPRESA} AND archivada LIMIT 1`,
      );
      return { halladas, hayArchivadas: rowCount === 1 };
    });
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosCompanias) => Promise<Resultado<T, ErrorCompanias>>,
  ): Promise<Resultado<T, ErrorCompanias>> {
    try {
      return await this.ejecutor.ejecutar(contexto, (tx) => trabajo(cambiosEn(tx)));
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) return fallo(errorCompanias('compania.con_saldo'));
      throw causa;
    }
  }
}

export class NombresCompaniasPg implements NombresCompanias {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(
    contexto: ContextoEmpresa,
    companiaIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>> {
    // Casi ninguna página de la actividad las nombra: sin ellas no se va a la base.
    if (companiaIds.length === 0) return Promise.resolve(new Map());
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<{ id: string; nombre: string }>(sql`
        SELECT id, razon_social AS nombre FROM companias
         WHERE ${EN_EMPRESA} AND id = ANY(${sql.param([...companiaIds])}::uuid[])`);
      return new Map(rows.map((f) => [f.id, f.nombre]));
    });
  }
}

const cambiosEn = (tx: Transaccion): CambiosCompanias => ({
  leer: (companiaId) => leerUna(tx, sql`id = ${companiaId} FOR UPDATE`),
  porNit: (nit) => leerUna(tx, sql`nit = ${nit}`),
  async cuantas() {
    const { rows } = await tx.execute<{ cuantas: number }>(
      sql`SELECT count(*)::int AS cuantas FROM companias WHERE ${EN_EMPRESA}`,
    );
    return rows[0]?.cuantas ?? 0;
  },
  async crear({ companiaId, nit, razonSocial, correo, telefono, credito }) {
    const { rowCount } = await tx.execute(sql`
      INSERT INTO companias (empresa_id, id, nit, razon_social, correo, telefono, plazo_dias, cupo)
      VALUES (public.app_empresa_id(), ${companiaId}, ${nit.base}, ${razonSocial}, ${correo}, ${telefono},
              ${credito?.plazoDias ?? null}, ${credito?.cupo?.aTexto() ?? null})
      ON CONFLICT DO NOTHING`);
    return rowCount === 1;
  },
  async guardar({ companiaId, razonSocial, correo, telefono, credito, archivada }) {
    // Lo que debe lo sabe folios, en todas las sedes: lo comprueba la base al archivarla (#101, ADR-0033).
    const actualizar = tx.execute(sql`
      UPDATE companias
         SET razon_social = ${razonSocial}, correo = ${correo}, telefono = ${telefono},
             plazo_dias = ${credito?.plazoDias ?? null}, cupo = ${credito?.cupo?.aTexto() ?? null},
             archivada = ${archivada}, version = version + 1
       WHERE ${EN_EMPRESA} AND id = ${companiaId}`);
    const { rowCount } = await traducirChoques(actualizar, { companias_con_saldo: 'con_saldo' });
    if (rowCount !== 1) throw new Error('La compañía bloqueada desapareció');
  },
  registrar: (evento) => registrarEventos(tx, [evento]),
});

import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type {
  DatosSesionNueva,
  RepositorioSesiones,
  ResultadoRotacion,
  SesionAbierta,
} from '../aplicacion/puertos/sesiones';
import type { ReclamosAcceso } from '../dominio/acceso';
import { huella } from './huella';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;
// Códigos de plataforma.abrir_sesion (migración 0005).
const ELEGIR_EMPRESA = 'GT001';
const SIN_PERMISO = '42501';

/** Sesiones por las funciones de gesthor_identidad (0005). El refresh viaja como su SHA-256. */
export class SesionesPg implements RepositorioSesiones {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async abrir(
    datos: DatosSesionNueva,
  ): Promise<Resultado<SesionAbierta, 'sin-acceso' | 'elegir-empresa'>> {
    try {
      const fila = await this.ejecutor.ejecutar(
        { cuentaId: datos.cuentaId, empresaId: null },
        async (tx) => {
          const { rows } = await tx.execute<{ sid: string; empresa: string }>(sql`
            SELECT sid, empresa FROM plataforma.abrir_sesion(${datos.cuentaId}::uuid,
              ${datos.empresaId}::uuid, ${huella(datos.refresh)}, ${datos.ip}, ${datos.agente})`);
          return rows[0];
        },
      );
      if (!fila) throw new Error('abrir_sesion no devolvió la sesión');
      return exito({ sesionId: fila.sid, empresaId: fila.empresa });
    } catch (causa) {
      const codigo = (causa as { cause?: { code?: unknown } }).cause?.code;
      if (codigo === ELEGIR_EMPRESA) return fallo('elegir-empresa');
      if (codigo === SIN_PERMISO) return fallo('sin-acceso');
      throw causa;
    }
  }

  async rotar(refreshActual: string, refreshNuevo: string): Promise<ResultadoRotacion> {
    const fila = await this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<{
        resultado: 'rotada' | 'gracia' | 'reuso' | 'invalida';
        sid: string | null;
        cuenta: string | null;
        empresa: string | null;
      }>(sql`SELECT resultado, sid, cuenta, empresa
             FROM plataforma.rotar_sesion(${huella(refreshActual)}, ${huella(refreshNuevo)})`);
      return rows[0];
    });
    if (fila?.resultado === 'rotada' && fila.sid && fila.cuenta && fila.empresa) {
      return {
        tipo: 'rotada',
        sesion: { sesionId: fila.sid, cuentaId: fila.cuenta, empresaId: fila.empresa },
      };
    }
    return { tipo: fila?.resultado === 'rotada' ? 'invalida' : (fila?.resultado ?? 'invalida') };
  }

  async cerrar(refresh: string): Promise<void> {
    await this.ejecutor.ejecutar(SIN_CONTEXTO, (tx) =>
      tx.execute(sql`SELECT plataforma.cerrar_sesion(${huella(refresh)})`),
    );
  }

  vigente(reclamos: ReclamosAcceso): Promise<boolean> {
    return this.ejecutor.ejecutar(
      { cuentaId: reclamos.cuentaId, empresaId: reclamos.empresaId },
      async (tx) => {
        const { rows } = await tx.execute<{ vigente: boolean }>(
          sql`SELECT plataforma.sesion_vigente(${reclamos.sesionId}::uuid) AS vigente`,
        );
        return rows[0]?.vigente === true;
      },
    );
  }
}

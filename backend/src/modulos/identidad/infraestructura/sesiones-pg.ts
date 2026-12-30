import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type {
  DatosSesionNueva,
  RepositorioSesiones,
  ResultadoRotacion,
  SesionAbierta,
  SesionEnCurso,
} from '../aplicacion/puertos/sesiones';
import type { MetodoAcceso, ReclamosAcceso } from '../dominio/acceso';
import { atarSesion } from './atar-sesion';
import { huella } from './huella';
import { esRechazoDe } from '../../../compartido/infraestructura/base-datos/rechazo';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;
// Códigos de plataforma.abrir_sesion (migración 0005).
const ELEGIR_EMPRESA = 'GT001';
// Migración 0012: la cuenta debe dar el código.
const SEGUNDO_FACTOR = 'GT003';

/** Fila de rotar_sesion. Es un `type` porque Drizzle exige un Record. */
type FilaRotacion = {
  resultado: 'rotada' | 'gracia' | 'reuso' | 'invalida';
  sid: string | null;
  cuenta: string | null;
  empresa: string | null;
  metodo: MetodoAcceso | null;
  rotacion: number | null;
};

/**
 * Sesiones por las funciones de gesthor_identidad (0005). El refresh viaja como su SHA-256. Abrir, rotar y
 * cerrar van con `sesion` (rol gesthor_sesion); comprobar la sesión de cada petición, con `app` (gesthor_app).
 */
export class SesionesPg implements RepositorioSesiones {
  constructor(
    private readonly sesion: EjecutorIdentidad,
    private readonly app: EjecutorIdentidad,
  ) {}

  async abrir(
    datos: DatosSesionNueva,
  ): Promise<Resultado<SesionAbierta, 'sin-acceso' | 'elegir-empresa' | 'segundo-factor'>> {
    try {
      const fila = await this.sesion.ejecutar(
        { cuentaId: datos.cuentaId, empresaId: null },
        async (tx) => {
          const { rows } = await tx.execute<{ sid: string; empresa: string }>(sql`
            SELECT sid, empresa FROM plataforma.abrir_sesion(${datos.cuentaId}::uuid,
              ${datos.empresaId}::uuid, ${huella(datos.refresh)}, ${datos.metodo}, ${datos.ip},
              ${datos.agente})`);
          await atarSesion(tx, rows[0]?.sid ?? null, datos.dispositivo);
          return rows[0];
        },
      );
      if (!fila) throw new Error('abrir_sesion no devolvió la sesión');
      return exito({ sesionId: fila.sid, empresaId: fila.empresa });
    } catch (causa) {
      const codigo = (causa as { cause?: { code?: unknown } }).cause?.code;
      if (codigo === ELEGIR_EMPRESA) return fallo('elegir-empresa');
      if (esRechazoDe('abrir_sesion', causa)) return fallo('sin-acceso');
      if (codigo === SEGUNDO_FACTOR) return fallo('segundo-factor');
      throw causa;
    }
  }

  async rotar(refreshActual: string, refreshNuevo: string): Promise<ResultadoRotacion> {
    const fila = await this.sesion.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<FilaRotacion>(sql`
        SELECT resultado, sid, cuenta, empresa, metodo, rotacion
          FROM plataforma.rotar_sesion(${huella(refreshActual)}, ${huella(refreshNuevo)})`);
      return rows[0];
    });
    if (!fila) return { tipo: 'invalida' };
    const { resultado, sid, cuenta, empresa, metodo, rotacion } = fila;
    if (resultado !== 'rotada') return { tipo: resultado };
    if (!sid || !cuenta || !empresa || !metodo || !rotacion) return { tipo: 'invalida' };
    return {
      tipo: 'rotada',
      sesion: { sesionId: sid, cuentaId: cuenta, empresaId: empresa, metodo, rotacion },
    };
  }

  async cerrar(refresh: string): Promise<void> {
    await this.sesion.ejecutar(SIN_CONTEXTO, (tx) =>
      tx.execute(sql`SELECT plataforma.cerrar_sesion(${huella(refresh)})`),
    );
  }

  enCurso(reclamos: ReclamosAcceso, cuentaUso = true): Promise<SesionEnCurso | null> {
    return this.app.ejecutar(
      { cuentaId: reclamos.cuentaId, empresaId: reclamos.empresaId },
      async (tx) => {
        const { rows } = await tx.execute<{
          dispositivo: string | null;
          sede_dispositivo: string | null;
        }>(
          sql`SELECT dispositivo, sede_dispositivo FROM plataforma.sesion_en_curso(${reclamos.sesionId}::uuid, ${cuentaUso}::boolean, ${reclamos.rotacion ?? null}::integer)`,
        );
        const [fila] = rows;
        if (!fila) return null;
        return { dispositivo: fila.dispositivo, sedeDispositivo: fila.sede_dispositivo };
      },
    );
  }
}

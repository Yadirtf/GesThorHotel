import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import { esRechazoDe } from '../../../compartido/infraestructura/base-datos/rechazo';
import { anotarSoporte } from '../../../compartido/infraestructura/observabilidad/contexto-peticion';
import type {
  ContextoCuenta,
  PruebaReautenticacion,
} from '../aplicacion/puertos/gestion-segundo-factor';
import type { RepositorioSoportes, SoporteAbierto } from '../aplicacion/puertos/soportes';
import type { ReclamosAcceso } from '../dominio/acceso';
import { argumentosPrueba } from './gestion-segundo-factor-pg';

/** Dato que la función rechaza: solo puede ser el motivo. */
const MOTIVO = '22023';

type Fila = {
  resultado: 'abierto' | 'hotel' | 'reautenticacion';
  acceso: string | null;
  hotel: string | null;
  vence: Date | string | null;
};

/** Abrir y cerrar van con `sesion` (gesthor_sesion); comprobarlo en cada petición, con `app` (gesthor_app). */
export class SoportesPg implements RepositorioSoportes {
  constructor(
    private readonly sesion: EjecutorIdentidad,
    private readonly app: EjecutorIdentidad,
  ) {}

  async abrir(
    ctx: ContextoCuenta,
    { hotelId, motivo }: { readonly hotelId: string; readonly motivo: string },
    prueba: PruebaReautenticacion,
  ): Promise<SoporteAbierto | 'hotel' | 'reautenticacion' | 'sin-permiso' | 'motivo'> {
    try {
      const fila = await this.sesion.ejecutar(ctx, async (tx) => {
        const { rows } = await tx.execute<Fila>(
          sql`SELECT resultado, acceso, hotel, vence FROM plataforma.abrir_soporte(${ctx.sesionId}::uuid,
                ${hotelId}::uuid, ${motivo}, ${argumentosPrueba(ctx, prueba)})`,
        );
        return rows[0];
      });
      if (!fila) throw new Error('abrir_soporte no respondió');
      if (fila.resultado !== 'abierto') return fila.resultado;
      const { acceso, hotel, vence } = fila;
      if (!acceso || !hotel || !vence) throw new Error('abrir_soporte respondió incompleto');
      return { accesoId: acceso, hotel, venceEn: new Date(vence) };
    } catch (causa) {
      if (esRechazoDe('abrir_soporte', causa)) return 'sin-permiso';
      if ((causa as { cause?: { code?: unknown } }).cause?.code === MOTIVO) return 'motivo';
      throw causa;
    }
  }

  async cerrar(ctx: ContextoCuenta, accesoId: string | null): Promise<boolean> {
    try {
      await this.sesion.ejecutar(ctx, (tx) =>
        tx.execute(sql`SELECT plataforma.cerrar_soporte(${ctx.sesionId}::uuid, ${accesoId}::uuid)`),
      );
      return true;
    } catch (causa) {
      if (esRechazoDe('cerrar_soporte', causa)) return false;
      throw causa;
    }
  }

  enCurso({ cuentaId, empresaId, sesionId }: ReclamosAcceso): Promise<boolean> {
    // Antes de preguntar: así ninguna transacción de esta petición, ni esta, puede escribir ni ver huéspedes.
    anotarSoporte(sesionId);
    return this.app.ejecutar({ cuentaId, empresaId }, async (tx) => {
      const { rows } = await tx.execute<{ vive: boolean }>(
        sql`SELECT plataforma.soporte_en_curso(${sesionId}::uuid) AS vive`,
      );
      return rows[0]?.vive === true;
    });
  }
}

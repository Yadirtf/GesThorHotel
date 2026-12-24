import { sql } from 'drizzle-orm';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import { esRechazoDe } from '../../../compartido/infraestructura/base-datos/rechazo';
import type { ConteoPasos } from '../aplicacion/puertos/conteo-pasos';
import { type Conversion, type Paso, PASOS, type Periodo } from '../dominio/pasos';

/** Se venció la espera por la fila. Si otro aviso llega a la vez, PostgreSQL la cuenta como cancelada (57014); una
 * consulta lenta trae el mismo código, pero lo dice. */
function filaOcupada(causa: unknown): boolean {
  const { code, message = '' } =
    (causa as { cause?: { code?: unknown; message?: string } }).cause ?? {};
  return code === '55P03' || (code === '57014' && !message.includes('statement timeout'));
}

/** Los conteos con gesthor_app, que no ve la tabla: solo puede llamar las dos funciones (ADR-0022). */
export class ConteoPasosPg implements ConteoPasos {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async sumar(paso: Paso): Promise<boolean> {
    try {
      await this.ejecutor.ejecutar({ cuentaId: null, empresaId: null }, (tx) =>
        tx.execute(sql`SELECT plataforma.contar_paso(${paso})`),
      );
      return true;
    } catch (causa) {
      if (filaOcupada(causa)) return false;
      throw causa;
    }
  }

  async totales(
    { cuentaId, empresaId, sesionId }: SesionDeOperador,
    dias: Periodo,
  ): Promise<Conversion | 'sin-permiso'> {
    try {
      const { rows } = await this.ejecutor.ejecutar({ cuentaId, empresaId }, (tx) =>
        tx.execute<{ paso: Paso; veces: string }>(
          sql`SELECT paso, veces FROM plataforma.leer_conversion(${sesionId}::uuid, ${dias})`,
        ),
      );
      const veces = new Map(rows.map((f) => [f.paso, Number(f.veces)]));
      return Object.fromEntries(PASOS.map((p) => [p, veces.get(p) ?? 0])) as Record<Paso, number>;
    } catch (causa) {
      if (esRechazoDe('leer_conversion', causa)) return 'sin-permiso';
      throw causa;
    }
  }
}

import { exito } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { estaVencida, FALLO_VENCIDA } from '../dominio/importacion';
import { prepararImportacion } from '../dominio/politica-importacion';
import type { RepositorioImportaciones } from './puertos/importaciones';

/**
 * Crea en una sola transacción las habitaciones de una carga pendiente (#78). Entregarla dos veces no repite nada:
 * la segunda la encuentra terminada. Un problema de los datos la deja fallida; solo una falla técnica se reintenta.
 */
export class ProcesarImportacion {
  constructor(
    private readonly importaciones: RepositorioImportaciones,
    private readonly reloj: Reloj,
    private readonly nuevoId: () => string,
  ) {}

  async ejecutar(contexto: ContextoEmpresa, importacionId: string): Promise<void> {
    const resultado = await this.importaciones.cambiar(contexto, async (c, actual) => {
      const carga = await c.porProcesar(importacionId);
      if (!carga) return exito(undefined);
      const ahora = this.reloj.ahora();
      if (estaVencida(carga, ahora)) {
        await c.terminar(importacionId, { fallos: [FALLO_VENCIDA] });
        return exito(undefined);
      }
      const valida = prepararImportacion(carga.filas, actual, this.nuevoId);
      if (!valida.ok) {
        await c.terminar(importacionId, { fallos: valida.error });
        return exito(undefined);
      }
      const { pisos, habitaciones } = valida.valor;
      if (habitaciones.length > 0) {
        for (const piso of pisos) await c.crearPiso(piso);
        await c.crearHabitaciones(habitaciones);
        await c.registrar({
          tipo: 'habitaciones.importadas',
          ocurridoEn: ahora,
          carga: { importacionId, creadas: habitaciones.length, pisosCreados: pisos.length },
        });
      }
      await c.terminar(importacionId, { creadas: habitaciones.length });
      return exito(undefined);
    });
    if (!resultado.ok) throw new Error(`No se pudo procesar la carga: ${resultado.error.codigo}`);
  }
}

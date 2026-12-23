import { exito } from '@gesthor/dominio';
import type { ReportadorErrores } from '../../../compartido/aplicacion/puertos/reportador-errores';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { estaVencida, FALLO_NOMBRES, FALLO_VENCIDA } from '../dominio/importacion';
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
    private readonly reportador: ReportadorErrores,
  ) {}

  async ejecutar(contexto: ContextoEmpresa, importacionId: string): Promise<void> {
    const resultado = await this.crear(contexto, importacionId);
    if (resultado.ok) {
      if (resultado.valor === 'vencida') this.avisar('vencida', contexto, importacionId);
      return;
    }
    // La transacción que chocó no dejó nada escrito: el motivo se guarda en otra.
    this.avisar('nombres-parecidos', contexto, importacionId);
    await this.importaciones.cambiar(contexto, async (c) => {
      if (await c.porProcesar(importacionId)) {
        await c.terminar(importacionId, { fallos: [FALLO_NOMBRES] });
      }
      return exito(undefined);
    });
  }

  private crear(contexto: ContextoEmpresa, importacionId: string) {
    return this.importaciones.cambiar<'procesada' | 'vencida'>(contexto, async (c, actual) => {
      const carga = await c.porProcesar(importacionId);
      if (!carga) return exito('procesada');
      const ahora = this.reloj.ahora();
      if (estaVencida(carga, ahora)) {
        await c.terminar(importacionId, { fallos: [FALLO_VENCIDA] });
        return exito('vencida');
      }
      const valida = prepararImportacion(carga.filas, actual, this.nuevoId);
      if (!valida.ok) {
        await c.terminar(importacionId, { fallos: valida.error });
        return exito('procesada');
      }
      const { pisos, habitaciones } = valida.valor;
      if (habitaciones.length > 0) {
        await c.crearPisos(pisos);
        await c.crearHabitaciones(habitaciones);
        await c.registrar({
          tipo: 'habitaciones.importadas',
          ocurridoEn: ahora,
          carga: { importacionId, creadas: habitaciones.length, pisosCreados: pisos.length },
        });
      }
      await c.terminar(importacionId, { creadas: habitaciones.length });
      return exito('procesada');
    });
  }

  /** Solo identificadores: lo que decía el archivo no sale de la base. */
  private avisar(motivo: string, { empresaId }: ContextoEmpresa, importacionId: string): void {
    this.reportador.reportarAlerta('Una carga de habitaciones no se pudo crear', {
      motivo,
      empresaId,
      importacionId,
    });
  }
}

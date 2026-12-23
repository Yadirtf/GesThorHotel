import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { ReportadorErrores } from '../../../compartido/aplicacion/puertos/reportador-errores';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorImportacion, errorImportacion } from '../dominio/errores-importacion';
import {
  comoSeVe,
  estaDemorada,
  FALLO_VENCIDA,
  type FilaImportada,
  type Importacion,
  RETENCION_MS,
} from '../dominio/importacion';
import { prepararImportacion } from '../dominio/politica-importacion';
import type { RepositorioImportaciones } from './puertos/importaciones';

/**
 * Recibe las habitaciones de un Excel (#78): si algo está mal lo dice por fila y no guarda nada; si todo está bien
 * deja la carga pendiente y publica el evento que la procesa. Repetir la petición responde igual.
 */
export class SolicitarImportacion {
  constructor(
    private readonly importaciones: RepositorioImportaciones,
    private readonly reloj: Reloj,
    private readonly nuevoId: () => string,
    private readonly reportador: ReportadorErrores,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    { importacionId, filas }: { importacionId: string; filas: readonly FilaImportada[] },
  ): Promise<Resultado<Importacion, ErrorImportacion>> {
    return this.importaciones.cambiar(contextoDe(solicitante), async (c, actual) => {
      const ahora = this.reloj.ahora();
      // Antes de validar: un reintento después de terminar encontraría todas las habitaciones ya creadas.
      const previa = await c.buscar(importacionId, filas);
      if (previa) {
        return previa.mismasFilas
          ? exito(comoSeVe(previa.importacion, ahora))
          : fallo(errorImportacion('importacion.id_en_uso'));
      }
      const enCurso = await c.pendiente();
      if (enCurso && !estaDemorada(enCurso, ahora)) {
        return fallo(errorImportacion('importacion.en_curso'));
      }
      const valida = prepararImportacion(filas, actual, this.nuevoId);
      if (!valida.ok) return fallo(errorImportacion('importacion.filas_invalidas', valida.error));
      if (valida.valor.habitaciones.length === 0) {
        return fallo(errorImportacion('importacion.nada_por_crear'));
      }
      // La demorada ya no se va a esperar: si su evento llega después, la encuentra terminada.
      if (enCurso) {
        await c.terminar(enCurso.importacionId, { fallos: [FALLO_VENCIDA] });
        // Una demorada casi siempre es la cola apagada o caída: que se sepa antes de que llame el hotel.
        this.reportador.reportarAlerta('Una carga de habitaciones se demoró y se reemplazó', {
          empresaId: solicitante.empresaId,
          importacionId: enCurso.importacionId,
        });
      }
      await c.retirarViejas(new Date(ahora.getTime() - RETENCION_MS));
      await c.guardar({ importacionId, creadaEn: ahora }, filas);
      await c.registrar({
        tipo: 'habitaciones.importacion-solicitada',
        ocurridoEn: ahora,
        carga: { importacionId, cuantas: filas.length },
      });
      return exito({
        importacionId,
        estado: 'pendiente',
        cuantas: filas.length,
        creadas: null,
        fallos: [],
        creadaEn: ahora,
      });
    });
  }
}

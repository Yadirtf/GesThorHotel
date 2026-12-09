import { Injectable } from '@nestjs/common';
import type { ManejadorEvento } from '../../aplicacion/puertos/eventos';

/** `<modulo>.<reaccion>`: el mismo formato que la base exige en plataforma.entregas. */
const NOMBRE = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;

/**
 * Donde cada módulo suscribe sus manejadores, en su onModuleInit. Se cierra cuando arrancan las colas:
 * registrar después lanza, en vez de quedar ignorado sin aviso.
 */
@Injectable()
export class RegistroManejadores {
  private readonly manejadores = new Map<string, ManejadorEvento>();
  private cerrado = false;

  registrar(manejador: ManejadorEvento): void {
    if (this.cerrado)
      throw new Error('Los manejadores se registran en onModuleInit, antes de arrancar');
    if (!NOMBRE.test(manejador.nombre) || manejador.nombre.length > 100) {
      throw new Error(
        `Nombre de manejador inválido: ${manejador.nombre} (usa <modulo>.<reaccion>)`,
      );
    }
    if (this.manejadores.has(manejador.nombre)) {
      throw new Error(`Ya hay un manejador de eventos llamado ${manejador.nombre}`);
    }
    this.manejadores.set(manejador.nombre, manejador);
  }

  /** Cierra el registro y devuelve los manejadores. */
  cerrar(): readonly ManejadorEvento[] {
    this.cerrado = true;
    return [...this.manejadores.values()];
  }
}

/** Nombres de los manejadores suscritos a cada tipo. */
export function suscripciones(
  manejadores: readonly ManejadorEvento[],
): (tipo: string) => readonly string[] {
  const porTipo = new Map<string, string[]>();
  for (const { nombre, tipos } of manejadores) {
    for (const tipo of tipos) porTipo.set(tipo, [...(porTipo.get(tipo) ?? []), nombre]);
  }
  return (tipo) => porTipo.get(tipo) ?? [];
}

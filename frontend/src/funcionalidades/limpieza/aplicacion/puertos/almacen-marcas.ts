import type { Marca } from '../../dominio/marcas';

/** Lo que espera señal, guardado en el celular. */
export interface AlmacenMarcas {
  /** null si este navegador no deja guardar. */
  readonly leer: () => Promise<readonly Marca[] | null>;
  /** Quita unas y pone otra, todo o nada. false si no se pudo. */
  readonly cambiar: (quitar: readonly string[], poner: Marca | null) => Promise<boolean>;
  /** Anota que va a salir, solo si sigue guardada: otra pestaña pudo quitarla. null si no se pudo saber. */
  readonly intentar: (marca: Marca) => Promise<boolean | null>;
  /** Quita la que aún no ha salido de ninguna pestaña. false si ya salió o ya no está; null si no se pudo saber. */
  readonly retirar: (id: string) => Promise<boolean | null>;
  /** Una pestaña a la vez. Si otra ya está enviando, no hace nada. */
  readonly enTurno: (trabajo: () => Promise<void>) => Promise<void>;
}

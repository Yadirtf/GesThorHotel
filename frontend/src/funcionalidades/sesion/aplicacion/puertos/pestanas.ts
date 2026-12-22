/** Lo que comparten las pestañas de este navegador sobre la sesión (#203). Nunca un dato de la persona. */
export interface Pestanas {
  /** Cuándo se usó por última vez el dispositivo, en cualquiera de ellas. */
  readonly ultimoUso: () => number | null;
  readonly anotarUso: (momento: number) => void;
  /** Le dice a las demás que la sesión se cerró, para que no dejen a la vista lo que tenían cargado. */
  readonly avisarCierre: () => void;
  /** Llama cuando otra la cerró, también si esta estaba congelada. Devuelve cómo dejar de escuchar. */
  readonly alCerrarOtra: (accion: () => void) => () => void;
  /** Un cierre que la API no confirmó: la cookie puede seguir viva y no se debe recuperar la sesión con ella. */
  readonly cierrePendiente: () => boolean;
  readonly fijarCierrePendiente: (pendiente: boolean) => void;
}

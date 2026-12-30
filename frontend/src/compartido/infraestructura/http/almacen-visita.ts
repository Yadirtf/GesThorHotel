/**
 * El acceso de soporte abierto en esta pestaña (#118, ADR-0044). Su token vive aparte del de la sesión, y solo en memoria:
 * la sesión de quien mira se sigue renovando sola y, al salir, basta con soltar este.
 */
export type SucesoVisita =
  /** La API ya no acepta el token: venció, o se cerró desde otro lado. */
  | 'terminada'
  /** Se intentó guardar algo. No salió a la red. */
  | 'no-permitido';

export interface AlmacenVisita {
  /** El token para mirar el hotel; null si no se está dando soporte. */
  readonly leer: () => string | null;
  readonly abrir: (token: string) => void;
  readonly soltar: () => void;
  readonly avisar: (suceso: SucesoVisita) => void;
  /** Devuelve cómo dejar de escuchar. */
  readonly escuchar: (oyente: (suceso: SucesoVisita) => void) => () => void;
}

export function crearAlmacenVisita(): AlmacenVisita {
  let token: string | null = null;
  const oyentes = new Set<(suceso: SucesoVisita) => void>();
  return {
    leer: () => token,
    abrir: (nuevo) => {
      token = nuevo;
    },
    soltar: () => {
      token = null;
    },
    avisar: (suceso) => {
      for (const oyente of oyentes) oyente(suceso);
    },
    escuchar: (oyente) => {
      oyentes.add(oyente);
      return () => {
        oyentes.delete(oyente);
      };
    },
  };
}

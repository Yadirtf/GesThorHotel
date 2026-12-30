/** Con qué acceso se lee: abrirlo cambia de hotel toda la app, y soltarlo la devuelve a la sesión de siempre. */
export interface CanalVisita {
  readonly abrir: (token: string) => void;
  readonly soltar: () => void;
  /** `terminada`: la API ya no lo acepta. `no-permitido`: se intentó guardar algo. */
  readonly escuchar: (oyente: (suceso: 'terminada' | 'no-permitido') => void) => () => void;
}

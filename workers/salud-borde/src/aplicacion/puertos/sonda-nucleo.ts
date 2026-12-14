/** Hace una petición firmada al núcleo y devuelve lo que contestó, sin interpretarlo. */
export type RespuestaSonda =
  | { readonly tipo: 'respuesta'; readonly estadoHttp: number; readonly cuerpo: unknown }
  | { readonly tipo: 'sin-respuesta' };

export interface SondaNucleo {
  comprobar(): Promise<RespuestaSonda>;
}

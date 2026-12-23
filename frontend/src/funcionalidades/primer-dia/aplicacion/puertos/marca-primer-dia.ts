/** Lo único que se recuerda, y solo en este equipo: si la persona la dejó para después o si ya no hace falta. */
export type Marca = 'pausado' | 'listo';

export interface MarcaPrimerDia {
  readonly leer: (miembroId: string | null, sedeId: string) => Marca | null;
  /** null: se retoma. */
  readonly fijar: (miembroId: string | null, sedeId: string, marca: Marca | null) => void;
}

import type { Resultado } from '@gesthor/dominio';

import type { ErrorAcceso, MiAcceso } from '../../dominio/acceso';

export interface ServicioAcceso {
  readonly consultar: () => Promise<Resultado<MiAcceso, ErrorAcceso>>;
}

/**
 * Dónde queda la sede elegida. `activa` es la que viaja en cada petición (x-gesthor-sede); `guardada` es la
 * que eligió la última vez en este equipo para esa empresa, para no preguntarle cada mañana.
 */
export interface PreferenciaSede {
  readonly leer: () => string | null;
  readonly guardada: (empresaId: string) => string | null;
  readonly fijar: (empresaId: string, sedeId: string | null) => void;
}

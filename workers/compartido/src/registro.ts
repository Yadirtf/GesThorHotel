/** Niveles del registro estructurado que lee Workers Observability. */
export type NivelRegistro = 'info' | 'aviso' | 'error';

/** Campos del registro: solo ids, estados y tiempos; nunca datos personales ni secretos (Ley 1581). */
export type CamposRegistro = Readonly<Record<string, string | number | boolean | null>>;

export interface Registro {
  escribir(nivel: NivelRegistro, mensaje: string, campos?: CamposRegistro): void;
}

/** Una línea JSON por evento; Cloudflare la indexa por sus campos. */
export function crearRegistroConsola(servicio: string): Registro {
  return {
    escribir(nivel, mensaje, campos = {}) {
      const linea = JSON.stringify({ ...campos, nivel, servicio, mensaje });
      if (nivel === 'error') console.error(linea);
      else console.log(linea);
    },
  };
}

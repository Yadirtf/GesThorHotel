/** Campos del formulario, con la misma ruta que usa la API en `campos` de sus errores. */
export const CAMPOS_REGISTRO = [
  'empresa.nit',
  'empresa.razonSocial',
  'sede.nombre',
  'sede.departamento',
  'sede.ciudad',
  'sede.habitaciones',
  'dueno.nombre',
  'dueno.correo',
  'dueno.contrasena',
] as const;

export type CampoRegistro = (typeof CAMPOS_REGISTRO)[number];

/**
 * Lo que la persona escribe o elige, tal cual: todo es texto hasta validarlo. Departamento y ciudad
 * guardan códigos DIVIPOLA ('86' y '86885'); a la API viaja el nombre del lugar.
 */
export type ValoresRegistro = Readonly<Record<CampoRegistro, string>>;

/** Mensaje de error por campo; un campo sin entrada está bien. */
export type ErroresCampos = Partial<Record<CampoRegistro, string>>;

export const VALORES_VACIOS: ValoresRegistro = {
  'empresa.nit': '',
  'empresa.razonSocial': '',
  'sede.nombre': '',
  'sede.departamento': '',
  'sede.ciudad': '',
  'sede.habitaciones': '',
  'dueno.nombre': '',
  'dueno.correo': '',
  'dueno.contrasena': '',
};

/** Solicitud ya validada, con la forma que el registro necesita. */
export interface SolicitudRegistro {
  readonly empresa: { readonly nit: string; readonly razonSocial: string };
  readonly sede: {
    readonly nombre: string;
    /** Municipio y departamento, como "Villagarzón, Putumayo". */
    readonly ciudad: string;
    readonly habitaciones: number;
  };
  readonly dueno: { readonly nombre: string; readonly correo: string; readonly contrasena: string };
}

export function esCampoRegistro(valor: string): valor is CampoRegistro {
  return (CAMPOS_REGISTRO as readonly string[]).includes(valor);
}

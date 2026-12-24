import type { Resultado } from '@gesthor/dominio';

import type {
  AutorizacionDatos,
  Canal,
  DatosHuesped,
  DocumentoEscrito,
  Encontrados,
  ErrorHuespedes,
  Huesped,
  Permiso,
} from '../../dominio/huespedes';

type Respuesta<T> = Promise<Resultado<T, ErrorHuespedes>>;

/** Los huéspedes de la empresa: los mismos en todas sus sedes. */
export interface ServicioHuespedes {
  readonly autorizacion: () => Respuesta<AutorizacionDatos>;
  readonly definirContacto: (contacto: {
    readonly correo: string;
    readonly telefono: string;
  }) => Respuesta<AutorizacionDatos>;
  readonly buscar: (texto: string) => Respuesta<Encontrados>;
  /** Por el comienzo de los nombres o apellidos. */
  readonly buscarPorNombre: (nombre: string) => Respuesta<Encontrados>;
  readonly consultar: (huespedId: string) => Respuesta<Huesped>;
  readonly registrar: (
    huespedId: string,
    datos: DatosHuesped,
    permiso: Permiso,
  ) => Respuesta<Huesped>;
  /** Solo lo que cambió; null lo quita. */
  readonly corregir: (
    huespedId: string,
    version: number,
    cambios: Partial<DatosHuesped>,
  ) => Respuesta<Huesped>;
  /** Por cuál empresa viene; null la quita. */
  readonly asociar: (
    huespedId: string,
    version: number,
    companiaId: string | null,
  ) => Respuesta<Huesped>;
  readonly autorizar: (
    huespedId: string,
    /** `previa`: la decisión que se veía al preguntarle. */
    permiso: Permiso & { readonly previa: number },
  ) => Respuesta<Huesped>;
  readonly retirar: (huespedId: string, canal: Canal) => Respuesta<Huesped>;
  /** El número completo. Queda registrado quién lo vio. */
  readonly revelar: (huespedId: string) => Respuesta<DocumentoEscrito>;
}

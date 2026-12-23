import type { Lectura } from './use-lectura-en-vivo';

/** Lo que necesita `EstadoLectura` para decir si lo que se ve es de ahora. */
export const comoSeLeyo = ({ leidoEn, error }: Lectura<unknown>) => ({
  leidoEn,
  fallo: error && (error.tipo === 'sin-conexion' ? ('sin-conexion' as const) : ('otro' as const)),
});

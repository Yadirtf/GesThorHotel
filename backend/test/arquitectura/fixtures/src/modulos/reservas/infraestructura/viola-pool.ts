// pool-solo-en-base-datos: un repositorio toca la conexión en vez de EJECUTOR_EMPRESA.
import { crearPool } from '../../../compartido/infraestructura/base-datos/conexion-base-datos';

export const pool = crearPool;

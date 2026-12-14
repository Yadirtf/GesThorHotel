/** Cabecera HTTP que lleva la firma. */
export const CABECERA_FIRMA = 'x-gesthor-firma';
/** Ventana por defecto, en segundos, en la que una firma es válida hacia el pasado y el futuro. */
export const VENTANA_SEGUNDOS = 300;
/** Un secreto de menos de 32 bytes no resiste fuerza bruta fuera de línea. */
export const BYTES_MINIMOS_SECRETO = 32;
/** Cuerpo máximo que se firma o verifica (1 MiB): evita gastar CPU con cuerpos enormes sin autenticar. */
export const BYTES_MAXIMOS_CUERPO = 1_048_576;

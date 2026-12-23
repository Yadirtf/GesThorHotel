/** Algo que se encontró, con lo justo para reconocerlo. */
export interface FilaBusqueda {
  readonly id: string;
  readonly titulo: string;
  readonly detalles: readonly string[];
  /** Su situación, si importa antes de abrirlo («Cancelada»). */
  readonly insignia: string | null;
}

/** Lo que una funcionalidad responde al buscador de la barra (#84). Cada una busca lo suyo, con sus permisos. */
export interface GrupoBusqueda {
  /** `quieto`: con lo que se escribió no hay nada que buscar aquí. */
  readonly estado: 'quieto' | 'cargando' | 'listo' | 'sin-conexion' | 'muy-seguido' | 'fallo';
  readonly filas: readonly FilaBusqueda[];
  /** Qué hacer si hay más de los que caben. */
  readonly nota: string | null;
  readonly reintentar: () => void;
}

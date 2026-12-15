/**
 * Dónde vive el token de acceso (ADR-0012): solo en la memoria de la pestaña, nunca en localStorage ni
 * sessionStorage, para que un script ajeno no lo encuentre guardado. Al recargar se pierde y la sesión se
 * recupera con la cookie del refresh. El cliente HTTP lo lee; solo la funcionalidad de sesión lo escribe.
 */
export interface AlmacenTokenAcceso {
  leer(): string | null;
  guardar(token: string | null): void;
}

export function crearAlmacenTokenAcceso(): AlmacenTokenAcceso {
  let token: string | null = null;
  return {
    leer: () => token,
    guardar: (nuevo) => {
      token = nuevo;
    },
  };
}

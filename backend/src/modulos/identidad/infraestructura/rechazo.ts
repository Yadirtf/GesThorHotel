const SIN_PERMISO = '42501';

/**
 * La función de la base negó el paso a esta cuenta. PostgreSQL usa el mismo código cuando a un rol le falta un
 * permiso, y eso es una avería: solo cuenta como rechazo lo que dice la propia función («abrir_sesion: …»).
 */
export function esRechazoDe(funcion: string, causa: unknown): boolean {
  const { cause } = causa as { cause?: { code?: unknown; message?: unknown } };
  return cause?.code === SIN_PERMISO && String(cause.message).startsWith(`${funcion}: `);
}

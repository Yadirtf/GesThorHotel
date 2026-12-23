const unir = (partes: readonly string[]): string => {
  const ultima = partes.at(-1) ?? '';
  return partes.length < 2 ? ultima : `${partes.slice(0, -1).join(', ')} o ${ultima}`;
};
const conMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Se ofrece solo lo que esa persona puede encontrar. Con PIN, a un huésped no se le busca por el nombre. */
export function textosDe(
  puede: (ruta: string) => boolean,
  conPin: boolean,
): { readonly etiqueta: string; readonly ayuda: string } {
  const [huespedes, reservas, limpieza] = ['/huespedes', '/reservas', '/limpieza'].map(puede);
  const que = [
    ...(huespedes ? ['huésped'] : []),
    ...(reservas ? ['reserva'] : []),
    ...(limpieza ? ['habitación'] : []),
  ];
  const numeros = [
    ...(huespedes ? ['documento', 'celular'] : []),
    ...(reservas ? ['reserva'] : []),
    ...(limpieza ? ['habitación'] : []),
  ];
  const ayuda =
    numeros.length === 1
      ? `El número de la ${unir(numeros)}.`
      : `${huespedes && !conPin ? 'Un nombre o un número' : 'Un número'}: ${unir(numeros)}.`;
  return { etiqueta: conMayuscula(unir(que)), ayuda };
}

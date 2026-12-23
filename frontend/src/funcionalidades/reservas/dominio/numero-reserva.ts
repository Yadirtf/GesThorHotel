/** El número como se escribe al oírlo («1042», «# 1.042»); null si no es uno. */
export function leerNumero(texto: string): number | null {
  const cifras = texto.replace(/[\s.#]/g, '');
  return /^[1-9]\d{0,8}$/.test(cifras) ? Number(cifras) : null;
}

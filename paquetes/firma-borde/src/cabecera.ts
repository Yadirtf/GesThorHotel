/** Partes de la cabecera `x-gesthor-firma: k=<emisor>,t=<segundos>,n=<nonce>,v1=<hmac hex>`. */
export interface PartesCabecera {
  readonly emisor: string;
  readonly marcaTiempo: number;
  readonly nonce: string;
  readonly firma: Uint8Array<ArrayBuffer>;
}

/** Nombre de un servicio (`nucleo`, `salud-borde`, `cobros`...): minúsculas, cifras y guiones. */
export const SERVICIO_VALIDO = /^[a-z][a-z0-9-]{1,39}$/;
/** Nonce de 16 a 64 caracteres URL-safe: suficiente para un UUID o 128 bits en base64url. */
export const NONCE_VALIDO = /^[A-Za-z0-9_-]{16,64}$/;
const FORMATO =
  /^k=([a-z][a-z0-9-]{1,39}),t=(\d{1,12}),n=([A-Za-z0-9_-]{16,64}),v1=([0-9a-f]{64})$/;

export function formatearCabecera(
  emisor: string,
  marcaTiempo: number,
  nonce: string,
  firmaHex: string,
): string {
  return `k=${emisor},t=${String(marcaTiempo)},n=${nonce},v1=${firmaHex}`;
}

/** Lee la cabecera con un formato estricto; cualquier otra forma se rechaza sin interpretarla. */
export function leerCabecera(valor: string): PartesCabecera | null {
  const partes = FORMATO.exec(valor);
  if (!partes) return null;
  const [, emisor, t, nonce, firmaHex] = partes as unknown as [
    string,
    string,
    string,
    string,
    string,
  ];
  const firma = new Uint8Array(32);
  for (let i = 0; i < 32; i++) firma[i] = Number.parseInt(firmaHex.slice(i * 2, i * 2 + 2), 16);
  return { emisor, marcaTiempo: Number(t), nonce, firma };
}

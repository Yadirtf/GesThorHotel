type ValorParametro = string | number | boolean;
type ValorConsulta = ValorParametro | readonly ValorParametro[] | undefined;

/**
 * Codifica un segmento de ruta. También codifica los puntos: un id "." o ".." no puede subir de
 * nivel en la URL (fetch normaliza "/a/../b", pero no "/a/%2E%2E/b").
 */
const codificarSegmento = (valor: ValorParametro): string =>
  encodeURIComponent(String(valor)).replace(/\./g, '%2E');

/**
 * Arma la ruta real desde la plantilla del contrato: "/api/v1/reservas/{id}" + { id } y la consulta.
 * Un parámetro que falta es un error de programación (los tipos lo impiden) y lanza.
 */
export function construirRuta(
  plantilla: string,
  parametros: Readonly<Record<string, ValorParametro>> = {},
  consulta: Readonly<Record<string, ValorConsulta>> = {},
): string {
  const ruta = plantilla.replace(/\{([^}]+)\}/g, (_, nombre: string) => {
    const valor = parametros[nombre];
    if (valor === undefined) throw new TypeError(`Falta el parámetro de ruta «${nombre}»`);
    return codificarSegmento(valor);
  });
  const busqueda = new URLSearchParams();
  for (const [clave, valor] of Object.entries(consulta)) {
    if (valor === undefined) continue;
    for (const item of Array.isArray(valor) ? valor : [valor]) busqueda.append(clave, String(item));
  }
  const texto = busqueda.toString();
  return texto ? `${ruta}?${texto}` : ruta;
}

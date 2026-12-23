import { elementos } from './abrir-libro';

/** Cómo se ve un número: como fecha, con ceros delante (001) o tal cual. */
export type Formato = 'fecha' | { readonly ceros: number } | null;

/** Los formatos de fecha y hora que Excel trae con número fijo (ECMA-376, 18.8.30). */
const esFechaDeFabrica = (id: number): boolean =>
  (id >= 14 && id <= 22) ||
  (id >= 27 && id <= 36) ||
  (id >= 45 && id <= 47) ||
  (id >= 50 && id <= 58);

function leerCodigo(codigo: string): Formato {
  // Excel no admite códigos más largos.
  if (codigo.length > 255) return null;
  // Lo que va entre comillas, entre corchetes o tras una barra es texto, no parte de la fecha.
  const util = codigo.replace(/"[^"]*(?:"|$)|\[[^\]]*(?:\]|$)|\\./g, '');
  if (/^0{2,20}$/.test(util)) return { ceros: util.length };
  return /[dmyhs]/i.test(util) ? 'fecha' : null;
}

/** El formato de cada estilo de celda, en el orden en que las celdas lo citan. */
export function leerFormatos(estilos: Document | undefined): readonly Formato[] {
  if (!estilos) return [];
  const propios = new Map(
    elementos(estilos, 'numFmt').map((f) => [
      Number(f.getAttribute('numFmtId')),
      leerCodigo(f.getAttribute('formatCode') ?? ''),
    ]),
  );
  const [celdas] = elementos(estilos, 'cellXfs');
  return Array.from(celdas?.children ?? []).map((xf) => {
    const id = Number(xf.getAttribute('numFmtId') ?? 0);
    return propios.get(id) ?? (esFechaDeFabrica(id) ? 'fecha' : null);
  });
}

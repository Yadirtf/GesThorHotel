import { franjaCuadra, valor } from '../../../dominio/franja';
import type { ImagenGris } from '../leer-pdf417';
import { binarizar, manchasDe } from './binarizar';
import { buscarRenglones, type Renglon } from './renglones';
import { type Puntajes, reconocer, recortarSigno, SIGNOS } from './signos';

/** Menos que esto en un solo signo, y se espera otra imagen: los nombres no traen dígito que los compruebe. */
const SEGURO = 0.8;

/** Con una letra medio tapada queda así de probable un signo que daría el mismo dígito de control. */
const DUDA = 0.02;

const LETRAS = /[A-Z<]/;
const CIFRAS = /[0-9<]/;
const CUALQUIERA = /./;
/** Qué puede ir en cada lugar (OACI 9303): así una O entre cifras se lee 0. */
type Plantilla = readonly (readonly [RegExp, number])[];
const TARJETA: readonly Plantilla[] = [
  [
    [LETRAS, 5],
    [CUALQUIERA, 9],
    [CIFRAS, 1],
    [CUALQUIERA, 15],
  ],
  [
    [CIFRAS, 7],
    [LETRAS, 1],
    [CIFRAS, 7],
    [LETRAS, 3],
    [CUALQUIERA, 11],
    [CIFRAS, 1],
  ],
  [[LETRAS, 30]],
];
const PASAPORTE: readonly Plantilla[] = [
  [[LETRAS, 44]],
  [
    [CUALQUIERA, 9],
    [CIFRAS, 1],
    [LETRAS, 3],
    [CIFRAS, 7],
    [LETRAS, 1],
    [CIFRAS, 7],
    [CUALQUIERA, 14],
    [CIFRAS, 2],
  ],
];

/** Si pudo ser otro signo que el dígito de control no distingue. */
const seConfunde = (elegido: string, puntajes: Puntajes, caben: RegExp): boolean =>
  Array.from(SIGNOS).some(
    (signo, k) =>
      signo !== elegido &&
      caben.test(signo) &&
      valor(signo) % 10 === valor(elegido) % 10 &&
      (puntajes[k] ?? 0) > DUDA,
  );

/** El signo más probable de los que caben ahí; null si no es claro. */
function elegir(puntajes: Puntajes, caben: RegExp): string | null {
  let [mejor, cual, suma] = [0, '', 0];
  Array.from(SIGNOS).forEach((signo, k) => {
    if (!caben.test(signo)) return;
    const puntaje = puntajes[k] ?? 0;
    suma += puntaje;
    if (puntaje > mejor) [mejor, cual] = [puntaje, signo];
  });
  const claro = mejor > SEGURO * suma && suma > 0.1 && !seConfunde(cual, puntajes, caben);
  return claro ? cual : null;
}

function leerRenglon(imagen: ImagenGris, renglon: Renglon, plantilla: Plantilla): string | null {
  const caben = plantilla.flatMap(([signos, veces]) => Array.from({ length: veces }, () => signos));
  let texto = '';
  for (const [i, permitidos] of caben.entries()) {
    const signo = elegir(reconocer(recortarSigno(imagen, renglon, i)), permitidos);
    if (signo === null) return null;
    texto += signo;
  }
  return texto;
}

/** Los renglones de una franja van seguidos, a unos dos pasos y medio uno del otro. */
const seguidos = (renglones: readonly Renglon[]) =>
  renglones.every((r, k) => {
    const anterior = renglones[k - 1];
    if (!anterior) return true;
    const salto = (r.centro(0).y - anterior.centro(0).y) / r.paso;
    return salto > 1.6 && salto < 3.6 && Math.abs(r.centro(0).x - anterior.centro(0).x) < r.paso;
  });

/** Los renglones de la franja del documento, uno por línea; null si no se ven completos o sus dígitos no cuadran. */
export function leerMrz(imagen: ImagenGris): string | null {
  const { ancho, alto } = imagen;
  const renglones = buscarRenglones(manchasDe(binarizar(imagen), ancho, alto), alto);
  for (const plantillas of [TARJETA, PASAPORTE]) {
    const largo = plantillas === TARJETA ? 30 : 44;
    const candidatos = renglones.filter((r) => r.signos === largo);
    for (let desde = 0; desde + plantillas.length <= candidatos.length; desde += 1) {
      const juntos = candidatos.slice(desde, desde + plantillas.length);
      if (!seguidos(juntos)) continue;
      const lineas = juntos.map((r, k) => leerRenglon(imagen, r, plantillas[k] ?? []));
      if (lineas.every((linea) => linea !== null) && franjaCuadra(lineas)) return lineas.join('\n');
    }
  }
  return null;
}

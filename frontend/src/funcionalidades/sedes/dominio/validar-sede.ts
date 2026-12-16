import { exito, fallo, lugarDeMunicipio, type Resultado } from '@gesthor/dominio';

import type { CambiosSede, DatosSede, ErroresSede, Sede } from './sede';

const RNT = /^[0-9]{1,10}$/;

/** Los mismos límites que la API: así el error aparece al tocar «Guardar», sin ir a la red. */
export function validarDatosSede(datos: DatosSede): Resultado<DatosSede, ErroresSede> {
  const nombre = datos.nombre.trim().replace(/\s+/g, ' ');
  const rnt = datos.rnt.trim();
  const errores: { -readonly [K in keyof ErroresSede]: ErroresSede[K] } = {};
  const largo = Array.from(nombre).length;
  if (largo < 2 || largo > 120) {
    errores.nombre = 'Escribe el nombre de la sede, entre 2 y 120 caracteres.';
  }
  if (!lugarDeMunicipio(datos.municipioCodigo)) {
    errores.municipioCodigo = 'Elige el departamento y el municipio.';
  }
  if (rnt !== '' && !RNT.test(rnt)) errores.rnt = 'El RNT son solo números, hasta 10 dígitos.';
  if (Object.keys(errores).length > 0) return fallo(errores);
  return exito({ nombre, municipioCodigo: datos.municipioCodigo, rnt });
}

/** Lo que cambió frente a la sede guardada: un PATCH lleva solo eso. Vacío si nada cambió. */
export function cambiosDe(sede: Sede, datos: DatosSede): CambiosSede {
  const rnt = datos.rnt === '' ? null : datos.rnt;
  return {
    ...(datos.nombre === sede.nombre ? {} : { nombre: datos.nombre }),
    ...(datos.municipioCodigo === (sede.municipio?.codigo ?? '')
      ? {}
      : { municipioCodigo: datos.municipioCodigo }),
    ...(rnt === sede.rnt ? {} : { rnt }),
  };
}

import { readFileSync } from 'node:fs';

import type { Plugin } from 'vite';

const INTERRUPTOR = 'src/app/hoteles/armador.ts';
/** Nombre de un campo del catálogo: si aparece, el catálogo entero viajó en ese archivo. */
const RASTRO = 'minimoPorSede';

/** Con el armador de plan cerrado (#77), ningún archivo público puede llevar los precios sin confirmar. */
export function preciosOcultos(): Plugin {
  let cerrado = true;
  return {
    name: 'gesthor:precios-ocultos',
    apply: 'build',
    configResolved({ root }) {
      cerrado = !/ARMADOR_ABIERTO: boolean = true;/.test(
        readFileSync(`${root}/${INTERRUPTOR}`, 'utf8'),
      );
    },
    generateBundle(_, archivos) {
      if (!cerrado) return;
      for (const archivo of Object.values(archivos)) {
        if (archivo.type === 'chunk' && archivo.code.includes(RASTRO)) {
          this.error(
            `${archivo.fileName} lleva los precios del catálogo y el armador está cerrado.`,
          );
        }
      }
    },
  };
}

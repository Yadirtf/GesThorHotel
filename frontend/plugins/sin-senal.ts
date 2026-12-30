import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import type { Plugin, Rolldown } from 'vite';

const ENTRADA = 'src/app/sin-senal/sw.ts';
const ARCHIVO = 'sw.js';
/** Las pantallas que abren sin señal. Cada ruta se compila en su propio archivo. */
const RUTAS = ['limpieza.index', 'entrar', 'index'];
/** Los alfabetos que no usa la app en español no se guardan. */
const LETRAS_DE_OTROS = /-(?:cyrillic|greek|vietnamese|latin-ext)/;

type Paquete = Rolldown.OutputBundle;
type Parte = Rolldown.OutputChunk;

const partes = (paquete: Paquete): Parte[] =>
  Object.values(paquete).filter((p): p is Parte => p.type === 'chunk');

/** La parte, las que importa y sus estilos y letras. */
function conLoSuyo(paquete: Paquete, inicial: Parte, vistos: Set<string>): void {
  if (vistos.has(inicial.fileName)) return;
  vistos.add(inicial.fileName);
  const { importedCss, importedAssets } = inicial.viteMetadata ?? {};
  for (const archivo of [...(importedCss ?? []), ...(importedAssets ?? [])]) vistos.add(archivo);
  for (const nombre of inicial.imports) {
    const parte = paquete[nombre];
    if (parte?.type === 'chunk') conLoSuyo(paquete, parte, vistos);
  }
}

/** Qué guarda el celular para abrir sin señal: la entrada de la app y las pantallas de quien limpia. */
export function aGuardar(paquete: Paquete): { entrada: string; archivos: string[] } {
  const todas = partes(paquete);
  const entrada = todas.find((p) => p.isEntry && p.facadeModuleId?.endsWith('/index.html'));
  if (!entrada) throw new Error('No se encontró la entrada de la app para guardarla sin señal.');
  const vistos = new Set<string>();
  conLoSuyo(paquete, entrada, vistos);
  for (const ruta of RUTAS) {
    const suyas = todas.filter((p) => p.facadeModuleId?.includes(`/app/rutas/${ruta}.tsx`));
    if (suyas.length === 0) throw new Error(`No se encontró la pantalla ${ruta} para guardarla.`);
    for (const parte of suyas) conLoSuyo(paquete, parte, vistos);
  }
  return {
    entrada: entrada.fileName,
    archivos: [...vistos]
      .filter((archivo) => !LETRAS_DE_OTROS.test(archivo))
      .sort()
      .map((archivo) => `/${archivo}`),
  };
}

/**
 * Publica /sw.js, el trabajador que abre la app sin señal (#104, ADR-0039), con la lista de archivos de este build.
 * Apagado, publica uno que borra lo guardado y se quita: borrar sw.js no lo quitaría de los celulares.
 */
export function sinSenal({ apagado }: { readonly apagado: boolean }): Plugin {
  return {
    name: 'gesthor:sin-senal',
    apply: 'build',
    enforce: 'post',
    buildStart() {
      this.emitFile({ type: 'chunk', id: ENTRADA, name: 'sw', fileName: ARCHIVO });
    },
    generateBundle: {
      order: 'post',
      handler(_opciones, paquete) {
        const trabajador = paquete[ARCHIVO];
        if (trabajador?.type !== 'chunk') throw new Error('Falta sw.js en el build.');
        if (trabajador.imports.length > 0) throw new Error('sw.js no puede importar otras partes.');
        const { entrada, archivos } = aGuardar(paquete);
        const pagina = paquete['index.html'];
        const html = pagina?.type === 'asset' ? String(pagina.source) : '';
        if (!html.includes(entrada)) throw new Error('index.html no nombra la entrada de la app.');
        const huella = createHash('sha256')
          .update(archivos.join())
          .update(html)
          .update(trabajador.code)
          // La página se guarda con sus cabeceras: si cambian, se guarda otra vez.
          .update(readFileSync('public/_headers'));
        const version = huella.digest('hex').slice(0, 12);
        const contenido = apagado ? null : { version, entrada, archivos };
        trabajador.code = `self.SIN_SENAL=${JSON.stringify(contenido)};${trabajador.code}`;
      },
    },
  };
}

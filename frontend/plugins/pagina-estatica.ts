import { runnerImport, type HtmlTagDescriptor, type Plugin } from 'vite';

const ARCHIVO = '/hoteles.html';
const MODULO = '/src/app/hoteles/html-hoteles.tsx';
const MARCA = '<!--contenido-->';
/** Solo las letras latinas: son las que se ven al abrir la página. */
const LETRAS = /(inter|fraunces)-latin-wght-normal.*\.woff2$/;

interface ModuloPagina {
  readonly htmlHoteles: () => string;
}

/**
 * Convierte la página de presentación en HTML al compilar (#69). El navegador la recibe lista: sin
 * JavaScript, para que abra rápido en un celular y los buscadores la lean completa.
 */
export function paginaEstatica(): Plugin[] {
  let raiz = '';
  return [
    {
      name: 'gesthor:pagina-estatica',
      configResolved(config) {
        raiz = config.root;
      },
      transformIndexHtml: {
        order: 'pre',
        async handler(html, { path }) {
          if (path !== ARCHIVO) return html;
          const { module } = await runnerImport<ModuloPagina>(`${raiz}${MODULO}`, {
            configFile: false,
            root: raiz,
            resolve: { alias: { '@': `${raiz}/src` } },
          });
          if (!html.includes(MARCA)) throw new Error(`Falta ${MARCA} en hoteles.html.`);
          return html.replace(MARCA, () => module.htmlHoteles());
        },
      },
    },
    {
      name: 'gesthor:precargar-letras',
      transformIndexHtml: {
        order: 'post',
        handler(html, { path, bundle }) {
          if (path !== ARCHIVO || !bundle) return html;
          const letras = Object.keys(bundle).filter((archivo) => LETRAS.test(archivo));
          if (letras.length !== 2) throw new Error('No se encontraron las dos letras a precargar.');
          return letras.map((archivo): HtmlTagDescriptor => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'font',
              type: 'font/woff2',
              href: `/${archivo}`,
              crossorigin: true,
            },
            injectTo: 'head-prepend',
          }));
        },
      },
    },
  ];
}

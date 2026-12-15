import type { AccionReto, EventosReto, RetoHumano } from '../../dominio/reto-humano';

/** Script oficial de Turnstile; la CSP de public/_headers lo permite en script-src y frame-src. */
export const URL_SCRIPT_TURNSTILE =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface OpcionesWidget {
  readonly sitekey: string;
  readonly action: AccionReto;
  readonly language: string;
  readonly appearance: 'always' | 'interaction-only';
  readonly callback: (token: string) => void;
  readonly 'expired-callback': () => void;
  readonly 'error-callback': () => void;
}

/** La parte de window.turnstile que se usa. */
export interface ApiTurnstile {
  render(contenedor: HTMLElement, opciones: OpcionesWidget): string | undefined;
  remove(id: string): void;
}

type CargarApi = () => Promise<ApiTurnstile>;

/** Carga el script una sola vez por página, cuando el primer formulario lo necesita. */
function cargadorDeScript(documento: Document): CargarApi {
  let carga: Promise<ApiTurnstile> | null = null;
  return () => {
    carga ??= new Promise<ApiTurnstile>((resolver, rechazar) => {
      const script = documento.createElement('script');
      script.src = URL_SCRIPT_TURNSTILE;
      script.async = true;
      script.onload = () => {
        const api = (globalThis as { turnstile?: ApiTurnstile }).turnstile;
        if (api) resolver(api);
        else rechazar(new Error('Turnstile no se cargó'));
      };
      script.onerror = () => {
        carga = null;
        rechazar(new Error('Turnstile no se cargó'));
      };
      documento.head.append(script);
    });
    return carga;
  };
}

/**
 * Turnstile en modo explícito. Sin clave de sitio (VITE_TURNSTILE_SITIO) devuelve null: la app no pinta el
 * reto y la API, fuera de producción, no lo exige.
 */
export function crearRetoTurnstile(
  sitio: string | undefined,
  cargar: CargarApi = cargadorDeScript(document),
): RetoHumano | null {
  if (!sitio) return null;
  return {
    montar(contenedor: HTMLElement, accion: AccionReto, eventos: EventosReto) {
      let id: string | undefined;
      let quitado = false;
      cargar()
        .then((api) => {
          if (quitado) return;
          id = api.render(contenedor, {
            sitekey: sitio,
            action: accion,
            language: 'es',
            appearance: 'always',
            callback: eventos.alResolver,
            'expired-callback': eventos.alPerder,
            'error-callback': eventos.alPerder,
          });
        })
        .catch(eventos.alPerder);
      return () => {
        quitado = true;
        if (id === undefined) return;
        const widget = id;
        void cargar().then((api) => {
          api.remove(widget);
        });
      };
    },
  };
}

import type {
  AccionReto,
  CausaRechazo,
  EventosReto,
  OpcionesMontaje,
  RetoHumano,
} from '../../dominio/reto-humano';

/** Script oficial de Turnstile; la CSP de public/_headers lo permite en script-src y frame-src. */
export const URL_SCRIPT_TURNSTILE =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface OpcionesWidget {
  readonly sitekey: string;
  readonly action: AccionReto;
  readonly language: string;
  readonly appearance: 'always' | 'interaction-only';
  readonly theme: 'light' | 'dark';
  readonly size: 'flexible';
  readonly callback: (token: string) => void;
  readonly 'expired-callback': () => void;
  readonly 'error-callback': (codigo?: unknown) => boolean;
}

/** La parte de window.turnstile que se usa. */
export interface ApiTurnstile {
  render(contenedor: HTMLElement, opciones: OpcionesWidget): string | undefined;
  remove(id: string): void;
}

type CargarApi = () => Promise<ApiTurnstile>;

/** Con red móvil mala el script puede quedarse colgado: pasado esto se da por fallido y se ofrece reintentar. */
export const ESPERA_SCRIPT_MS = 15_000;

/** Carga el script una sola vez por página, cuando el primer formulario lo necesita. Si falla, el siguiente
 * intento lo vuelve a pedir. */
export function cargadorDeScript(documento: Document, esperaMs = ESPERA_SCRIPT_MS): CargarApi {
  let carga: Promise<ApiTurnstile> | null = null;
  return () => {
    carga ??= new Promise<ApiTurnstile>((resolver, rechazar) => {
      const script = documento.createElement('script');
      const fallar = () => {
        clearTimeout(limite);
        script.remove();
        carga = null;
        rechazar(new Error('Turnstile no se cargó'));
      };
      const limite = setTimeout(fallar, esperaMs);
      script.src = URL_SCRIPT_TURNSTILE;
      script.async = true;
      script.onload = () => {
        const api = (globalThis as { turnstile?: ApiTurnstile }).turnstile;
        if (!api) {
          fallar();
          return;
        }
        clearTimeout(limite);
        resolver(api);
      };
      script.onerror = fallar;
      documento.head.append(script);
    });
    return carga;
  };
}

/**
 * Familias de códigos de Turnstile: 300xxx y 600xxx son el reto que el navegador no pasó (extensiones,
 * antirrastreo); 200100 es la hora del equipo mal puesta; el resto (110xxx clave o dominio, 400xxx parámetros)
 * es configuración nuestra, y no se le pide al usuario que cambie nada.
 */
export function causaDeRechazo(codigo: string | undefined): CausaRechazo {
  if (codigo === '200100') return 'reloj';
  if (codigo && /^[36]\d{5}$/.test(codigo)) return 'navegador';
  return 'nuestra';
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
    montar(contenedor: HTMLElement, { accion, tema }: OpcionesMontaje, eventos: EventosReto) {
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
            theme: tema === 'oscuro' ? 'dark' : 'light',
            size: 'flexible',
            callback: eventos.alResolver,
            'expired-callback': eventos.alPerder,
            'error-callback': (valor) => {
              const codigo = typeof valor === 'string' ? valor : undefined;
              eventos.alFallar({ tipo: 'rechazo', causa: causaDeRechazo(codigo), codigo });
              // Manejado: Turnstile no lo repite en la consola.
              return true;
            },
          });
        })
        .catch(() => {
          eventos.alFallar({ tipo: 'carga' });
        });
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

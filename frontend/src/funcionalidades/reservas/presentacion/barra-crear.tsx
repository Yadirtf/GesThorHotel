import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { ofrecibles, porQueNoHay } from '../dominio/cotizacion';
import { leerEstadia } from '../dominio/estadia';
import type { useNuevaReserva } from './use-nueva-reserva';

type Reserva = ReturnType<typeof useNuevaReserva>;

/** Por qué todavía no hay un total. */
function sinPrecio({ cotizacion: { respuesta }, habitacion, sinPlan, borrador }: Reserva): string {
  if (!respuesta) return 'Elige las fechas';
  if (!respuesta.ok) return 'No pudimos consultar el precio';
  if (sinPlan && borrador.plan) return `Ya no se ofrece ${borrador.plan.nombre}: elige otro plan`;
  if (habitacion) return 'Elige un plan';
  if (ofrecibles(respuesta.valor).length > 0) return 'Elige una habitación';
  const { estanciaMinima } = respuesta.valor;
  return porQueNoHay(respuesta.valor) === 'estancia-minima' && estanciaMinima !== null
    ? `Faltan noches: mínimo ${estanciaMinima}`
    : 'No hay qué ofrecer en esas fechas';
}

/** El total que se le dice, siempre a la vista junto al botón. */
export function BarraCrear({ reserva }: { readonly reserva: Reserva }) {
  const { borrador, hoy, elegido, cotizacion, cambioPrecio, registrando, faltaPermiso, crear } =
    reserva;
  const calculando = leerEstadia(borrador, hoy) !== null && !cotizacion.respuesta;
  return (
    <BarraAcciones
      fija
      // Va suelta en la página, no dentro de una tarjeta: no debe salirse de sus márgenes.
      className="mx-0 px-4"
      estado={
        <p aria-live="polite">
          {elegido ? (
            <>
              <span className="block text-subtitulo font-semibold text-texto tabular-nums">
                {textoDinero(elegido.total)}
              </span>
              {cambioPrecio
                ? `Cambió: antes ${textoDinero(cambioPrecio.antes)}`
                : borrador.plan
                  ? `Plan: ${borrador.plan.nombre}. Con impuestos incluidos.`
                  : 'Total por habitación, con impuestos incluidos.'}
            </>
          ) : calculando ? (
            'Calculando el precio…'
          ) : (
            sinPrecio(reserva)
          )}
        </p>
      }
    >
      <Boton
        className="flex-1 sm:flex-none"
        // Mientras se registra al huésped o se le pide permiso, lo que sigue es guardarlo.
        variante={registrando || faltaPermiso ? 'secundario' : 'primario'}
        aria-disabled={calculando || undefined}
        onClick={crear}
      >
        Crear reserva
      </Boton>
    </BarraAcciones>
  );
}

import type { ReactNode } from 'react';

import { textoNoches, textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import { ofrecibles, porQueNoHay } from '../../dominio/cotizacion';
import type { Cotizacion } from '../../dominio/reserva';
import { MAXIMO_NOCHES_SIN_RESERVA } from '../../dominio/sin-reserva';
import { NoDisponibles } from '../no-hay-habitacion';
import type { EnlacesDeInventario } from './seccion-cual';
import type { Recibir } from './use-recibir';

interface Vacio {
  readonly titulo: string;
  readonly descripcion: string;
  readonly accion?: ReactNode;
}

const sinCupo = (noches: number, verUna: ReactNode, enlaceLlegadas: ReactNode): Vacio =>
  noches > 1
    ? {
        titulo: `Ninguna está libre las ${textoNoches(noches)}`,
        descripcion: 'Puede que haya para menos noches.',
        accion: verUna,
      }
    : {
        titulo: 'No queda ninguna libre esta noche',
        descripcion:
          'Si alguien que llegaba ayer no vino, márcalo en Llegadas y su habitación queda libre.',
        accion: enlaceLlegadas,
      };

function vacioDe(
  cotizada: Cotizacion,
  { recibido: { noches, personas }, cambiar }: Recibir,
  { enlaceHabitaciones, enlaceTarifas, enlaceLlegadas }: EnlacesDeInventario,
): Vacio {
  const ver = (cuantas: number, texto: string) => (
    <Boton
      variante="secundario"
      onClick={() => {
        cambiar({ noches: cuantas });
      }}
    >
      {texto}
    </Boton>
  );
  // Tiene precio, pero la tomaron o alguien ya está adentro.
  const motivo = ofrecibles(cotizada).length > 0 ? 'llenas' : porQueNoHay(cotizada);
  const minima = cotizada.estanciaMinima ?? 1;
  switch (motivo) {
    case 'sin-habitaciones':
      return {
        titulo: 'Aún no hay habitaciones para vender',
        descripcion: enlaceHabitaciones
          ? 'Crea las habitaciones de la sede y ponles precio.'
          : 'Pídele al administrador que las cree.',
        accion: enlaceHabitaciones,
      };
    case 'sin-precio':
      return {
        titulo: 'Faltan los precios',
        descripcion: `Hay habitaciones libres, pero sin precio para ${noches === 1 ? 'esta noche' : 'esas noches'}.${enlaceTarifas ? '' : ' Pídeselo al administrador.'}`,
        accion: enlaceTarifas,
      };
    case 'no-caben':
      return {
        titulo: `Ninguna libre recibe a ${textoPersonas(personas)}`,
        descripcion: 'Baja las personas y recíbelos en varias habitaciones, una por una.',
      };
    case 'estancia-minima':
      return minima > MAXIMO_NOCHES_SIN_RESERVA
        ? {
            titulo: `Mínimo ${textoNoches(minima)}`,
            descripcion: 'Para quedarse tanto, haz una reserva.',
          }
        : {
            titulo: `Mínimo ${textoNoches(minima)}`,
            descripcion: 'Es la estancia mínima para entrar hoy.',
            accion: ver(minima, `Ver ${textoNoches(minima)}`),
          };
    case 'llenas':
      return sinCupo(noches, ver(1, 'Ver solo 1 noche'), enlaceLlegadas);
  }
}

/** No hay ninguna que entregar: por qué, y la salida más cercana. */
export function SinLibres({
  recibir,
  cotizada,
  ...enlaces
}: EnlacesDeInventario & { readonly recibir: Recibir; readonly cotizada: Cotizacion }) {
  const { titulo, descripcion, accion } = vacioDe(cotizada, recibir, enlaces);
  return (
    <div role="status" className="space-y-4">
      <EstadoVacio nivel={3} icono="cama" {...{ titulo, descripcion, accion }} />
      {ofrecibles(cotizada).length > 0 ? null : (
        <NoDisponibles tipos={cotizada.tipos.filter((t) => t.problema !== null)} />
      )}
    </div>
  );
}

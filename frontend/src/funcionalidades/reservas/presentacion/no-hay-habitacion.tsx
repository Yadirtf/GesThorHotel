import type { ReactNode } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import { porQueNoHay, type PorQueNoHay } from '../dominio/cotizacion';
import type { Cotizacion, Estadia, TipoCotizado } from '../dominio/reserva';
import { textoFechas } from '../dominio/textos-reserva';
import { porQueNoSeOfrece } from './textos-precio';

/** Lo que no se puede ofrecer y por qué, para responder si preguntan. */
export function NoDisponibles({ tipos }: { readonly tipos: readonly TipoCotizado[] }) {
  if (tipos.length === 0) return null;
  return (
    <ul aria-label="No disponibles" className="space-y-1 text-texto-suave">
      {tipos.map((tipo) => (
        <li key={tipo.tipoId}>
          <span className="font-medium">{tipo.nombre}:</span> {porQueNoSeOfrece(tipo)}
        </li>
      ))}
    </ul>
  );
}

interface PropiedadesNoHay {
  readonly cotizacion: Cotizacion;
  readonly personas: number;
  /** null si no le corresponde: se le dice a quién pedirlo. */
  readonly enlaceHabitaciones: ReactNode;
  readonly enlaceTarifas: ReactNode;
  readonly alCambiar: (estadia: Estadia) => void;
}

interface Vacio {
  readonly titulo: string;
  readonly descripcion: string;
  readonly accion?: ReactNode;
}

function vacioDe(
  motivo: PorQueNoHay,
  { cotizacion, personas, enlaceHabitaciones, enlaceTarifas }: PropiedadesNoHay,
): Vacio {
  const hayOtras = cotizacion.otrasFechas.length > 0;
  const VACIOS: Readonly<Record<PorQueNoHay, Vacio>> = {
    'sin-habitaciones': {
      titulo: 'Aún no hay habitaciones para vender',
      descripcion: enlaceHabitaciones
        ? 'Crea las habitaciones de la sede y ponles precio.'
        : 'Pídele al administrador que las cree.',
      accion: enlaceHabitaciones,
    },
    'sin-precio': {
      titulo: 'Faltan los precios',
      descripcion: enlaceTarifas
        ? 'Hay habitaciones libres, pero no tienen precio para esas noches.'
        : 'Hay habitaciones libres, pero sin precio para esas noches. Pídeselo al administrador.',
      accion: enlaceTarifas,
    },
    llenas: {
      titulo: 'No queda nada en esas fechas',
      descripcion: hayOtras
        ? 'Ofrécele otras con las mismas noches:'
        : 'Tampoco hay en los 15 días cercanos. Prueba con menos noches.',
    },
    'no-caben': {
      titulo: `Ninguna habitación libre recibe a ${textoPersonas(personas)}`,
      descripcion: hayOtras
        ? 'Ofrécele otras fechas con las mismas noches:'
        : 'Puedes hacer una reserva por habitación.',
    },
  };
  return VACIOS[motivo];
}

/** No hay nada que ofrecer: por qué, y la salida más cercana. */
export function NoHay(datos: PropiedadesNoHay) {
  const { cotizacion, alCambiar } = datos;
  const { otrasFechas, hoy } = cotizacion;
  const motivo = porQueNoHay(cotizacion);
  const { titulo, descripcion, accion } = vacioDe(motivo, datos);
  return (
    <div role="status" className="space-y-4">
      <EstadoVacio
        nivel={3}
        icono="cama"
        titulo={titulo}
        descripcion={descripcion}
        accion={
          accion ??
          (otrasFechas.length > 0 ? (
            <div className="flex flex-col items-stretch gap-3">
              {otrasFechas.map((estadia) => (
                <Boton
                  key={estadia.entrada}
                  variante="secundario"
                  className="h-auto py-2 whitespace-normal"
                  onClick={() => {
                    alCambiar(estadia);
                  }}
                >
                  {textoFechas(estadia, hoy).replace(/^d/, 'D')}
                </Boton>
              ))}
            </div>
          ) : null)
        }
      />
      {motivo === 'llenas' ? null : <NoDisponibles tipos={cotizacion.tipos} />}
    </div>
  );
}

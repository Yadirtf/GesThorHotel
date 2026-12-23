import type { ReactNode } from 'react';

import { sumarDias } from '@gesthor/dominio';

import { textoNoches, textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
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

const BOTON_FECHAS = 'h-auto py-2 whitespace-normal';

function vacioDe(
  motivo: PorQueNoHay,
  { cotizacion, personas, enlaceHabitaciones, enlaceTarifas }: PropiedadesNoHay,
): Vacio {
  const { otrasFechas, estanciaMinima, entrada, hoy } = cotizacion;
  const hayOtras = otrasFechas.length > 0;
  const minima = textoNoches(estanciaMinima ?? 1);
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
        : `Tampoco hay para esas mismas noches en los 15 días cercanos. Prueba con otras fechas o con otra cantidad de noches.${estanciaMinima === null ? '' : ` Para entrar ese día, el mínimo es de ${minima}.`}`,
    },
    'no-caben': {
      titulo: `Ninguna habitación libre recibe a ${textoPersonas(personas)}`,
      descripcion: hayOtras
        ? 'Ofrécele otras fechas con las mismas noches:'
        : 'Puedes hacer una reserva por habitación.',
    },
    'estancia-minima': {
      titulo: `Mínimo ${minima}`,
      descripcion: `Es la estancia mínima para entrar el ${textoDiaSemana(entrada, hoy)}.`,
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
          (otrasFechas.length > 0 || motivo === 'estancia-minima' ? (
            <div className="flex flex-col items-stretch gap-3">
              {motivo === 'estancia-minima' ? (
                <CompletarNoches cotizacion={cotizacion} alCambiar={alCambiar} />
              ) : null}
              {otrasFechas.map((estadia) => (
                <Boton
                  key={estadia.entrada}
                  variante="secundario"
                  className={BOTON_FECHAS}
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
      {motivo === 'llenas' || motivo === 'estancia-minima' ? null : (
        <NoDisponibles tipos={cotizacion.tipos} />
      )}
    </div>
  );
}

/** La salida más directa: las mismas fechas de entrada, con las noches que faltan. */
function CompletarNoches({
  cotizacion: { entrada, hoy, estanciaMinima, otrasFechas },
  alCambiar,
}: Pick<PropiedadesNoHay, 'cotizacion' | 'alCambiar'>) {
  if (estanciaMinima === null) return null;
  const salida = sumarDias(entrada, estanciaMinima);
  return (
    <>
      <Boton
        variante="secundario"
        className={BOTON_FECHAS}
        onClick={() => {
          alCambiar({ entrada, salida });
        }}
      >
        {`Ver ${textoNoches(estanciaMinima)}: salida el ${textoDiaSemana(salida, hoy)}`}
      </Boton>
      {otrasFechas.length > 0 ? (
        <p className="text-texto-suave">O las mismas noches en otras fechas:</p>
      ) : null}
    </>
  );
}

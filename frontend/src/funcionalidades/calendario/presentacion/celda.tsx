import type { Fecha } from '@gesthor/dominio';

import type { ComponentProps } from 'react';

import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';

import { nombreGrupo, quienEs, seCambia, yaEmpezo } from '@/funcionalidades/reservas';

import { type Celda, nochesDelHueco } from '../dominio/celdas';
import { situacionDe } from '../dominio/situacion';
import {
  APARTADA,
  ASPECTO,
  DEJADA,
  describirApartada,
  describirDejada,
  describirEstadia,
  describirHueco,
  NO_SE_VENDE,
  numeroDelDia,
} from './textos-calendario';

/** Cuántos medios días ocupa. Escritas enteras: Tailwind solo genera las clases que encuentra en el código. */
const ANCHO = [
  '',
  ...['col-span-1', 'col-span-2', 'col-span-3', 'col-span-4', 'col-span-5', 'col-span-6'],
  ...['col-span-7', 'col-span-8', 'col-span-9', 'col-span-10', 'col-span-11', 'col-span-12'],
  ...['col-span-13', 'col-span-14', 'col-span-15', 'col-span-16', 'col-span-17', 'col-span-18'],
  ...['col-span-19', 'col-span-20', 'col-span-21', 'col-span-22', 'col-span-23', 'col-span-24'],
  ...['col-span-25', 'col-span-26', 'col-span-27', 'col-span-28'],
];

/** Lo que ocupa la habitación unas noches. */
const CAJA =
  'flex size-full cursor-pointer items-center gap-1 overflow-hidden rounded-control border px-1.5 text-left text-detalle font-medium hover:brightness-95';

const PARTE = ['', 'grow', 'grow-2', 'grow-3'];

export interface PropiedadesCelda {
  readonly celda: Celda;
  readonly numero: string;
  readonly hoy: Fecha;
  /** «fila:celda»: la cuadrícula escucha los toques y las teclas de todas. */
  readonly lugar: string;
  /** Una sola celda recibe el tabulador; las demás, las flechas. */
  readonly conTabulador: boolean;
}

export function CeldaCalendario({ celda, numero, hoy, lugar, conTabulador }: PropiedadesCelda) {
  const ancho = ANCHO[celda.medios];
  if (celda.tipo === 'nada') {
    return <div role="gridcell" className={cn(ancho, celda.cerrada && NO_SE_VENDE)} />;
  }
  const boton = { type: 'button', 'data-lugar': lugar, tabIndex: conTabulador ? 0 : -1 } as const;
  if (celda.tipo === 'hueco') {
    return (
      <div role="gridcell" className={cn('p-0.5', ancho)}>
        <button
          {...boton}
          aria-label={describirHueco(numero, celda.hueco, hoy)}
          className="flex size-full cursor-pointer rounded-control"
        >
          {nochesDelHueco(celda, celda.hueco).map(({ noche, medios }) => (
            <span
              key={noche}
              data-noche={noche}
              className={cn(
                'flex basis-0 items-center justify-center rounded-control text-detalle font-medium text-transparent tabular-nums hover:bg-primario/10 hover:text-primario',
                PARTE[medios],
              )}
            >
              {numeroDelDia(noche)}
            </span>
          ))}
        </button>
      </div>
    );
  }
  return (
    <div role="gridcell" className={cn('min-w-0 px-px py-1', ancho)}>
      {celda.tipo === 'apartada' ? (
        <Apartada {...{ celda, boton, hoy }} />
      ) : celda.tipo === 'dejada' ? (
        <Dejada {...{ celda, boton, hoy }} />
      ) : (
        <Reservada {...{ celda, boton, hoy }} />
      )}
    </div>
  );
}

interface PropiedadesOcupada<T extends Celda['tipo']> {
  readonly celda: Extract<Celda, { tipo: T }>;
  readonly boton: ComponentProps<'button'>;
  readonly hoy: Fecha;
}
const corteDe = ({
  vieneDeAntes,
  sigueDespues,
}: PropiedadesOcupada<'estadia' | 'apartada' | 'dejada'>['celda']) =>
  cn(vieneDeAntes && 'rounded-l-none border-l-0', sigueDespues && 'rounded-r-none border-r-0');

function Apartada({ celda, boton, hoy }: PropiedadesOcupada<'apartada'>) {
  const nombre = nombreGrupo(celda.apartada.grupo);
  return (
    <button
      {...boton}
      aria-label={describirApartada(celda.apartada, hoy)}
      title={nombre}
      className={cn(CAJA, APARTADA.clases, corteDe(celda))}
    >
      <Icono nombre={APARTADA.icono} className="size-4" />
      {/* Angosta no cabe «Grupo de…»: primero lo que distingue. */}
      <span className="truncate">{celda.apartada.grupo.responsable ?? nombre}</span>
    </button>
  );
}

/** Lleva a donde está ahora. Si no está en lo que se ve, solo lo dice. */
function Dejada({ celda, boton, hoy }: PropiedadesOcupada<'dejada'>) {
  const { dejada, ahora } = celda;
  const clases = cn(CAJA, DEJADA.clases, corteDe(celda));
  const contenido = (
    <>
      <span className="truncate">{ahora ? quienEs(ahora.estadia) : DEJADA.texto}</span>
      <Icono nombre={DEJADA.icono} className="size-4" />
    </>
  );
  return ahora ? (
    <button
      {...boton}
      aria-label={describirDejada(dejada, ahora, hoy)}
      title={describirDejada(dejada, ahora, hoy)}
      className={clases}
    >
      {contenido}
    </button>
  ) : (
    <div className={cn(clases, 'cursor-default hover:brightness-100')}>
      <span className="sr-only">{describirDejada(dejada, ahora, hoy)}</span>
      <span aria-hidden className="contents">
        {contenido}
      </span>
    </div>
  );
}

function Reservada({ celda, boton, hoy }: PropiedadesOcupada<'estadia'>) {
  const { estadia, vieneDeAntes, sigueDespues } = celda;
  const situacion = situacionDe(estadia, hoy);
  const { icono, clases } = ASPECTO[situacion];
  const seLleva = seCambia(estadia, hoy);
  return (
    <button
      {...boton}
      data-reserva={estadia.reservaId}
      aria-label={describirEstadia(estadia, situacion, hoy)}
      title={quienEs(estadia)}
      className={cn(
        CAJA,
        'group relative data-llevada:opacity-50',
        clases,
        seLleva && 'pointer-fine:cursor-grab',
        corteDe(celda),
        // Viene de otra habitación.
        estadia.habitacionDesde && 'rounded-l-none',
      )}
    >
      {seLleva && !vieneDeAntes && !yaEmpezo(estadia, hoy) ? <Borde lado="left-0" /> : null}
      <Icono nombre={icono} className="size-4" />
      <span className="truncate">{quienEs(estadia)}</span>
      {seLleva && !sigueDespues ? <Borde lado="right-0" /> : null}
    </button>
  );
}

/** Con el ratón, de aquí se cambia solo ese día. La marca sale al pasar por encima. */
const Borde = ({ lado }: { readonly lado: 'left-0' | 'right-0' }) => (
  <span
    aria-hidden
    className={cn(
      'absolute inset-y-0 hidden w-3 max-w-1/4 cursor-ew-resize place-items-center pointer-fine:grid',
      lado,
    )}
  >
    <span className="h-4 w-0.5 rounded-full bg-current opacity-0 group-hover:opacity-60" />
  </span>
);

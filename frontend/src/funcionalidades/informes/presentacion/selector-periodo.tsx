import { type Ref, useState } from 'react';

import type { Fecha } from '@gesthor/dominio';

import { textoRango } from '@/compartido/dominio/textos-rango';
import { Campo } from '@/compartido/ui/campo';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';

import {
  conPeriodo,
  diasPedidos,
  errorDeFechas,
  type Informe,
  limpiar,
  type Periodo,
  periodoDe,
  type PeriodoPedido,
  PERIODOS_DE,
} from '../dominio/periodo';
import { useEspera } from './use-espera';
import { usePeriodoEscrito } from './use-periodo-escrito';

const TEXTO: Readonly<Record<Periodo, string>> = {
  mes: 'Este mes',
  'mes-pasado': 'Mes pasado',
  proximos: 'Próximos 30 días',
  anio: 'Este año',
  hoy: 'Hoy',
  ayer: 'Ayer',
  semana: 'Últimos 7 días',
  elegir: 'Elegir fechas',
};

export interface PropiedadesSelector {
  readonly informe: Informe;
  readonly pedido: PeriodoPedido;
  readonly noche: Fecha;
  readonly alCambiar: (pedido: PeriodoPedido) => void;
  /** Para llevar aquí el foco cuando las fechas cambian desde otra parte. */
  readonly ref?: Ref<HTMLDivElement>;
}

/** De qué días es el informe. Es un solo filtro: se aplica al elegirlo, también en el celular. */
export function SelectorPeriodo({ informe, pedido, noche, alCambiar, ref }: PropiedadesSelector) {
  const { escrito, aplicar, aplicarYa } = usePeriodoEscrito(pedido, informe, alCambiar);
  const periodo = periodoDe(escrito, informe);
  const dias = diasPedidos(escrito, noche, informe);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="search"
      aria-label="Fechas del informe"
      className="space-y-4 focus:outline-none"
    >
      <div className="space-y-1.5 sm:max-w-xs">
        <CampoSeleccion
          etiqueta="Fechas"
          opciones={PERIODOS_DE[informe].map((valor) => ({ valor, texto: TEXTO[valor] }))}
          value={periodo}
          onChange={(e) => {
            aplicar(conPeriodo(escrito, e.target.value as Periodo, noche, informe));
          }}
        />
        {periodo !== 'elegir' && dias ? (
          <p className="text-texto-suave">{textoRango(dias.desde, dias.hasta, noche)}</p>
        ) : null}
      </div>
      {periodo === 'elegir' ? (
        <DosFechas
          escrito={escrito}
          error={errorDeFechas(escrito, informe)}
          alCambiar={(cambio) => {
            aplicar(limpiar({ ...escrito, ...cambio }), PAUSA_MS);
          }}
          alTerminar={aplicarYa}
        />
      ) : null}
    </div>
  );
}

/** Lo que se tarda en seguir escribiendo una fecha. */
const PAUSA_MS = 600;
/** Lo que dura un toque: un error que aparece antes mueve lo que se iba a tocar. */
const TOQUE_MS = 250;
/** El calendario del celular deja el foco en el campo: sin esto el error no saldría nunca. */
const QUIETO_MS = 1_500;

function DosFechas({
  escrito,
  error,
  alCambiar,
  alTerminar,
}: {
  readonly escrito: PeriodoPedido;
  readonly error: string | undefined;
  readonly alCambiar: (cambio: Pick<PeriodoPedido, 'desde' | 'hasta'>) => void;
  /** Salió de los campos o dio Enter: no hace falta esperar más. */
  readonly alTerminar: () => void;
}) {
  // Mientras se escribe con el teclado la fecha pasa por valores sin sentido: se avisa al terminar.
  const [escribiendo, setEscribiendo] = useState(false);
  const aviso = useEspera();
  const avisar = () => {
    setEscribiendo(false);
  };
  const cambiar = (cambio: Pick<PeriodoPedido, 'desde' | 'hasta'>) => {
    setEscribiendo(true);
    aviso.programar(avisar, QUIETO_MS);
    alCambiar(cambio);
  };
  return (
    <div
      className="grid gap-4 sm:max-w-xl sm:grid-cols-2"
      onBlur={(e) => {
        // De «Desde» a «Hasta» todavía no termina.
        if (e.currentTarget.contains(e.relatedTarget)) return;
        alTerminar();
        aviso.programar(avisar, TOQUE_MS);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        alTerminar();
        avisar();
      }}
    >
      <Campo
        type="date"
        etiqueta="Desde"
        value={escrito.desde ?? ''}
        onChange={(e) => {
          cambiar({ desde: e.target.value });
        }}
      />
      <Campo
        type="date"
        etiqueta="Hasta"
        value={escrito.hasta ?? ''}
        error={escribiendo ? undefined : error}
        onChange={(e) => {
          cambiar({ hasta: e.target.value });
        }}
      />
    </div>
  );
}

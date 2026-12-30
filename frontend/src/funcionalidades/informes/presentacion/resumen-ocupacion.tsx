import { type Fecha, formatearDinero } from '@gesthor/dominio';

import { textoRango } from '@/compartido/dominio/textos-rango';
import { cn } from '@/compartido/ui/cn';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { type Indicadores, type InformeOcupacion, tramoDe, yaPaso } from '../dominio/ocupacion';
import type { Dias } from '../dominio/periodo';
import { Cifra, PorCiento, SIN_HABITACIONES } from './cifras';
import { textoEstimado, textoNumero, textoSinLlegada } from './textos-ocupacion';

/** Lo que ya pasó y lo que ya está vendido van aparte: juntos, un mes a medio vender parecería malo. */
export function ResumenOcupacion({
  informe,
  noche,
}: {
  readonly informe: InformeOcupacion;
  readonly noche: Fecha;
}) {
  const { cumplido, porVenir, sinCerrar, cobrosPorCancelar, dias } = informe;
  const pasado = tramoDe(dias.filter(yaPaso));
  const futuro = tramoDe(dias.filter((d) => d.estado === 'por-venir'));
  return (
    <div className="space-y-4">
      <div
        className={cn(
          'grid gap-4',
          pasado && futuro && 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]',
        )}
      >
        {pasado ? (
          <Tramo titulo="Lo que ya pasó" dias={pasado} noche={noche} cifras={cumplido}>
            <Cifra
              nombre="Ingreso por habitación disponible"
              sigla="RevPAR"
              ayuda="Reparte el ingreso entre todas, vendidas o vacías"
              valor={cumplido.revpar}
              sin={SIN_HABITACIONES}
            />
          </Tramo>
        ) : null}
        {futuro ? (
          <Tramo titulo="Lo que ya está vendido" dias={futuro} noche={noche} cifras={porVenir} />
        ) : null}
      </div>
      <div className="space-y-2 text-pretty text-texto-suave empty:hidden">
        {cumplido.sinLlegada > 0 ? <p>{textoSinLlegada(cumplido.sinLlegada)}</p> : null}
        {sinCerrar > 0 ? <p>{textoEstimado(sinCerrar)}</p> : null}
        {cobrosPorCancelar.esCero() ? null : (
          <p>
            Aparte, {formatearDinero(cobrosPorCancelar)} por cancelar tarde o no llegar, de reservas
            que entraban en estas fechas. No está en el ingreso.
          </p>
        )}
      </div>
    </div>
  );
}

function Tramo({
  titulo,
  dias,
  noche,
  cifras,
  children,
}: {
  readonly titulo: string;
  readonly dias: Dias;
  readonly noche: Fecha;
  readonly cifras: Indicadores;
  readonly children?: React.ReactNode;
}) {
  const { vendidas, habitaciones, ocupacion } = cifras;
  return (
    <Tarjeta className="space-y-4">
      <div>
        <h2 className="font-titulo text-subtitulo font-semibold">{titulo}</h2>
        <p className="text-texto-suave">{textoRango(dias.desde, dias.hasta, noche)}</p>
      </div>
      <div>
        <p className="flex flex-wrap items-baseline gap-x-2 font-titulo text-titulo font-semibold tabular-nums">
          <PorCiento valor={ocupacion} />{' '}
          <span className="text-cuerpo whitespace-nowrap">de ocupación</span>
        </p>
        <p className="text-texto-suave">
          Se vendieron {textoNumero(vendidas)} de {textoNumero(habitaciones)} noches disponibles
        </p>
      </div>
      <dl className={cn('grid gap-4', children !== undefined && 'lg:grid-cols-3')}>
        <Cifra
          nombre="Ingreso por habitaciones"
          ayuda="Lo que valen esas noches"
          valor={cifras.ingreso}
        />
        <Cifra
          nombre="Precio promedio por noche"
          sigla="ADR"
          ayuda="Solo cuenta las noches vendidas"
          valor={cifras.adr}
        />
        {children}
      </dl>
    </Tarjeta>
  );
}

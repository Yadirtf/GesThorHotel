import type { ReactNode } from 'react';

import { type Fecha, formatearDinero } from '@gesthor/dominio';

import { Boton } from '@/compartido/ui/boton';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { type ColumnaTabla, Tabla } from '@/compartido/ui/tabla';

import type { FilaOcupacion } from '../dominio/filas';
import { DineroOSin, PorCiento, Raya, SIN_HABITACIONES } from './cifras';
import { NOTA, nombreDeFila, textoMes, textoNumero } from './textos-ocupacion';

export interface PropiedadesDetalle {
  readonly filas: readonly FilaOcupacion[];
  readonly noche: Fecha;
  /** Con meses, para verlos día por día. */
  readonly alVerMes: (dia: Fecha) => void;
}

const vendidas = (f: FilaOcupacion) =>
  `${textoNumero(f.vendidas)}\u00a0de\u00a0${textoNumero(f.habitaciones)}`;
/** A medio vender parecería malo: se dice cuando el día pasa, como en las tarjetas. */
const RevPar = ({ fila }: { readonly fila: FilaOcupacion }) =>
  fila.nota === 'por-venir' ? (
    <Raya porque="Aún no aplica" />
  ) : (
    <DineroOSin valor={fila.revpar} sin={SIN_HABITACIONES} />
  );
const Nota = ({ nota }: Pick<FilaOcupacion, 'nota'>) =>
  nota ? <InsigniaEstado tono="neutro">{NOTA[nota]}</InsigniaEstado> : null;

function VerMes({
  fila,
  noche,
  alVerMes,
  enTabla = false,
}: { fila: FilaOcupacion; enTabla?: boolean } & Omit<PropiedadesDetalle, 'filas'>) {
  return (
    <Boton
      variante={enTabla ? 'fantasma' : 'secundario'}
      className={enTabla ? '-ml-(--relleno-control)' : 'mt-2'}
      onClick={() => {
        alVerMes(fila.fecha);
      }}
    >
      Ver {textoMes(fila.fecha, noche)}
    </Boton>
  );
}

export function TablaDias({ filas, noche, alVerMes }: PropiedadesDetalle) {
  const esMes = filas[0]?.esMes ?? false;
  const cifras: readonly ColumnaTabla<FilaOcupacion>[] = [
    { clave: 'vendidas', encabezado: 'Vendidas', celda: vendidas },
    {
      clave: 'ocupacion',
      encabezado: 'Ocupación',
      celda: (f) => <PorCiento valor={f.ocupacion} />,
    },
    { clave: 'ingreso', encabezado: 'Ingreso', celda: (f) => formatearDinero(f.ingreso) },
    {
      clave: 'adr',
      encabezado: 'Precio promedio (ADR)',
      celda: (f) => <DineroOSin valor={f.adr} />,
    },
    {
      clave: 'revpar',
      encabezado: 'Por habitación (RevPAR)',
      celda: (f) => <RevPar fila={f} />,
    },
  ];
  return (
    <Tabla
      titulo={esMes ? 'Mes por mes' : 'Día por día'}
      tituloOculto
      claveFila={(f) => f.fecha}
      filas={filas}
      columnas={[
        {
          clave: 'dia',
          encabezado: esMes ? 'Mes' : 'Día',
          celda: (f) => (
            <span className="flex flex-wrap items-center gap-2">
              {f.esMes ? (
                <VerMes enTabla fila={f} noche={noche} alVerMes={alVerMes} />
              ) : (
                nombreDeFila(f, noche)
              )}
              <Nota nota={f.nota} />
            </span>
          ),
        },
        ...cifras.map((columna) => ({ ...columna, alinear: 'fin' as const })),
      ]}
    />
  );
}

const Renglon = ({ nombre, children }: { nombre: string; children: ReactNode }) => (
  <p className="flex justify-between gap-x-4 text-texto-suave">
    <span className="text-pretty">{nombre}</span>
    <span className="whitespace-nowrap tabular-nums">{children}</span>
  </p>
);

export function ListaDias({ filas, noche, alVerMes }: PropiedadesDetalle) {
  return (
    <ul className="divide-y divide-borde">
      {filas.map((f) => (
        <li key={f.fecha} className="space-y-1 py-3">
          <p className="flex flex-wrap justify-between gap-x-4 font-semibold">
            <span>{nombreDeFila(f, noche)}</span>
            <span className="tabular-nums">
              <PorCiento valor={f.ocupacion} />
            </span>
          </p>
          <p className="text-texto-suave">
            {vendidas(f)} {f.esMes ? 'noches' : 'habitaciones'} · {formatearDinero(f.ingreso)}
          </p>
          <Renglon nombre="Precio promedio (ADR)">
            <DineroOSin valor={f.adr} />
          </Renglon>
          <Renglon nombre="Por habitación (RevPAR)">
            <RevPar fila={f} />
          </Renglon>
          <Nota nota={f.nota} />
          {f.esMes ? <VerMes fila={f} noche={noche} alVerMes={alVerMes} /> : null}
        </li>
      ))}
    </ul>
  );
}

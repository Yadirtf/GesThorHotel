import { type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';
import { useState } from 'react';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { Icono, type NombreIcono } from '@/compartido/ui/iconos';

import {
  conCambio,
  inicioDe,
  type Modo,
  type Ventana,
  type VistaCalendario,
} from '../dominio/ventana';
import { OpcionesVista } from './opciones-vista';
import { textoDelDia, textoVentana } from './textos-calendario';

function Flecha({
  icono,
  texto,
  destino,
  alIr,
}: {
  readonly icono: NombreIcono;
  readonly texto: string;
  readonly destino: Fecha | null;
  readonly alIr: (desde: Fecha) => void;
}) {
  return (
    <Boton
      variante="secundario"
      aria-label={texto}
      // No se desactiva del todo: quien llega al límite con el teclado no pierde el lugar.
      aria-disabled={destino === null || undefined}
      className="px-3 sm:px-4 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      onClick={() => {
        if (destino) alIr(destino);
      }}
    >
      <Icono nombre={icono} />
    </Boton>
  );
}

function Pasos({
  deUno,
  anterior,
  siguiente,
  inicio,
  alIr,
}: Pick<Ventana, 'anterior' | 'siguiente'> & {
  readonly deUno: boolean;
  /** Los días en que se abre, con hoy a la vista. */
  readonly inicio: Fecha;
  readonly alIr: (desde: Fecha) => void;
}) {
  return (
    <div className="flex gap-2">
      <Flecha
        icono="izquierda"
        texto={deUno ? 'Día anterior' : 'Una semana antes'}
        destino={anterior}
        alIr={alIr}
      />
      <Boton
        variante="secundario"
        onClick={() => {
          alIr(inicio);
        }}
      >
        Hoy
      </Boton>
      <Flecha
        icono="derecha"
        texto={deUno ? 'Día siguiente' : 'Una semana después'}
        destino={siguiente}
        alIr={alIr}
      />
    </div>
  );
}

/** Mientras se escribe la fecha se ve lo escrito, aunque todavía no lleve a ningún lado. */
function IrAFecha({
  ventana,
  alIr,
}: {
  readonly ventana: Ventana;
  readonly alIr: (f: Fecha) => void;
}) {
  const [escrita, setEscrita] = useState<string | null>(null);
  const { desde, minimo, maximo } = ventana;
  return (
    <Campo
      type="date"
      etiqueta="Ir a una fecha"
      className="w-[10em] sm:w-[11em]"
      min={minimo}
      max={maximo}
      value={escrita ?? desde}
      onBlur={() => {
        setEscrita(null);
      }}
      onChange={({ target: { value } }) => {
        setEscrita(value);
        const fecha = leerFecha(value);
        if (fecha && fecha >= minimo && fecha <= maximo) alIr(fecha);
      }}
    />
  );
}

export function Controles({
  modo,
  ventana,
  hoy,
  vista,
  ancha,
  conPin,
  conPisos,
  alCambiar,
}: {
  readonly modo: Modo;
  readonly ventana: Ventana;
  readonly hoy: Fecha;
  readonly vista: VistaCalendario;
  /** Cabe la cuadrícula: se puede elegir entre ella y un solo día. */
  readonly ancha: boolean;
  readonly conPin: boolean;
  /** Hay más de una forma de agrupar. */
  readonly conPisos: boolean;
  readonly alCambiar: (vista: VistaCalendario) => void;
}) {
  const { desde, noches, anterior, siguiente } = ventana;
  const inicio = inicioDe(hoy, modo);
  const ir = (fecha: Fecha) => {
    // Donde se abre no se escribe en la dirección: mañana, al volver, será otro día.
    alCambiar(conCambio(vista, { desde: fecha === inicio ? null : fecha }));
  };
  const deUno = modo === 'dia';
  return (
    <div className="space-y-4">
      <p aria-live="polite" className="font-titulo text-subtitulo font-semibold">
        {deUno ? textoDelDia(desde, hoy) : textoVentana(desde, sumarDias(desde, noches), hoy)}
      </p>
      <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-4">
        <Pasos {...{ deUno, anterior, siguiente }} inicio={inicio} alIr={ir} />
        <IrAFecha ventana={ventana} alIr={ir} />
      </div>
      {conPin && siguiente === null ? (
        <p className="text-detalle text-texto-suave">
          Con PIN ves hasta el {textoDiaSemana(sumarDias(desde, deUno ? 0 : noches - 1), hoy)}. Para
          ver más, entra con tu contraseña.
        </p>
      ) : null}
      <OpcionesVista {...{ vista, desde, ancha, conPisos, alCambiar }} />
    </div>
  );
}

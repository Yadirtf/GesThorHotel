import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoHabitaciones } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import {
  type GrupoDeReserva,
  hoyEnElHotel,
  nombreGrupo,
  textoFechas,
} from '@/funcionalidades/reservas';

import type { ErrorVer } from '../dominio/folio';
import {
  type ListaDeSinAnticipo,
  type PorPedir,
  porPedir,
  type SinAnticipo,
} from '../dominio/garantia';
import { TEXTO_VER } from './textos-anotar';
import type { ConsultaSinAnticipo } from './use-sin-anticipo';

interface Enlaces {
  readonly enlaceCuenta: (reserva: SinAnticipo) => ReactNode;
  readonly enlaceGrupo: (grupo: GrupoDeReserva) => ReactNode;
}

/** A quién pedirle el anticipo, primero el que llega antes (#94). */
export function ListaSinAnticipo({
  consulta,
  ...enlaces
}: Enlaces & { readonly consulta: ConsultaSinAnticipo }) {
  const { lista, error } = consulta;
  const fallo = error ? <NoCargo {...consulta} error={error} /> : null;
  if (!lista) return fallo ?? <CargandoFichas etiqueta="Cargando las reservas sin anticipo" />;
  return (
    <>
      {fallo}
      <Lista lista={lista} {...enlaces} />
    </>
  );
}

/** Con una lectura anterior a la vista, solo se dice que puede no estar al día. */
function NoCargo({
  lista,
  error,
  cargando,
  reintentar,
}: ConsultaSinAnticipo & { readonly error: ErrorVer }) {
  return (
    <Aviso
      tono={lista ? 'advertencia' : 'peligro'}
      titulo={
        lista ? 'No pudimos actualizar esta lista' : 'No pudimos cargar las reservas sin anticipo'
      }
    >
      <p>
        {error === 'sin-conexion' ? TEXTO_VER[error].detalle : 'Vuelve a intentarlo en un momento.'}
      </p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={reintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}

function Lista({
  lista: { reservas, hayMas },
  ...enlaces
}: Enlaces & { readonly lista: ListaDeSinAnticipo }) {
  if (reservas.length === 0) {
    return (
      <EstadoVacio
        icono="calendario"
        titulo="Nadie te debe el anticipo"
        descripcion="Las reservas por llegar ya tienen un pago o no lo necesitan."
      />
    );
  }
  const hoy = hoyEnElHotel();
  return (
    <>
      <ListaFichas etiqueta="Reservas sin anticipo">
        {porPedir(reservas).map((fila) => (
          <Fila key={fila.primera.reservaId} {...{ fila, hoy }} {...enlaces} />
        ))}
      </ListaFichas>
      {hayMas ? (
        <p className="text-texto-suave">
          Ves las que llegan primero. Las demás aparecerán a medida que registres anticipos.
        </p>
      ) : null}
    </>
  );
}

function Fila({
  fila: { primera, cuantas, total },
  hoy,
  enlaceCuenta,
  enlaceGrupo,
}: Enlaces & { readonly fila: PorPedir; readonly hoy: Fecha }) {
  const { grupo, huesped, numero } = primera;
  // Sin responsable, el número ya es el título.
  const cual = grupo?.responsable ? `Grupo ${grupo.numero} · ` : '';
  return (
    <Ficha
      titulo={grupo ? nombreGrupo(grupo) : (huesped ?? 'Sin datos del huésped')}
      detalles={[
        grupo ? `${cual}${textoHabitaciones(cuantas)} por llegar` : `Reserva ${numero}`,
        textoFechas(primera, hoy).replace(/^d/, 'D'),
      ]}
      accion={
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end">
          <p className="font-semibold tabular-nums">{textoDinero(total)}</p>
          {grupo ? enlaceGrupo(grupo) : enlaceCuenta(primera)}
        </div>
      }
    />
  );
}

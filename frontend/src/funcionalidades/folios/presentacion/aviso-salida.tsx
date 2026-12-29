import { type ReactNode, useState } from 'react';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import { hoyEnElHotel, type Reserva } from '@/funcionalidades/reservas';

import { conSaldoAFavor, debe, type ErrorAnotar, type Folio } from '../dominio/folio';
import type { TextoAviso } from './textos-anotar';
import { textoSaldo } from './textos-folio';
import { textoDuda, textoFallo } from './textos-intento';
import type { Acciones } from './use-acciones';

interface PropiedadesAvisoSalida {
  readonly folio: Folio;
  readonly reserva: Reserva;
  readonly acciones: Acciones;
  readonly enlaceReservas: ReactNode;
}

/** Cómo quedó el check-out: no tiene diálogo, así que lo que la API no aceptó también se dice aquí. */
export function AvisoSalida(propiedades: PropiedadesAvisoSalida) {
  const { salir, reabrir } = propiedades.acciones;
  if (reabrir.hecho) return <SeDeshizo {...propiedades} />;
  if (salir.hecho) return <Salio {...propiedades} salidaId={salir.hecho.movimientoId} />;
  return <NoQuedo {...propiedades} />;
}

function Salio({
  folio,
  reserva: { huesped, numero, salida },
  salidaId,
}: PropiedadesAvisoSalida & { readonly salidaId: string }) {
  if (folio.cierre?.salidaId !== salidaId) {
    return (
      <ZonaEnfocada key={`${salidaId}-deshecho`}>
        <Aviso tono="advertencia" titulo="El check-out quedó y después lo deshicieron">
          Abajo ves cómo está la cuenta.
        </Aviso>
      </ZonaEnfocada>
    );
  }
  return (
    <ZonaEnfocada key={salidaId}>
      <Aviso tono="exito" titulo={`Listo el check-out de ${huesped ?? `la reserva ${numero}`}`}>
        Los cargos ya no cambian.
        {salida === hoyEnElHotel() ? ' Limpieza ya sabe que salió.' : ''}
      </Aviso>
    </ZonaEnfocada>
  );
}

function SeDeshizo({
  folio,
  acciones: { reabrir, abrirConsumo },
  enlaceReservas,
}: PropiedadesAvisoSalida) {
  const motivo = reabrir.hecho?.motivo;
  // Mientras se leía este aviso, alguien ya lo volvió a hacer.
  if (folio.cierre) return null;
  const faltaba = motivo === 'falta-un-consumo' && folio.admiteConsumos;
  return (
    <ZonaEnfocada key={`deshecho-${reabrir.hecho?.movimientoId ?? ''}`}>
      <Aviso tono="exito" titulo="Se deshizo el check-out">
        <p>El huésped vuelve a quedar alojado.</p>
        {faltaba ? (
          <Boton variante="secundario" className="mt-3" onClick={abrirConsumo}>
            Agregar consumo
          </Boton>
        ) : null}
        {motivo === 'reserva-equivocada' ? (
          <div className="mt-1 space-y-3">
            <p>Haz el check-out en la reserva correcta.</p>
            {enlaceReservas}
          </div>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

/** Lo que ya se arregló deja de decirse, sin esperar a que se reintente. */
function yaSeArreglo(error: ErrorAnotar, folio: Folio, reserva: Reserva): boolean {
  if (folio.cierre) return error !== 'salida-ya-hecha';
  if (error === 'salida-debe') return !debe(folio);
  if (error === 'salida-a-favor') return conSaldoAFavor(folio).length === 0;
  return error === 'salida-sin-llegada' && reserva.llegada !== null;
}

function textoDe(error: ErrorAnotar, folio: Folio, { salida }: Reserva): TextoAviso {
  const texto = textoFallo('salir', error, folio);
  if (error === 'salida-debe') return { ...texto, detalle: textoSaldo(folio) };
  if (error === 'salida-a-favor') {
    return { ...texto, detalle: `${textoSaldo(folio)} ${texto.detalle}` };
  }
  return error === 'salida-otro-dia'
    ? { ...texto, detalle: `Es el ${textoDiaSemana(salida, hoyEnElHotel())}.` }
    : texto;
}

function NoQuedo({ folio, reserva, acciones: { salir, hacerSalida } }: PropiedadesAvisoSalida) {
  const { intento, duda } = salir;
  // Al volver a la página, un rechazo viejo ya no es noticia; lo que no se sabe si quedó, sí.
  const [viejo] = useState(intento?.dudaDesde == null ? intento?.pedido.movimientoId : null);
  if (!intento?.error) return null;
  const { error } = intento;
  if (intento.pedido.movimientoId === viejo) return null;
  if (!duda && yaSeArreglo(error, folio, reserva)) return null;
  const { titulo, detalle } = duda ? textoDuda('salir') : textoDe(error, folio, reserva);
  return (
    <ZonaEnfocada key={`${intento.pedido.movimientoId}-${duda ? 'duda' : error}`}>
      <Aviso tono="advertencia" titulo={titulo}>
        <p>{detalle}</p>
        {duda ? (
          <Boton
            variante="secundario"
            className="mt-3"
            onClick={() => {
              hacerSalida(reserva.reservaId);
            }}
          >
            Reintentar
          </Boton>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

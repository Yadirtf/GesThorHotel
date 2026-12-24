import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { TurnoCerrado } from '../dominio/caja';
import { conDiferencia } from '../dominio/diferencias';
import { ArqueoMedios } from './arqueo-medios';
import { nombreDe, textoCuando } from './textos-caja';

/** Cómo quedó: recién cerrada, o ya cerrada por alguien. */
export function ResultadoCierre({
  turno,
  recien,
  ahora,
  enlaceCaja,
}: {
  readonly turno: TurnoCerrado;
  readonly recien: boolean;
  readonly ahora: number;
  readonly enlaceCaja: ReactNode;
}) {
  const { arqueo, cerradaEn, cerradaPor } = turno.cierre;
  const cuantas = conDiferencia(arqueo).length;
  const como =
    cuantas === 0
      ? 'y todo cuadró'
      : `con ${cuantas} ${cuantas === 1 ? 'diferencia' : 'diferencias'}`;
  const deQuien = turno.propia ? 'tu caja' : `la caja de ${nombreDe(turno)}`;
  const efectivo = arqueo.find(({ medio }) => medio === 'efectivo');
  return (
    <>
      <ZonaEnfocada>
        {recien ? (
          <Aviso
            tono={cuantas === 0 ? 'exito' : 'advertencia'}
            titulo={`Cerraste ${deQuien} ${como}`}
          >
            {efectivo ? <p>Dejaste {textoDinero(efectivo.contado)} en efectivo.</p> : null}
          </Aviso>
        ) : (
          <Aviso tono="info" titulo="Esta caja ya está cerrada">
            <p>
              {cerradaPor ? `La cerró ${cerradaPor.nombre ?? 'otra persona'}, ` : 'Se cerró '}
              {textoCuando(cerradaEn, ahora)} No se volvió a cerrar.
            </p>
          </Aviso>
        )}
      </ZonaEnfocada>
      <Tarjeta aria-labelledby="titulo-arqueo" className="space-y-4">
        <h2 id="titulo-arqueo" className="font-titulo text-subtitulo font-semibold">
          Lo que se contó
        </h2>
        <ArqueoMedios arqueo={arqueo} />
      </Tarjeta>
      {enlaceCaja}
    </>
  );
}

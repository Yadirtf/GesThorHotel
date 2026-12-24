import { leerFecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoHabitaciones } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { plazoDe, totalPorApartar } from '../../dominio/borrador-apartar';
import { textoFalloApartar, textoHasta } from './textos-apartadas';
import type { PorApartar } from './use-apartar';

/** Por qué no quedaron. Lo elegido sigue ahí para ajustarlo. */
export function FalloApartar({
  porApartar: {
    envio: { error },
    faltan,
    ajustar,
  },
  enlaceGrupo,
}: {
  readonly porApartar: PorApartar;
  readonly enlaceGrupo: ReactNode;
}) {
  if (!error) return null;
  const { causa, vez } = error;
  const { titulo, detalle } = textoFalloApartar(causa);
  const rechazo = causa.tipo === 'rechazada' ? causa.rechazo : null;
  return (
    <ZonaEnfocada key={vez}>
      <Aviso tono="advertencia" titulo={titulo}>
        <p>{detalle}</p>
        {rechazo === 'agotada' && faltan.length > 0 ? (
          <Boton variante="secundario" className="mt-3" onClick={ajustar}>
            Ajustar a lo que queda
          </Boton>
        ) : null}
        {rechazo === 'id-en-uso' || rechazo === 'compania-archivada' ? (
          <div className="mt-3">{enlaceGrupo}</div>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

/** Cuántas y hasta cuándo, siempre a la vista junto al botón. */
export function BarraApartar({ porApartar }: { readonly porApartar: PorApartar }) {
  const { borrador, envio, estadia, hoy } = porApartar;
  const registrando = porApartar.registrando && borrador.responde === 'persona';
  const total = totalPorApartar(borrador);
  const hasta = leerFecha(plazoDe(borrador, hoy));
  return (
    <BarraAcciones
      fija
      className="mx-0 px-4"
      estado={
        <p aria-live="polite">
          {!estadia ? (
            'Elige las fechas'
          ) : total === 0 ? (
            'Elige las habitaciones'
          ) : (
            <>
              <span className="block font-semibold text-texto">{textoHabitaciones(total)}</span>
              {hasta ? textoHasta(hasta, hoy) : null}
            </>
          )}
        </p>
      }
    >
      <Boton
        className="flex-1 sm:flex-none"
        variante={registrando ? 'secundario' : 'primario'}
        cargando={envio.enviando}
        onClick={porApartar.apartar}
      >
        {envio.enviando ? 'Apartando…' : 'Apartar'}
      </Boton>
    </BarraAcciones>
  );
}

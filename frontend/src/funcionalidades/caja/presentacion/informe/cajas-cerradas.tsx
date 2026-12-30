import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { causaDe, InformeFallido } from '@/funcionalidades/informes';

import type { DiasDeCaja } from '../../aplicacion/puertos/servicio-informe-caja';
import { conDiferencia } from '../../dominio/diferencias';
import type { CajaDelInforme } from '../../dominio/informe';
import { nombreDe, textoComoQuedo, textoCuando } from '../textos-caja';
import { Seccion } from './seccion';
import { senalesDe } from './textos-informe-caja';
import { useCajasDelInforme } from './use-informe-caja';

/** Lleva a una caja. La etiqueta dice cuál, porque hay varias iguales. */
export type EnlaceCaja = (turnoId: string, etiqueta: string) => ReactNode;

export function CajasCerradas({
  sedeId,
  dias,
  enlaceCaja,
}: {
  readonly sedeId: string;
  readonly dias: DiasDeCaja;
  readonly enlaceCaja: EnlaceCaja;
}) {
  const consulta = useCajasDelInforme(sedeId, dias);
  const { data, isFetching, hasNextPage, isFetchingNextPage, isFetchNextPageError } = consulta;
  const causa = causaDe(consulta.error);
  const mas = () => void consulta.fetchNextPage();
  return (
    <Seccion id="titulo-cajas" titulo="Cajas cerradas">
      {data && causa !== 'sin-permiso' ? (
        <ListaFichas etiqueta="Cajas cerradas">
          {data.pages
            .flatMap((p) => p.cajas)
            .map((caja) => (
              <FichaCaja
                key={caja.turno.id}
                {...{ caja, enlaceCaja }}
                ahora={consulta.dataUpdatedAt}
              />
            ))}
        </ListaFichas>
      ) : causa ? null : (
        <CargandoFichas etiqueta="Cargando las cajas…" />
      )}
      {causa && !isFetching ? (
        <InformeFallido
          causa={causa}
          cargando={false}
          alReintentar={isFetchNextPageError ? mas : () => void consulta.refetch()}
        />
      ) : hasNextPage && causa === null ? (
        <Boton variante="secundario" cargando={isFetchingNextPage} onClick={mas}>
          {isFetchingNextPage ? 'Cargando…' : 'Ver más'}
        </Boton>
      ) : null}
    </Seccion>
  );
}

function FichaCaja({
  caja,
  ahora,
  enlaceCaja,
}: {
  readonly caja: CajaDelInforme;
  readonly ahora: number;
  readonly enlaceCaja: EnlaceCaja;
}) {
  const { turno } = caja;
  const abierta = textoCuando(turno.abiertaEn, ahora);
  const cuadro = conDiferencia(turno.cierre.arqueo).length === 0;
  return (
    <Ficha
      titulo={nombreDe(turno)}
      insignias={
        <InsigniaEstado tono={cuadro ? 'exito' : 'advertencia'}>
          {textoComoQuedo(turno.cierre.arqueo)}
        </InsigniaEstado>
      }
      detalles={[
        `Abierta ${abierta}`,
        `Cerrada ${textoCuando(turno.cierre.cerradaEn, ahora)}`,
        ...senalesDe(caja),
      ]}
      accion={enlaceCaja(turno.id, `Ver caja de ${nombreDe(turno)}, abierta ${abierta}`)}
    />
  );
}

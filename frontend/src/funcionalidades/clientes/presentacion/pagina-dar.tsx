import type { ReactNode } from 'react';

import { textoDia } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import {
  type CortesiaEscrita,
  type Hotel,
  hoyEnColombia,
  modulosParaDar,
  ultimoDiaDe,
} from '../dominio/cortesia';
import { CargaFallida } from './carga-fallida';
import { FormularioCortesia } from './formulario-cortesia';
import { nombreModulo } from './textos-clientes';
import { aLaVista, useFicha, useReleerFicha } from './use-clientes';

function textoHecho({ modulo, origen, dias }: CortesiaEscrita): string {
  const hoy = hoyEnColombia();
  const como = origen === 'prueba' ? 'de prueba' : 'de regalo';
  return `Diste ${nombreModulo(modulo)} ${como} hasta el ${textoDia(ultimoDiaDe(dias, hoy), hoy)}`;
}

/** Dar a un hotel un módulo de prueba o de regalo (#74). */
export function PaginaDar({
  hotelId,
  enlaceVolver,
  alPendiente,
  alTerminar,
}: {
  readonly hotelId: string;
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alTerminar: (hecho: string) => void;
}) {
  const ficha = useFicha(hotelId);
  const { datos, causa } = aLaVista(ficha);
  const releer = useReleerFicha(hotelId);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={datos?.razonSocial ?? 'Consola de GesThorHotel'}
        titulo="Dar un módulo"
        descripcion={
          datos && sePuedeDar(datos)
            ? 'Gratis por unos días. Al terminar, el hotel conserva sus datos, en solo lectura.'
            : undefined
        }
      />
      {datos ? (
        <ParaDar
          hotel={datos}
          alPendiente={alPendiente}
          alDar={(quedo, dada) => {
            void releer(quedo);
            alTerminar(textoHecho(dada));
          }}
        />
      ) : causa ? (
        <CargaFallida
          error={causa}
          cargando={ficha.isFetching}
          alReintentar={() => void ficha.refetch()}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando el cliente" cantidad={1} alto="h-96" />
      )}
    </>
  );
}

const sePuedeDar = ({ sedes }: Hotel) => sedes.length > 0 && modulosParaDar().length > 0;

/** Quien llega con la dirección guardada puede no tener nada que dar. */
function ParaDar(propiedades: Parameters<typeof FormularioCortesia>[0]) {
  const { sedes }: Hotel = propiedades.hotel;
  if (sedes.length === 0) {
    return (
      <Aviso tono="info" titulo="Este hotel no tiene sedes activas">
        Cuando active una, podrás darle un módulo.
      </Aviso>
    );
  }
  if (!sePuedeDar(propiedades.hotel)) {
    return (
      <Aviso tono="info" titulo="Todavía no hay módulos para dar">
        Los módulos aparte están en construcción. Cuando uno esté listo, lo podrás dar aquí.
      </Aviso>
    );
  }
  return <FormularioCortesia {...propiedades} />;
}

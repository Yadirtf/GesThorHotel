import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { nocheEnElHotel } from '@/funcionalidades/reservas';

import { type Cierre, cuantosDias, nadaPendiente, quedanOtros } from '../dominio/cierre';
import { cuandoSigue } from './textos-cierre';

interface PropiedadesAlDia {
  readonly cierre: Cierre;
  readonly hoy: Fecha;
  /** Arriba ya se dijo que quedó cerrado: aquí, solo lo que sigue. */
  readonly recienCerrado: boolean;
  readonly enlaceInicio: ReactNode;
}
function AlDia({ cierre, hoy, recienCerrado, enlaceInicio }: PropiedadesAlDia) {
  const sigue = cierre.ultimoCerrado ? cuandoSigue(cierre.ultimoCerrado, hoy) : '';
  if (recienCerrado) {
    return (
      <div className="space-y-4">
        <p className="text-texto-suave">{sigue}</p>
        {enlaceInicio}
      </div>
    );
  }
  return nadaPendiente(cierre) ? (
    <EstadoVacio icono="check" titulo="Estás al día" descripcion={sigue} />
  ) : (
    <Aviso tono="info" titulo="Estás al día">
      <p>{sigue}</p>
    </Aviso>
  );
}

/** Dónde está la sede: su primer cierre, muy atrasada, sin pendientes o al día. */
export function Situacion({ volvio, ...datos }: PropiedadesAlDia & { readonly volvio: boolean }) {
  const { cierre, hoy } = datos;
  const { porCerrar, ultimoCerrado } = cierre;
  const vacio = nadaPendiente(cierre);
  if (!porCerrar) return <AlDia {...datos} />;
  return (
    <>
      {volvio ? (
        <p role="status" className="text-texto-suave">
          Tus marcas siguen aquí. Todavía no se ha cerrado nada.
        </p>
      ) : null}
      {ultimoCerrado ? null : (
        <Aviso tono="info" titulo="Este es tu primer cierre">
          <p>
            Empieza por el {textoDiaSemana(porCerrar.hasta, hoy)}. Los días anteriores no hay que
            cerrarlos. Cerrar deja anotado que alguien revisó el día; el hotel sigue funcionando
            igual.
          </p>
        </Aviso>
      )}
      {quedanOtros(porCerrar, nocheEnElHotel()) ? (
        <Aviso tono="info" titulo="Se cierran hasta 366 días a la vez">
          <p>Al terminar te mostramos los que faltan.</p>
        </Aviso>
      ) : null}
      {vacio ? (
        <EstadoVacio
          icono="check"
          titulo="No quedó nada pendiente"
          descripcion={`Todas las llegadas y salidas están anotadas y no hay cajas abiertas de ${cuantosDias(porCerrar) === 1 ? 'ese día' : 'esos días'}.`}
        />
      ) : null}
    </>
  );
}

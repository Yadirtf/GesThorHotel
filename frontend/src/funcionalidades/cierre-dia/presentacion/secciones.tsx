import type { ReactNode } from 'react';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { Cierre } from '../dominio/cierre';
import { type ComoMarcar, FichaLlegada, tituloDe } from './ficha-llegada';
import { textoCaja } from './textos-cierre';

export interface PropiedadesSecciones extends ComoMarcar {
  readonly cierre: Cierre;
  /** null: no tiene caja. */
  readonly enlaceCaja: { readonly nota: string; readonly enlace: ReactNode } | null;
}

function Seccion({
  titulo,
  cantidad,
  nota,
  pie,
  enColumnas = false,
  children,
}: {
  readonly titulo: string;
  readonly cantidad: string;
  readonly nota: ReactNode;
  /** Que la lista no está completa. */
  readonly pie: string | null;
  readonly enColumnas?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section aria-label={titulo} className="min-w-0 space-y-3">
      <h2 className="font-titulo text-subtitulo font-semibold">
        {titulo} <span className="tabular-nums text-texto-suave">{cantidad}</span>
      </h2>
      <div className="text-texto-suave">{nota}</div>
      <ListaFichas etiqueta={titulo} className={enColumnas ? 'lg:grid-cols-2' : ''}>
        {children}
      </ListaFichas>
      {pie ? <p className="text-texto-suave">{pie}</p> : null}
    </section>
  );
}
const contar = (n: number, hayMas: boolean) => (hayMas ? `más de ${n}` : String(n));

/** Lo que quedó sin resolver. Una sección sin nada no se pinta. */
export function Secciones({ cierre, enlaceCaja, ...como }: PropiedadesSecciones) {
  const { llegadas, salidas, cajas } = cierre;
  return (
    <>
      {llegadas.length > 0 ? (
        <Seccion
          titulo="Llegadas sin resolver"
          enColumnas={llegadas.length > 1}
          cantidad={contar(llegadas.length, cierre.hayMasLlegadas)}
          nota={
            como.marcadas
              ? 'Nadie anotó si llegaron. Marca a quien no llegó; lo que no marques queda pendiente.'
              : 'Nadie anotó si llegaron. Resuélvelas aquí mismo.'
          }
          pie={
            cierre.hayMasLlegadas
              ? `Ves las primeras ${llegadas.length}. Las demás aparecen cuando resuelvas estas; mientras tanto quedan pendientes.`
              : null
          }
        >
          {llegadas.map((llegada) => (
            <FichaLlegada key={llegada.reservaId} {...como} llegada={llegada} />
          ))}
        </Seccion>
      ) : null}
      {salidas.length + cajas.length > 0 ? (
        <div
          className={
            salidas.length > 0 && cajas.length > 0
              ? 'grid grid-cols-1 items-start gap-8 lg:grid-cols-2'
              : ''
          }
        >
          <Salidas {...{ cierre }} hoy={como.hoy} enlaceCuenta={como.enlaceCuenta} />
          <Cajas {...{ cierre, enlaceCaja }} />
        </div>
      ) : null}
    </>
  );
}

function Salidas({
  cierre: { salidas, hayMasSalidas },
  hoy,
  enlaceCuenta,
}: Pick<PropiedadesSecciones, 'cierre' | 'hoy' | 'enlaceCuenta'>) {
  if (salidas.length === 0) return null;
  return (
    <Seccion
      titulo="Salidas sin check‑out"
      cantidad={contar(salidas.length, hayMasSalidas)}
      nota={`Debían irse y nadie anotó su salida.${enlaceCuenta ? '' : ' Pídele a quien atiende las cuentas que haga el check‑out.'}`}
      pie={hayMasSalidas ? `Ves las ${salidas.length} más recientes.` : null}
    >
      {salidas.map((salida) => (
        <Ficha
          key={salida.reservaId}
          accionDebajo
          titulo={tituloDe(salida)}
          detalles={[
            ...(salida.huesped ? [`Reserva ${salida.numero}`] : []),
            `Debía salir el ${textoDiaSemana(salida.salida, hoy)}`,
          ]}
          accion={enlaceCuenta?.(salida, true)}
        />
      ))}
    </Seccion>
  );
}

function Cajas({
  cierre: { cajas, hayMasCajas },
  enlaceCaja,
}: Pick<PropiedadesSecciones, 'cierre' | 'enlaceCaja'>) {
  if (cajas.length === 0) return null;
  return (
    <Seccion
      titulo="Cajas abiertas"
      cantidad={contar(cajas.length, hayMasCajas)}
      nota={
        <>
          <p>
            Seguían abiertas al terminar el día. Avísale a cada persona para que cuente y cierre la
            suya.{enlaceCaja ? ` ${enlaceCaja.nota}` : ''}
          </p>
          {enlaceCaja ? <div className="mt-3">{enlaceCaja.enlace}</div> : null}
        </>
      }
      pie={hayMasCajas ? `Ves las ${cajas.length} que llevan más tiempo abiertas.` : null}
    >
      {cajas.map((caja) => (
        <Ficha
          key={`${caja.persona ?? ''} ${caja.abiertaEn.getTime()}`}
          titulo={caja.persona ?? 'Alguien que ya no está en el equipo'}
          detalles={[
            textoCaja(caja),
            ...(caja.persona ? [] : ['La puede cerrar quien supervisa las cajas.']),
          ]}
        />
      ))}
    </Seccion>
  );
}

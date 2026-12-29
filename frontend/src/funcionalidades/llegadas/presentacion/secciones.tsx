import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { ListaFichas } from '@/compartido/ui/lista-fichas';
import type { useNoLlego } from '@/funcionalidades/reservas';

import type { Lista, Turno } from '../dominio/turno';
import { type Comunes, FichaDeAyer, FichaLlegada, FichaSalida } from './fichas';
import type { PropiedadesListas } from './listas-del-turno';
import { resumenDe, resumenSalen, SIN_NADIE, TITULOS } from './textos-llegadas';

type PropiedadesSeccion = Comunes & { readonly turno: Turno };

function Seccion({
  lista,
  cantidad,
  nota,
  children,
}: {
  readonly lista: Lista;
  readonly cantidad: number;
  readonly nota?: ReactNode;
  readonly children: ReactNode;
}) {
  const id = `lista-${lista}`;
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-3">
      <h2
        id={id}
        tabIndex={-1}
        className="scroll-mt-24 outline-none font-titulo text-subtitulo font-semibold"
      >
        {TITULOS[lista]} <span className="tabular-nums text-texto-suave">{cantidad}</span>
      </h2>
      {cantidad === 0 ? (
        <p className="text-texto-suave">{SIN_NADIE[lista]}</p>
      ) : (
        <>
          {nota ? <div className="text-texto-suave">{nota}</div> : null}
          <ListaFichas etiqueta={TITULOS[lista]}>{children}</ListaFichas>
        </>
      )}
    </section>
  );
}

export const Llegan = ({ turno: { llegan }, ...comunes }: PropiedadesSeccion) => (
  <Seccion lista="llegan" cantidad={llegan.length} nota={resumenDe(llegan)}>
    {llegan.map((llegada) => (
      <FichaLlegada key={llegada.estadia.reservaId} llegada={llegada} {...comunes} />
    ))}
  </Seccion>
);

export const Salen = ({ turno: { salen }, ...comunes }: PropiedadesSeccion) => (
  <Seccion lista="salen" cantidad={salen.length} nota={resumenSalen(salen)}>
    {salen.map((salida) => (
      <FichaSalida key={salida.estadia.reservaId} salida={salida} {...comunes} />
    ))}
  </Seccion>
);

export const LlegabanAyer = ({
  turno: { llegabanAyer },
  alPedirContrasena,
  noLlego,
  ...comunes
}: PropiedadesSeccion &
  Pick<PropiedadesListas, 'alPedirContrasena'> & {
    readonly noLlego: Pick<ReturnType<typeof useNoLlego>, 'pedir' | 'buscando'>;
  }) => (
  <Seccion
    lista="ayer"
    cantidad={llegabanAyer.length}
    nota={<AyudaDeAyer alPedirContrasena={alPedirContrasena} />}
  >
    {llegabanAyer.map((movimiento) => (
      <FichaDeAyer
        key={movimiento.estadia.reservaId}
        movimiento={movimiento}
        alNoLlego={alPedirContrasena ? null : noLlego.pedir}
        buscando={noLlego.buscando === movimiento.estadia.reservaId}
        {...comunes}
      />
    ))}
  </Seccion>
);

function AyudaDeAyer({ alPedirContrasena }: Pick<PropiedadesListas, 'alPedirContrasena'>) {
  return (
    <>
      <p>
        Nadie anotó que llegaran. Si alguien ya está alojado, haz su check-in; si no vino, márcalo.
      </p>
      {alPedirContrasena ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p>Para marcar que alguien no llegó, entra con tu contraseña.</p>
          <Boton variante="secundario" onClick={alPedirContrasena}>
            Entrar con contraseña
          </Boton>
        </div>
      ) : null}
    </>
  );
}

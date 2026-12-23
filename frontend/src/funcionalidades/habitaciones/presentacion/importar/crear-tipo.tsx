import { Fragment, type ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Icono } from '@/compartido/ui/iconos';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { PaginaNuevoTipo } from '../pagina-nuevo-tipo';

/** El primero de la sede es un paso del camino; los demás son un desvío del que se vuelve al archivo. */
export function CrearTipo({
  sedeId,
  nombre,
  primero,
  enlaceVolver,
  editando,
  alPendiente,
  alVolver,
}: {
  readonly sedeId: string;
  readonly nombre: string;
  readonly primero: boolean;
  readonly enlaceVolver: ReactNode;
  readonly editando: boolean;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alVolver: () => void;
}) {
  const Zona = primero ? Fragment : ZonaEnfocada;
  const volverSinCrear = () => {
    if (!editando || window.confirm('Aún no has creado el tipo. ¿Volver sin crearlo?')) alVolver();
  };
  return (
    <Zona {...(primero ? {} : { className: 'space-y-8' })}>
      <PaginaNuevoTipo
        sedeId={sedeId}
        comoPaso={primero}
        nombreInicial={nombre}
        enlaceVolver={primero ? enlaceVolver : <VolverAlArchivo alVolver={volverSinCrear} />}
        alCrear={alVolver}
        alPendiente={alPendiente}
      />
    </Zona>
  );
}

function VolverAlArchivo({ alVolver }: { readonly alVolver: () => void }) {
  return (
    <Boton variante="fantasma" className="self-start px-1" onClick={alVolver}>
      <Icono nombre="flecha" className="rotate-180" />
      Volver al archivo
    </Boton>
  );
}

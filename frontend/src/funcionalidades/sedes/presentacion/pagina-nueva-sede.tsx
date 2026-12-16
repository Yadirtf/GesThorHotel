import { useRef, useState, type ReactNode, type SyntheticEvent } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Sede } from '../dominio/sede';
import { AvisoDeResultado } from './aviso-error-sedes';
import { CamposDeSede } from './campos-sede';
import { useCasosSedes } from './contexto-sedes';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { useAccionSedes } from './use-sedes';
import { useCamposSede } from './use-campos-sede';

export interface PropiedadesPaginaNuevaSede {
  /** «Ver tus sedes» e «Ir a Tu equipo», para después de crearla (los pone la ruta). */
  readonly enlaceSedes: ReactNode;
  readonly enlaceEquipo: ReactNode;
  /** «← Tus sedes», arriba del título: la salida sin agregar nada. */
  readonly enlaceVolver: ReactNode;
}

/** Agregar una sede en tres datos. El id se genera una vez: tocar «Agregar» dos veces no crea dos sedes. */
export function PaginaNuevaSede({
  enlaceSedes,
  enlaceEquipo,
  enlaceVolver,
}: PropiedadesPaginaNuevaSede) {
  const casos = useCasosSedes();
  const refFormulario = useRef<HTMLFormElement>(null);
  const campos = useCamposSede(null);
  const [sedeId, setSedeId] = useState(() => crypto.randomUUID());
  const crear = useAccionSedes(casos.crear);
  const creada = crear.data?.ok ? crear.data.valor : null;
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    crear.mutate(
      { sedeId, ...campos.datos },
      {
        onSuccess: (r) => {
          if (r.ok || r.error.tipo !== 'datos') return;
          campos.setErrores(r.error.campos);
          enfocarPrimerError(refFormulario.current);
        },
      },
    );
  };
  if (creada) {
    const otra = () => {
      campos.reiniciar(null);
      setSedeId(crypto.randomUUID());
      crear.reset();
    };
    return (
      <Creada sede={creada} enlaceSedes={enlaceSedes} enlaceEquipo={enlaceEquipo} alOtra={otra} />
    );
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo="Sedes"
        titulo="Agregar una sede"
        descripcion="Nombre y municipio son obligatorios. Después le asignas su equipo."
      />
      <AvisoDeResultado resultado={crear.data} clave={crear.submittedAt} conFormulario />
      <Tarjeta aria-label="Datos de la sede">
        <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-6">
          <CamposDeSede campos={campos} />
          <Boton type="submit" className="w-full sm:w-auto" cargando={crear.isPending}>
            {crear.isPending ? 'Agregando sede…' : 'Agregar sede'}
          </Boton>
        </form>
      </Tarjeta>
    </>
  );
}

function Creada({
  sede,
  enlaceSedes,
  enlaceEquipo,
  alOtra,
}: {
  readonly sede: Sede;
  readonly enlaceSedes: ReactNode;
  readonly enlaceEquipo: ReactNode;
  readonly alOtra: () => void;
}) {
  return (
    <ZonaEnfocada className="space-y-8">
      <EncabezadoPagina
        antetitulo="Sedes"
        titulo={`Listo. ${sede.nombre} ya es parte de tu hotel`}
        descripcion="Ahora invita a su equipo o dale un rol en ella a alguien que ya trabaja contigo."
      />
      <div className="flex flex-col gap-3 sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
        {enlaceEquipo}
        {enlaceSedes}
        <Boton variante="fantasma" onClick={alOtra}>
          Agregar otra sede
        </Boton>
      </div>
    </ZonaEnfocada>
  );
}

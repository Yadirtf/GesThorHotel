import { type ReactNode, useState } from 'react';

import { textoNit } from '@/compartido/ui/texto-nit';
import { BarraAviso } from '@/compartido/ui/barra-aviso';
import { Boton } from '@/compartido/ui/boton';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Huesped } from '../dominio/huespedes';
import { AvisoCompania } from './aviso-compania';
import { ConAutorizacion } from './con-autorizacion';
import { PermisoCompania } from './permiso-compania';
import { type CompaniaElegida, useCompania } from './use-compania';

export type ElegirCompania = (propiedades: {
  readonly actual: string | null;
  /** Que la lista tome el foco al salir. No, si antes hay que leer un aviso. */
  readonly enfocar: boolean;
  readonly alElegir: (compania: CompaniaElegida) => void;
}) => ReactNode;

interface PropiedadesSeccion {
  readonly huesped: Huesped;
  readonly elegirCompania: ElegirCompania;
  readonly enlaceContacto: ReactNode;
  readonly claseEnlace: string;
}
const BLOQUEO = {
  cerrado: 'Aún no puedes asociar su empresa',
  porQueCerrado: 'Estamos terminando de revisar el texto de autorización.',
  antesDe: 'asociar su empresa',
};
type Compania = ReturnType<typeof useCompania>;

/** Por cuál empresa o agencia viene: a ella se le cobrará (#92). */
export function SeccionCompania(propiedades: PropiedadesSeccion) {
  const compania = useCompania(propiedades.huesped);
  const { refTitulo, accion, eligiendo, elegida, hecho, cancelar, deshacer, cerrarHecho } =
    compania;
  return (
    <>
      <Tarjeta aria-labelledby="titulo-compania" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="titulo-compania"
            ref={refTitulo}
            tabIndex={-1}
            className="font-titulo text-subtitulo font-semibold outline-none"
          >
            Empresa
          </h2>
          {/* Arriba: la lista puede ser larga. */}
          {eligiendo && !elegida ? (
            <Boton variante="secundario" onClick={cancelar}>
              Cancelar
            </Boton>
          ) : null}
        </div>
        <AvisoCompania {...compania} />
        {eligiendo ? (
          <Eligiendo compania={compania} {...propiedades} />
        ) : (
          <LaQueTiene compania={compania} huesped={propiedades.huesped} />
        )}
      </Tarjeta>
      <BarraAviso
        texto={hecho?.texto ?? null}
        tono="exito"
        {...(hecho?.quitada && !hecho.quitada.archivada && !accion.isPending
          ? { accion: { texto: 'Deshacer', alTocar: deshacer } }
          : {})}
        alCerrar={cerrarHecho}
      />
    </>
  );
}

function LaQueTiene({
  compania: { accion, abrir, quitar },
  huesped: { compania },
}: {
  readonly compania: Compania;
  readonly huesped: Huesped;
}) {
  if (!compania) {
    return (
      <>
        <p>Si viene por una empresa o agencia, asóciala para saber a quién cobrarle.</p>
        <Boton variante="secundario" onClick={abrir}>
          Asociar empresa
        </Boton>
      </>
    );
  }
  const { razonSocial, nit, archivada } = compania;
  return (
    <>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 font-semibold break-words">{razonSocial}</p>
          {archivada ? <InsigniaEstado tono="neutro">Archivada</InsigniaEstado> : null}
        </div>
        <p className="text-texto-suave tabular-nums">{textoNit(nit)}</p>
        {archivada ? <p>Ya no se usa en el hotel. Cámbiala o quítala.</p> : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <Boton
          variante="secundario"
          aria-label={`Cambiar ${razonSocial} por otra empresa`}
          disabled={accion.isPending}
          onClick={abrir}
        >
          Cambiar
        </Boton>
        <Boton
          variante="secundario"
          aria-label={`Quitar ${razonSocial}`}
          cargando={accion.isPending}
          onClick={quitar}
        >
          Quitar
        </Boton>
      </div>
    </>
  );
}

/** Si hay que pedirle permiso, primero se comprueba que haya texto que leerle: elegir en vano molesta. */
function Eligiendo({
  compania,
  huesped,
  elegirCompania,
  enlaceContacto,
  claseEnlace,
}: { readonly compania: Compania } & PropiedadesSeccion) {
  const { accion, elegida, elegir } = compania;
  const lista = elegirCompania({
    actual: huesped.compania?.companiaId ?? null,
    enfocar: !accion.data,
    alElegir: elegir,
  });
  return huesped.autorizacion.cubreCompania ? (
    elegida ? (
      <Guardando compania={compania} elegida={elegida} />
    ) : (
      lista
    )
  ) : (
    <ConAutorizacion enlaceContacto={enlaceContacto} textos={BLOQUEO} enfocar>
      {(autorizacion) =>
        elegida ? (
          <PermisoCompania {...{ huesped, elegida, autorizacion, claseEnlace, compania }} />
        ) : (
          lista
        )
      }
    </ConAutorizacion>
  );
}

/** Ya autorizó: solo falta guardarla. Si falla la red, lo elegido sigue aquí. */
function Guardando({
  compania: { accion, abrir, reintentar, cancelar },
  elegida,
}: {
  readonly compania: Compania;
  readonly elegida: CompaniaElegida;
}) {
  // Al fallar, el foco es del aviso; al reintentar, del botón.
  const [enfocar] = useState(!accion.data);
  const cual = (
    <>
      <p className="font-semibold break-words">{elegida.razonSocial}</p>
      <p className="text-texto-suave tabular-nums">{textoNit(elegida.nit)}</p>
    </>
  );
  return (
    <>
      {enfocar ? <ZonaEnfocada>{cual}</ZonaEnfocada> : cual}
      <div className="flex flex-wrap gap-3">
        <Boton cargando={accion.isPending} onClick={reintentar}>
          {accion.isPending ? 'Guardando…' : 'Reintentar'}
        </Boton>
        {accion.isPending ? null : (
          <>
            <Boton variante="secundario" onClick={abrir}>
              Elegir otra
            </Boton>
            <Boton variante="secundario" onClick={cancelar}>
              Cancelar
            </Boton>
          </>
        )}
      </div>
    </>
  );
}

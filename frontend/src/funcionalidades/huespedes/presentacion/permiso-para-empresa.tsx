import { type ReactNode, useEffect, useId, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ErrorCampo } from '@/compartido/ui/partes-campo';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Huesped } from '../dominio/huespedes';
import { CargaFallida } from './carga-fallida';
import { ConAutorizacion } from './con-autorizacion';
import { FaltaPermiso } from './falta-permiso';
import { NuevaAutorizacion } from './nueva-autorizacion';
import { BLOQUEO_COMPANIA } from './textos-compania';
import { useHuesped } from './use-huespedes';

const PERMISO = 'Permiso para guardar la empresa';
const TEXTOS = { guardar: 'Guardar permiso', cancelar: 'Seguir sin empresa' };

interface Propiedades {
  readonly huespedId: string;
  readonly enlaceContacto: ReactNode;
  readonly claseEnlace: string;
  readonly error: string | undefined;
  /** Debe ser estable: avisa si falta el permiso, y que ya no al quitarse. */
  readonly alFaltar: (falta: boolean) => void;
  readonly alSeguirSinEmpresa: () => void;
}

/**
 * Al hacer algo a nombre de alguien que viene por una empresa (#92): si lo que autorizó no la incluye, se le lee el
 * texto nuevo ahí mismo. Si su ficha no carga se puede seguir: la API lo comprueba igual.
 */
export function PermisoParaEmpresa({
  huespedId,
  enlaceContacto,
  claseEnlace,
  error,
  alFaltar,
  alSeguirSinEmpresa,
}: Propiedades) {
  const consulta = useHuesped(huespedId);
  const { data } = consulta;
  const [guardado, setGuardado] = useState(false);
  const huesped = data?.ok ? data.valor : null;
  const falta = huesped !== null && !huesped.autorizacion.cubreCompania;
  useEffect(() => {
    alFaltar(falta);
    return () => {
      alFaltar(false);
    };
  }, [falta, alFaltar]);
  if (guardado) {
    return (
      <ZonaEnfocada>
        <Aviso tono="exito" titulo="Guardamos su permiso" />
      </ZonaEnfocada>
    );
  }
  if (data?.ok === false) {
    return (
      <Tarjeta aria-label={PERMISO} className="space-y-4">
        <p>No pudimos ver si autorizó guardar su empresa.</p>
        <CargaFallida
          error={data.error}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
        <Boton variante="secundario" onClick={alSeguirSinEmpresa}>
          {TEXTOS.cancelar}
        </Boton>
      </Tarjeta>
    );
  }
  if (!huesped || !falta) return null;
  return (
    <Pedirlo
      {...{ huesped, enlaceContacto, claseEnlace, error, alSeguirSinEmpresa }}
      alGuardar={() => {
        setGuardado(true);
      }}
    />
  );
}

/** Por qué hace falta, el texto que se le lee y las dos salidas. */
function Pedirlo({
  huesped,
  enlaceContacto,
  claseEnlace,
  error,
  alSeguirSinEmpresa,
  alGuardar,
}: Omit<Propiedades, 'huespedId' | 'alFaltar'> & {
  readonly huesped: Huesped;
  readonly alGuardar: () => void;
}) {
  const idError = useId();
  return (
    <Tarjeta>
      <div
        role="group"
        aria-label={PERMISO}
        aria-describedby={error ? idError : undefined}
        {...(error ? { 'data-invalido': '', tabIndex: -1 } : {})}
        className="scroll-mt-24 space-y-5 rounded-control"
      >
        <ZonaEnfocada>
          <FaltaPermiso />
        </ZonaEnfocada>
        {error ? <ErrorCampo id={idError}>{error}</ErrorCampo> : null}
        <ConAutorizacion enlaceContacto={enlaceContacto} textos={BLOQUEO_COMPANIA}>
          {(autorizacion) => (
            <NuevaAutorizacion
              {...{ huesped, autorizacion, claseEnlace }}
              textos={TEXTOS}
              enfocar={false}
              alCancelar={alSeguirSinEmpresa}
              alLograr={alGuardar}
            />
          )}
        </ConAutorizacion>
      </div>
    </Tarjeta>
  );
}

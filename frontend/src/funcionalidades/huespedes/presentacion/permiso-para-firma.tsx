import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { CargaFallida } from './carga-fallida';
import { ConAutorizacion, type TextosBloqueo } from './con-autorizacion';
import { NuevaAutorizacion } from './nueva-autorizacion';
import { useHuesped } from './use-huespedes';

const TEXTOS = { guardar: 'Guardar permiso y firmar', cancelar: 'Seguir sin firma' };
const BLOQUEO: TextosBloqueo = {
  cerrado: 'Aún no puedes guardar su firma',
  porQueCerrado: 'Estamos terminando de revisar el texto de autorización.',
  antesDe: 'guardar su firma',
};

/** Quien autorizó un texto que no nombraba la firma: se le lee el nuevo antes de pasarle el equipo (#98). */
export function PermisoParaFirma({
  huespedId,
  enlaceContacto,
  claseEnlace,
  alSeguirSinFirma,
  alGuardar,
}: {
  readonly huespedId: string;
  readonly enlaceContacto: ReactNode;
  readonly claseEnlace: string;
  readonly alSeguirSinFirma: () => void;
  readonly alGuardar: () => void;
}) {
  const consulta = useHuesped(huespedId);
  const { data } = consulta;
  const seguir = (
    <Boton variante="secundario" onClick={alSeguirSinFirma}>
      {TEXTOS.cancelar}
    </Boton>
  );
  if (!data) return <CargandoFichas etiqueta="Cargando al huésped" cantidad={1} />;
  if (!data.ok) {
    return (
      <div className="space-y-4">
        <CargaFallida
          error={data.error}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
        {seguir}
      </div>
    );
  }
  return (
    <div role="group" aria-label="Permiso para guardar la firma" className="space-y-5">
      <ZonaEnfocada>
        <p>
          <strong className="font-semibold">Falta su permiso para guardar la firma.</strong> Lo que
          autorizó antes no la incluía. Léele el texto nuevo.
        </p>
      </ZonaEnfocada>
      <ConAutorizacion enlaceContacto={enlaceContacto} textos={BLOQUEO}>
        {(autorizacion) => (
          <NuevaAutorizacion
            {...{ autorizacion, claseEnlace }}
            huesped={data.valor}
            textos={TEXTOS}
            enPersona
            enfocar={false}
            alCancelar={alSeguirSinFirma}
            alLograr={alGuardar}
          />
        )}
      </ConAutorizacion>
    </div>
  );
}

import { useMutation } from '@tanstack/react-query';
import { useEffect } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Icono } from '@/compartido/ui/iconos';

import type { DocumentoOculto } from '../dominio/huespedes';
import { AvisoDeFallo } from './aviso-error-huespedes';
import { useCasosHuespedes } from './contexto-huespedes';
import { ETIQUETA_DOCUMENTO, textoDocumento } from './textos-huespedes';

/**
 * El documento, solo el final hasta que se pida. El número completo vive mientras se ve: se borra al ocultarlo, al
 * salir o al cambiar de pestaña.
 */
export function DocumentoProtegido({
  huespedId,
  documento,
  fijo,
}: {
  readonly huespedId: string;
  readonly documento: DocumentoOculto;
  /** Con la ficha bloqueada no se puede ver. */
  readonly fijo: boolean;
}) {
  const casos = useCasosHuespedes();
  const ver = useMutation({ mutationFn: () => casos.revelar(huespedId), gcTime: 0 });
  const { reset } = ver;
  useEffect(() => {
    const ocultar = () => {
      if (document.visibilityState === 'hidden') reset();
    };
    if (fijo) reset();
    document.addEventListener('visibilitychange', ocultar);
    return () => {
      document.removeEventListener('visibilitychange', ocultar);
    };
  }, [reset, fijo]);
  // Al retirar la autorización, lo que se estuviera viendo también se oculta.
  const visto = !fijo && ver.data?.ok ? ver.data.valor : null;
  return (
    <div className="space-y-2">
      <p aria-live="polite" className="tabular-nums">
        {visto ? `${ETIQUETA_DOCUMENTO[visto.tipo]}: ` : textoDocumento(documento)}
        {visto ? <strong className="break-all">{visto.numero}</strong> : null}
      </p>
      {fijo ? null : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Boton
            variante="secundario"
            cargando={ver.isPending}
            onClick={() => {
              if (visto) reset();
              else ver.mutate();
            }}
          >
            <Icono nombre={visto ? 'ojoCerrado' : 'ojo'} />
            {visto ? 'Ocultar' : 'Ver número'}
          </Boton>
          <span className="text-detalle text-texto-suave">Queda registrado quién lo ve.</span>
        </div>
      )}
      <AvisoDeFallo resultado={ver.data} clave={ver.submittedAt} />
    </div>
  );
}

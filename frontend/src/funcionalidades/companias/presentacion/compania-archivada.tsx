import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Compania } from '../dominio/companias';
import { AvisoDeFallo } from './aviso-error-companias';
import { useCasosCompanias } from './contexto-companias';
import { textoContacto, textoCredito } from './textos-companias';
import { useAccionCompanias } from './use-companias';

/** Sus datos, sin poder cambiarlos: la única salida es volver a usarla. */
export function Archivada({
  compania,
  alReactivar,
}: {
  readonly compania: Compania;
  readonly alReactivar: () => void;
}) {
  const casos = useCasosCompanias();
  const accion = useAccionCompanias(() => casos.reactivar(compania.companiaId));
  return (
    <Tarjeta aria-label="Datos de la empresa" className="space-y-4">
      <AvisoDeFallo resultado={accion.data} clave={accion.submittedAt} />
      <p>{textoCredito(compania.credito)}</p>
      <p className="break-words">{textoContacto(compania)}</p>
      <p className="text-texto-suave">Para cambiar sus datos, primero vuelve a usarla.</p>
      <Boton
        className="h-auto max-w-full py-2 whitespace-normal"
        cargando={accion.isPending}
        onClick={() => {
          accion.mutate(undefined, {
            onSuccess: (r) => {
              if (r.ok) alReactivar();
            },
          });
        }}
      >
        Volver a usarla
      </Boton>
    </Tarjeta>
  );
}

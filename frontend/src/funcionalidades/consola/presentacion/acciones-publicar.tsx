import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { type Confirmacion, DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';

import type { EstadoOferta, Respuesta } from '../dominio/oferta-editable';
import { AvisoError, errorDe } from './aviso-error';
import { useCasosConsola } from './contexto-consola';

const CONFIRMAR = {
  publicar: {
    titulo: '¿Publicar estos precios?',
    descripcion:
      'Cualquiera podrá verlos. Para corregirlos tendrás que publicar otra vez. Quien ya contrató conserva su precio.',
    boton: 'Publicar',
    variante: 'primario',
  },
  descartar: {
    titulo: '¿Descartar los cambios?',
    descripcion: 'El borrador vuelve a quedar igual a lo publicado. No se puede deshacer.',
    boton: 'Descartar',
    variante: 'peligro',
  },
} as const satisfies Record<string, Confirmacion>;
type Accion = keyof typeof CONFIRMAR;
const HECHO: Record<Accion, string> = {
  publicar: 'Precios publicados. Los hoteles los verán en un minuto.',
  descartar: 'Descartaste los cambios',
};

interface PropiedadesAcciones {
  readonly estado: EstadoOferta;
  readonly recargar: () => Promise<unknown>;
  readonly puedePublicar: boolean;
  readonly alTerminar: (hecho: string) => void;
}

function useAccion({ estado, recargar, alTerminar }: PropiedadesAcciones) {
  const casos = useCasosConsola();
  const [abierta, setAbierta] = useState<Accion | null>(null);
  const accion = useMutation({
    mutationFn: (cual: Accion): Respuesta<void> =>
      cual === 'publicar' ? casos.publicar(estado.revision) : casos.descartar(estado),
    onSuccess: async (r) => {
      setAbierta(null);
      // Se vuelve a revisar con lo último a la vista.
      if (!r.ok && r.error.tipo === 'cambio') await recargar();
    },
  });
  const confirmar = () => {
    if (!abierta) return;
    accion.mutate(abierta, {
      onSuccess: (r) => {
        if (r.ok) alTerminar(HECHO[abierta]);
      },
    });
  };
  return { abierta, setAbierta, accion, confirmar };
}

export function AccionesPublicar(propiedades: PropiedadesAcciones) {
  const { estado, puedePublicar } = propiedades;
  const { abierta, setAbierta, accion, confirmar } = useAccion(propiedades);
  const error = errorDe(accion.data);
  return (
    <div className="space-y-4">
      {error ? (
        <AvisoError error={error} clave={accion.submittedAt}>
          {error.tipo === 'cambio' ? <p>Esto es lo último: revísalo otra vez.</p> : null}
        </AvisoError>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {puedePublicar ? (
          <Boton
            onClick={() => {
              setAbierta('publicar');
            }}
          >
            Publicar
          </Boton>
        ) : null}
        {estado.publicada?.oferta ? (
          <Boton
            variante="secundario"
            onClick={() => {
              setAbierta('descartar');
            }}
          >
            Descartar cambios
          </Boton>
        ) : null}
      </div>
      <DialogoConfirmar
        confirmacion={abierta && CONFIRMAR[abierta]}
        cargando={accion.isPending}
        alCancelar={() => {
          setAbierta(null);
        }}
        alConfirmar={confirmar}
      />
    </div>
  );
}

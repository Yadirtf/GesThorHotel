import { useMutation } from '@tanstack/react-query';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { useCasosInventario } from '../contexto-inventario';
import { ERROR_ENVIO } from './textos-importar';
import type { ImportarVivo } from './use-importar';

/** Por qué no se pudo enviar. El archivo leído sigue en la pantalla. */
export function ErrorDeEnvio({
  envio,
  alSeguir,
}: {
  readonly envio: ImportarVivo['envio'];
  readonly alSeguir: (importacionId: string) => void;
}) {
  const resultado = envio.data;
  if (!resultado || resultado.ok) return null;
  const { error } = resultado;
  const { titulo, detalle } = ERROR_ENVIO[error.tipo];
  const { variables: enviadas } = envio;
  return (
    <ZonaEnfocada>
      <Aviso tono={error.tipo === 'en-curso' ? 'advertencia' : 'peligro'} titulo={titulo}>
        <p>{detalle}</p>
        {error.tipo === 'filas' ? (
          <ul className="mt-2 list-disc pl-5">
            {error.filas.slice(0, 5).map(({ posicion, mensaje }) => (
              <li
                key={posicion}
              >{`${enviadas[posicion]?.numero ?? 'Toda la lista'}: ${mensaje}.`}</li>
            ))}
          </ul>
        ) : null}
        {error.tipo === 'en-curso' ? <VerLaOtra alSeguir={alSeguir} /> : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

function VerLaOtra({ alSeguir }: { readonly alSeguir: (importacionId: string) => void }) {
  const { importacion } = useCasosInventario();
  const busqueda = useMutation({
    mutationFn: importacion.ultima,
    onSuccess: (r) => {
      if (r.ok && r.valor) alSeguir(r.valor.importacionId);
    },
  });
  return (
    <Boton
      variante="secundario"
      className="mt-3"
      cargando={busqueda.isPending}
      onClick={() => {
        busqueda.mutate();
      }}
    >
      Ver cómo va
    </Boton>
  );
}

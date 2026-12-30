import type { Fecha } from '@gesthor/dominio';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorCierre } from '../dominio/cierre';
import type { MarcaQuitada } from '../dominio/marcas';
import {
  EN_DUDA,
  NO_CARGO,
  NO_CARGO_OTRO,
  NO_CERRO,
  textoQuitada,
  textosHecho,
  tituloHecho,
} from './textos-cierre';
import type { Cerrar } from './use-cerrar';

const Quitadas = ({ quitadas }: { readonly quitadas: readonly MarcaQuitada[] }) => (
  <ul className="space-y-1">
    {quitadas.map((quitada) => (
      <li key={quitada.numero}>{textoQuitada(quitada)}</li>
    ))}
  </ul>
);

/** Cómo terminó lo último que se hizo. */
export function AvisosCierre({
  cerrar: { hecho, error, enDuda, enviando, pregunta },
  quitadas,
  entendido,
  hoy,
}: {
  readonly cerrar: Cerrar;
  readonly quitadas: readonly MarcaQuitada[];
  readonly entendido: () => void;
  readonly hoy: Fecha;
}) {
  if (pregunta || enviando) return null;
  if (enDuda) {
    return (
      <ZonaEnfocada key="duda">
        <Aviso tono="advertencia" titulo={EN_DUDA.titulo}>
          <p>{EN_DUDA.detalle}</p>
        </Aviso>
      </ZonaEnfocada>
    );
  }
  if (hecho) {
    return (
      <ZonaEnfocada key="hecho">
        <Aviso tono="exito" titulo={tituloHecho(hecho.pedido, hoy)}>
          {textosHecho(hecho.pedido, hecho.quedo).map((texto) => (
            <p key={texto}>{texto}</p>
          ))}
        </Aviso>
      </ZonaEnfocada>
    );
  }
  if (error && error !== 'sin-conexion' && error !== 'inesperado') {
    const { titulo, detalle } = NO_CERRO[error];
    return (
      <ZonaEnfocada key={error}>
        <Aviso tono="advertencia" titulo={titulo}>
          {error === 'cambio' && quitadas.length > 0 ? (
            <Quitadas quitadas={quitadas} />
          ) : (
            <p>{detalle}</p>
          )}
        </Aviso>
      </ZonaEnfocada>
    );
  }
  // Cambiaron solas mientras se miraba: se dice sin quitarle el foco a nadie.
  return quitadas.length > 0 ? (
    <Aviso tono="info" titulo="Quitamos marcas que ya no valían">
      <Quitadas quitadas={quitadas} />
      <Boton variante="secundario" className="mt-3" onClick={entendido}>
        Entendido
      </Boton>
    </Aviso>
  ) : null;
}

export function NoCargo({
  causa,
  cargando,
  reintentar,
}: {
  readonly causa: ErrorCierre;
  readonly cargando: boolean;
  readonly reintentar: () => void;
}) {
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar el cierre del día">
      <p>{NO_CARGO[causa] ?? NO_CARGO_OTRO}</p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={reintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}

/** Falló al volver a leer: lo último sigue a la vista. */
export const SinActualizar = ({
  cargando,
  actualizar,
}: {
  readonly cargando: boolean;
  readonly actualizar: () => void;
}) => (
  <Aviso tono="advertencia" titulo="No se pudo actualizar">
    <p>Ves lo último que cargó. Puedes seguir: antes de cerrar lo comprobamos.</p>
    <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={actualizar}>
      Actualizar
    </Boton>
  </Aviso>
);

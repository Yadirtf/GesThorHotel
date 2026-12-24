import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorGrupo, RechazoGrupo } from '../../dominio/grupo';
import { noAlcanza } from '../../dominio/lineas-grupo';
import { textoFalloGrupo, textoHay } from './textos-grupo';
import type { VentaDeGrupo } from './use-vender-grupo';

/** Lo que se aclara mirando cómo quedó el grupo. */
const VER_EL_GRUPO: ReadonlySet<RechazoGrupo> = new Set([
  'id-en-uso',
  'ya-liberadas',
  'apartadas-no-encontradas',
  'compania-archivada',
]);

/** Por qué no quedó. Lo elegido sigue ahí para ajustarlo. */
export function AvisoFallo({
  grupo: {
    envio: { error },
    venta: { lineas },
    lote,
    ajustar,
  },
  enlaceGrupo,
}: {
  readonly grupo: VentaDeGrupo;
  /** Al grupo que ya había quedado con esos datos. */
  readonly enlaceGrupo: ReactNode;
}) {
  if (!error) return null;
  const { causa, vez } = error;
  const { titulo, detalle } = textoFalloGrupo(causa, lote !== null);
  const faltan = lineas.filter(noAlcanza);
  return (
    <ZonaEnfocada key={vez}>
      <Aviso tono="advertencia" titulo={titulo}>
        <p>{detalle}</p>
        {causa.tipo === 'rechazada' && causa.rechazo === 'agotada' && faltan.length > 0 ? (
          <>
            <ul className="mt-2 font-medium">
              {faltan.map(({ tipoId, nombre, libres, cuantas }) => (
                <li key={tipoId}>
                  {nombre}: {textoHay(libres, lote !== null).toLowerCase()} y elegiste {cuantas}
                </li>
              ))}
            </ul>
            <Boton variante="secundario" className="mt-3" onClick={ajustar}>
              Ajustar a lo que queda
            </Boton>
          </>
        ) : null}
        {causa.tipo === 'rechazada' &&
        (VER_EL_GRUPO.has(causa.rechazo) || (lote && causa.rechazo === 'agotada')) ? (
          <div className="mt-3">{enlaceGrupo}</div>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

/** Se mandó y no hubo respuesta: pudo quedar. Hasta saberlo no se cambia nada, para no vender dos veces. */
export function EnDuda({
  resumen,
  promesa,
  siNoAparece,
  envio: { enviando, error },
  repetir,
  alDescartar,
  enlaceGrupos,
}: {
  /** Lo que se había pedido. */
  readonly resumen: ReactNode;
  /** Por qué es seguro reintentar. */
  readonly promesa: string;
  readonly siNoAparece: string;
  readonly envio: {
    readonly enviando: boolean;
    readonly error: {
      readonly causa: { readonly tipo: ErrorGrupo['tipo'] };
      readonly vez: number;
    } | null;
  };
  readonly repetir: () => void;
  readonly alDescartar: () => void;
  readonly enlaceGrupos: ReactNode;
}) {
  const muySeguido = error?.causa.tipo === 'muy-seguido';
  return (
    <ZonaEnfocada key={error?.vez}>
      <Tarjeta aria-label="Sin confirmar">
        <Aviso tono="advertencia" titulo="No sabemos si quedó">
          <p>
            {muySeguido
              ? 'Espera un minuto y vuelve a intentarlo.'
              : 'No recibimos respuesta. Revisa tu internet y reintenta.'}{' '}
            {promesa}
          </p>
          <div className="mt-2">{resumen}</div>
          <div className="mt-3 flex flex-wrap gap-3">
            <Boton cargando={enviando} onClick={repetir}>
              {enviando ? 'Reintentando…' : 'Reintentar'}
            </Boton>
            {enlaceGrupos}
          </div>
        </Aviso>
        <p className="mt-4 text-texto-suave">{siNoAparece}, puedes empezar de nuevo.</p>
        <Boton variante="fantasma" disabled={enviando} onClick={alDescartar}>
          Empezar de nuevo
        </Boton>
      </Tarjeta>
    </ZonaEnfocada>
  );
}

import { useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { textoFalloHoja } from './textos-hoja';
import type { PedirFirma } from './use-pedir-firma';

/** Lo que pasó mientras el equipo estuvo con el huésped, si recepción tiene que saberlo. */
export function ComoVolvio({
  pedir,
  releer,
}: {
  readonly pedir: PedirFirma;
  readonly releer: () => Promise<void>;
}) {
  const { fallo, enDuda, ultimo } = pedir;
  if (enDuda) return <SinSaber key={enDuda.intentos} pedir={pedir} />;
  if (!fallo) {
    return ultimo === 'descartada' ? (
      <ZonaEnfocada>
        <p>Quitamos la firma de esta pantalla.</p>
      </ZonaEnfocada>
    ) : null;
  }
  const { titulo, detalle } = textoFalloHoja(fallo);
  return (
    <ZonaEnfocada key={fallo}>
      <Aviso tono="advertencia" titulo={titulo}>
        <p>{detalle}</p>
        {fallo === 'deshecha' || fallo === 'no-encontrada' ? (
          <Boton variante="secundario" className="mt-3" onClick={() => void releer()}>
            Ver cómo quedó
          </Boton>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

/** Pudo quedar guardada aunque la respuesta no llegara: no se afirma lo uno ni lo otro. */
function SinSaber({
  pedir: { fallo, guardando, guardarAhora, descartar },
}: {
  readonly pedir: PedirFirma;
}) {
  const [descartando, setDescartando] = useState(false);
  const porQue = fallo && textoFalloHoja(fallo);
  return (
    <>
      <ZonaEnfocada>
        <Aviso tono="advertencia" titulo="No sabemos si la firma quedó guardada">
          {porQue ? (
            <p>
              {porQue.titulo}. {porQue.detalle}
            </p>
          ) : null}
          <p>No cierres esta pantalla hasta guardarla.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Boton cargando={guardando} onClick={() => void guardarAhora()}>
              {guardando ? 'Guardando…' : 'Guardar ahora'}
            </Boton>
            <Boton
              variante="secundario"
              disabled={guardando}
              onClick={() => {
                setDescartando(true);
              }}
            >
              Descartarla
            </Boton>
          </div>
        </Aviso>
      </ZonaEnfocada>
      <Dialogo
        abierto={descartando}
        alCerrar={() => {
          setDescartando(false);
        }}
        titulo="¿Descartar esta firma?"
        descripcion="Se quita de esta pantalla. Si no quedó guardada, el huésped tendrá que firmar otra vez."
        acciones={
          <>
            <Boton variante="peligro" onClick={descartar}>
              Descartar la firma
            </Boton>
            <Boton
              variante="secundario"
              data-foco-inicial
              onClick={() => {
                setDescartando(false);
              }}
            >
              Conservarla
            </Boton>
          </>
        }
      />
    </>
  );
}

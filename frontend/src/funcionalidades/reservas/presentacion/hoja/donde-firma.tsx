import { useEffect, useId, useRef, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CuadroFirma } from '@/compartido/ui/cuadro-firma';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { ErrorCampo } from '@/compartido/ui/partes-campo';
import { useMedio } from '@/compartido/ui/use-medio';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { LARGO_NOMBRE } from '../../dominio/hoja';
import type { FirmaHuesped } from './use-firma-huesped';

function textoGuardar({ paso, modo }: FirmaHuesped): string {
  if (paso.en === 'guardando') return 'Guardando…';
  if (paso.en === 'en-duda') return 'Reintentar';
  return modo === 'trazo' ? 'Guardar firma' : 'Guardar mi nombre';
}

/** El recuadro o el nombre escrito, y guardarlo. */
export function DondeFirma({ firma }: { readonly firma: FirmaHuesped }) {
  const formulario = useRef<HTMLFormElement>(null);
  const { modo, nombre, falta, paso } = firma;
  /** Ya se mandó: no se cambia lo que se está guardando. */
  const quieto = paso.en !== 'firmando';
  return (
    <form
      ref={formulario}
      noValidate
      className="space-y-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (paso.en === 'guardando') return;
        void firma.guardar().then((seMando) => {
          if (!seMando) enfocarPrimerError(formulario.current);
        });
      }}
    >
      {modo === 'trazo' ? (
        <ConDibujo {...{ firma, quieto }} />
      ) : (
        <Campo
          etiqueta="Su nombre completo"
          autoComplete="off"
          autoCapitalize="words"
          maxLength={LARGO_NOMBRE.maximo}
          value={nombre}
          readOnly={quieto}
          error={falta ?? undefined}
          autoFocus
          onChange={(e) => {
            firma.escribir(e.target.value);
          }}
        />
      )}
      {paso.en === 'en-duda' ? (
        <ZonaEnfocada>
          <Aviso tono="advertencia" titulo="No pudimos confirmar que quedó guardada">
            Su firma sigue aquí. Intente otra vez o devuelva el equipo a recepción.
          </Aviso>
        </ZonaEnfocada>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" cargando={paso.en === 'guardando'}>
          {textoGuardar(firma)}
        </Boton>
        {quieto ? null : <OtraForma firma={firma} />}
      </div>
    </form>
  );
}

function ConDibujo({
  firma: { trazo, falta, hayDibujo, borrar, volvioADibujar },
  quieto,
}: {
  readonly firma: FirmaHuesped;
  readonly quieto: boolean;
}) {
  const zona = useRef<HTMLDivElement>(null);
  const conDedo = useMedio('(pointer: coarse)');
  const idError = useId();
  const etiqueta = conDedo ? 'Firme aquí con el dedo' : 'Firme aquí con el ratón';
  const [enfocar] = useState(volvioADibujar);
  useEffect(() => {
    if (enfocar) zona.current?.focus();
  }, [enfocar]);
  return (
    <div
      ref={zona}
      role="group"
      aria-label="Su firma"
      aria-describedby={falta ? idError : undefined}
      tabIndex={-1}
      {...(falta ? { 'data-invalido': '' } : {})}
      className="scroll-mt-4 space-y-3 outline-none"
    >
      <div className="flex min-h-(--altura-control) max-w-lg flex-wrap items-center justify-between gap-x-3">
        <p className="font-semibold">{etiqueta}</p>
        {hayDibujo && !quieto ? (
          <Boton
            variante="fantasma"
            onClick={() => {
              borrar();
              zona.current?.focus();
            }}
          >
            Borrar
          </Boton>
        ) : null}
      </div>
      {falta ? (
        <div role="alert">
          <ErrorCampo id={idError}>{falta}</ErrorCampo>
        </div>
      ) : null}
      <CuadroFirma {...{ trazo, etiqueta }} bloqueado={quieto} />
    </div>
  );
}

const OtraForma = ({ firma: { modo, cambiarModo } }: { readonly firma: FirmaHuesped }) => (
  <Boton
    variante="secundario"
    onClick={() => {
      cambiarModo(modo === 'trazo' ? 'nombre' : 'trazo');
    }}
  >
    {modo === 'trazo' ? 'Escribir mi nombre' : 'Prefiero dibujar'}
  </Boton>
);

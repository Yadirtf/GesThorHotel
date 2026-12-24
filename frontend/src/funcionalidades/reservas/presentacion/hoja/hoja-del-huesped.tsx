import { useEffect, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { PantallaPrestada } from '@/compartido/ui/pantalla-prestada';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorHoja, Firma, HojaDeLlegada } from '../../dominio/hoja';
import { DatosHoja } from './datos-hoja';
import { DondeFirma } from './donde-firma';
import { type GuardarFirma, useFirmaHuesped } from './use-firma-huesped';

/** Cómo volvió el equipo a recepción. */
export type AlVolver =
  | { readonly como: 'firmada' | 'sin-firma' }
  | { readonly como: 'rechazada'; readonly error: ErrorHoja }
  /** No se sabe si quedó: recepción la guarda sin volver a pedirla. */
  | { readonly como: 'en-duda'; readonly firma: Firma };

const ESPERA_MS = 1000;

/**
 * La hoja que lee y firma el huésped en el equipo del hotel (#98). Se le habla de «usted». No es una ruta: así no
 * queda en el historial, y el huésped no llega de aquí a otra pantalla sin decir que es de recepción.
 */
export function HojaDelHuesped({
  hoja,
  guardar,
  alVolver,
}: {
  readonly hoja: HojaDeLlegada;
  readonly guardar: GuardarFirma;
  readonly alVolver: (como: AlVolver) => void;
}) {
  const firma = useFirmaHuesped(guardar);
  const [saliendo, setSaliendo] = useState(false);
  const { paso } = firma;
  const termino = paso.en === 'guardada' || paso.en === 'rechazada';
  const volver = () => {
    if (paso.en === 'guardada') alVolver({ como: 'firmada' });
    else if (paso.en === 'rechazada') alVolver({ como: 'rechazada', error: paso.error });
    else if (paso.en === 'en-duda') alVolver({ como: 'en-duda', firma: firma.firma });
    else alVolver({ como: 'sin-firma' });
  };
  const preguntar = () => {
    // Mientras se guarda no se sabe todavía cómo terminó; al terminar, solo queda devolver el equipo.
    if (paso.en !== 'guardando' && !termino) setSaliendo(true);
  };
  return (
    <PantallaPrestada
      etiqueta="Hoja de llegada"
      encabezado={hoja.sede}
      salida="Soy de recepción"
      alPedirSalir={() => {
        if (termino) volver();
        else preguntar();
      }}
      alEscapar={preguntar}
    >
      {termino ? (
        <Final guardada={paso.en === 'guardada'} alVolver={volver} />
      ) : (
        <>
          <h2 className="font-titulo text-titulo font-semibold">Su hoja de llegada</h2>
          <DatosHoja hoja={hoja} />
          <DondeFirma firma={firma} />
        </>
      )}
      <TerminarAqui
        abierto={saliendo}
        seBorra={firma.sePierde && paso.en === 'firmando'}
        alSeguir={() => {
          setSaliendo(false);
        }}
        alVolver={volver}
      />
    </PantallaPrestada>
  );
}

function Final({
  guardada,
  alVolver,
}: {
  readonly guardada: boolean;
  readonly alVolver: () => void;
}) {
  // Aparece un momento después, en su espacio: un doble toque en «Guardar firma» no le abre la app al huésped.
  const [listo, setListo] = useState(false);
  useEffect(() => {
    const espera = window.setTimeout(() => {
      setListo(true);
    }, ESPERA_MS);
    return () => {
      window.clearTimeout(espera);
    };
  }, []);
  return (
    <ZonaEnfocada className="space-y-6">
      <Aviso
        tono={guardada ? 'exito' : 'advertencia'}
        titulo={guardada ? 'Gracias. Su firma quedó guardada.' : 'No pudimos guardar su firma'}
      >
        Devuelva el equipo a recepción, por favor.
      </Aviso>
      <Boton variante="secundario" className={listo ? '' : 'invisible'} onClick={alVolver}>
        Volver a recepción
      </Boton>
    </ZonaEnfocada>
  );
}

const TerminarAqui = ({
  abierto,
  seBorra,
  alSeguir,
  alVolver,
}: {
  readonly abierto: boolean;
  readonly seBorra: boolean;
  readonly alSeguir: () => void;
  readonly alVolver: () => void;
}) => (
  <Dialogo
    abierto={abierto}
    alCerrar={alSeguir}
    titulo="¿Terminar aquí?"
    descripcion="Esta parte es de recepción. Si usted es el huésped, siga con su hoja."
    acciones={
      <>
        <Boton variante="secundario" onClick={alVolver}>
          Volver a recepción
        </Boton>
        <Boton data-foco-inicial onClick={alSeguir}>
          Seguir con la hoja
        </Boton>
      </>
    }
  >
    {seBorra ? <p>La firma sin guardar se borrará.</p> : null}
  </Dialogo>
);

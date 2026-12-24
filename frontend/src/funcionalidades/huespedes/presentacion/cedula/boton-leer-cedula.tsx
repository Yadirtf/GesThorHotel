import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';
import { Icono } from '@/compartido/ui/iconos';

import type { CedulaLeida } from '../../dominio/cedula-leida';
import { useCasosHuespedes } from '../contexto-huespedes';
import { CamaraCedula } from './camara-cedula';

/** Llena los datos leyendo el reverso de la cédula. No sale donde no hay cómo usar la cámara. */
export function BotonLeerCedula({
  ocupado,
  mientras,
  alLeer,
  alEscribir,
}: {
  readonly ocupado: boolean;
  /** Lo que dice mientras se busca a quien se leyó, si no lo dice otro botón. */
  readonly mientras?: string;
  readonly alLeer: (cedula: CedulaLeida) => void;
  /** Prefirió escribirlo: hay que llevar el foco a donde se escribe. */
  readonly alEscribir: () => void;
}) {
  const { camara } = useCasosHuespedes();
  const [abierta, setAbierta] = useState(false);
  if (!camara) return null;
  const cerrar = () => {
    setAbierta(false);
  };
  return (
    <>
      <Boton
        variante="secundario"
        className="h-auto max-w-full whitespace-normal"
        disabled={ocupado && !mientras}
        cargando={ocupado && Boolean(mientras)}
        onClick={() => {
          setAbierta(true);
        }}
      >
        {ocupado && mientras ? (
          mientras
        ) : (
          <>
            <Icono nombre="camara" />
            Leer cédula con la cámara
          </>
        )}
      </Boton>
      <HojaInferior
        abierto={abierta}
        alCerrar={cerrar}
        titulo="Leer la cédula"
        centradaEnEscritorio
      >
        <CamaraCedula
          camara={camara}
          alLeer={(cedula) => {
            cerrar();
            alLeer(cedula);
          }}
          alCerrar={cerrar}
          alEscribir={() => {
            cerrar();
            // La hoja devuelve el foco al botón al cerrarse; después va a donde se escribe.
            window.setTimeout(alEscribir);
          }}
        />
      </HojaInferior>
    </>
  );
}

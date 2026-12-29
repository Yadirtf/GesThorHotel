import { type ReactNode, useState } from 'react';

import { Campo } from '@/compartido/ui/campo';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';
import { verNit } from '@/compartido/ui/vista-nit';

import type { Compania } from '../dominio/companias';
import { type CompaniaEscrita, leerCompania } from '../dominio/validar-compania';
import {
  CampoRazonSocial,
  type PropiedadesCampos,
  SeccionContacto,
  SeccionCredito,
} from './campos-compania';
import { useCasosCompanias } from './contexto-companias';
import { MarcoFormulario } from './marco-formulario';
import { ayudaNit } from './textos-companias';
import { useFormularioCompania } from './use-formulario-compania';

const VACIA: CompaniaEscrita = {
  nit: '',
  razonSocial: '',
  correo: '',
  telefono: '',
  conCredito: false,
  plazo: '',
  cupo: '',
};

interface PropiedadesFormulario {
  /** Si también decide el plazo y el tope. */
  readonly puedeFiar: boolean;
  /** «Ver empresa»: a la que ya tiene ese NIT. */
  readonly enlaceRepetida: (compania: Compania) => ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alTerminar: (registrada: Compania) => void;
}

export function PaginaNuevaCompania({
  enlaceVolver,
  ...formulario
}: PropiedadesFormulario & { readonly enlaceVolver: ReactNode }) {
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina titulo="Registrar una empresa" descripcion="Ten a mano su RUT." />
      <Formulario {...formulario} />
    </>
  );
}

function Formulario({ puedeFiar, enlaceRepetida, alPendiente, alTerminar }: PropiedadesFormulario) {
  const casos = useCasosCompanias();
  // El id se genera una vez: tocar el botón dos veces no registra dos.
  const [companiaId] = useState(() => crypto.randomUUID());
  const formulario = useFormularioCompania<CompaniaEscrita>({
    inicial: () => VACIA,
    validar: (escrita) => {
      const leida = leerCompania(escrita);
      return leida.ok ? {} : leida.error;
    },
    guardar: (escrita) => casos.registrar(companiaId, escrita),
    alGuardar: alTerminar,
    alPendiente,
  });
  const { escrito, errores, cambiar, alSalir } = formulario;
  const campos: PropiedadesCampos = {
    escrito,
    errores,
    alCambiar: (cambio, cuales) => {
      cambiar((antes) => ({ ...antes, ...cambio }), cuales);
    },
    alSalir,
  };
  return (
    <MarcoFormulario
      formulario={formulario}
      textoBoton="Registrar empresa"
      accionDeError={(error) =>
        error.tipo === 'repetida' && error.cual ? enlaceRepetida(error.cual) : null
      }
    >
      <SeccionFormulario
        titulo="Datos para facturar"
        descripcion="El NIT no se puede cambiar después: revísalo con el RUT."
      >
        <CampoNit
          nit={escrito.nit}
          error={errores.nit}
          alCambiar={(nit) => {
            cambiar((antes) => ({ ...antes, nit }), ['nit']);
          }}
          alSalir={() => {
            alSalir(['nit']);
          }}
        />
        <CampoRazonSocial {...campos} />
      </SeccionFormulario>
      <SeccionContacto {...campos} />
      <SeccionCredito {...campos} acordado={null} puedeFiar={puedeFiar} />
    </MarcoFormulario>
  );
}

function CampoNit({
  nit,
  error,
  alCambiar,
  alSalir,
}: {
  readonly nit: string;
  readonly error: string | undefined;
  readonly alCambiar: (nit: string) => void;
  readonly alSalir: () => void;
}) {
  return (
    <Campo
      etiqueta="NIT"
      ayuda={ayudaNit(verNit(nit))}
      ayudaViva
      inputMode="numeric"
      autoComplete="off"
      maxLength={24}
      aria-required
      value={nit}
      error={error}
      onChange={(e) => {
        alCambiar(e.target.value);
      }}
      onBlur={() => {
        if (nit.trim()) alSalir();
      }}
    />
  );
}

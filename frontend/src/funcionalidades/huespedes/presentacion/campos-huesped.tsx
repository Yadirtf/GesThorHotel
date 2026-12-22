import { TIPOS_DOCUMENTO, type TipoDocumento } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { Campo } from '@/compartido/ui/campo';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { FilaCampos } from '@/compartido/ui/seccion-formulario';

import type { Campos } from '../dominio/huespedes';
import type { HuespedEscrito } from '../dominio/validar-huesped';
import { ETIQUETA_DOCUMENTO } from './textos-huespedes';

const OPCIONES = TIPOS_DOCUMENTO.map((valor) => ({ valor, texto: ETIQUETA_DOCUMENTO[valor] }));

/** Lo que cambia de un campo y qué errores deja de tener sentido mostrar. */
export type CambiarHuesped = (cambio: Partial<HuespedEscrito>, campos: readonly string[]) => void;

/** Quién es: el documento, el nombre como aparece en él y el celular. */
export function CamposHuesped({
  escrito,
  errores,
  documentoGuardado,
  pideDocumento = true,
  enfocarDocumento = false,
  alCambiar,
  alSalir,
}: {
  readonly escrito: HuespedEscrito;
  readonly errores: Campos;
  /** Al corregir: el documento que ya tiene. */
  readonly documentoGuardado?: ReactNode;
  readonly pideDocumento?: boolean;
  readonly enfocarDocumento?: boolean;
  readonly alCambiar: CambiarHuesped;
  readonly alSalir: (campos: readonly string[]) => void;
}) {
  return (
    <>
      {documentoGuardado}
      {pideDocumento ? (
        <CamposDocumento {...{ escrito, errores, alCambiar, alSalir, enfocarDocumento }} />
      ) : null}
      <FilaCampos>
        <Campo
          etiqueta="Nombres"
          autoComplete="off"
          maxLength={80}
          aria-required
          value={escrito.nombres}
          error={errores.nombres}
          onChange={(e) => {
            alCambiar({ nombres: e.target.value }, ['nombres']);
          }}
        />
        <Campo
          etiqueta="Apellidos (opcional)"
          autoComplete="off"
          maxLength={80}
          value={escrito.apellidos}
          error={errores.apellidos}
          onChange={(e) => {
            alCambiar({ apellidos: e.target.value }, ['apellidos']);
          }}
        />
      </FilaCampos>
      <CampoCelular {...{ escrito, errores, alCambiar, alSalir }} />
    </>
  );
}

function CamposDocumento({
  escrito,
  errores,
  alCambiar,
  alSalir,
  enfocarDocumento = false,
}: Omit<Parameters<typeof CamposHuesped>[0], 'documentoGuardado' | 'pideDocumento'>) {
  // Sin el tipo no se puede decir si el número está bien.
  const revisar = () => {
    if (escrito.tipoDocumento !== '' && escrito.numero !== '') alSalir(['documento.numero']);
  };
  const dePasaporte = escrito.tipoDocumento === 'pasaporte';
  return (
    <FilaCampos>
      <CampoSeleccion
        etiqueta="Tipo de documento"
        indicacion="Elige el tipo"
        autoFocus={enfocarDocumento}
        opciones={OPCIONES}
        value={escrito.tipoDocumento}
        error={errores['documento.tipo']}
        onBlur={revisar}
        onChange={(e) => {
          alCambiar({ tipoDocumento: e.target.value as TipoDocumento | '' }, [
            'documento.tipo',
            'documento.numero',
          ]);
        }}
      />
      <Campo
        etiqueta="Número de documento"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        inputMode={dePasaporte || escrito.tipoDocumento === '' ? 'text' : 'numeric'}
        maxLength={25}
        value={escrito.numero}
        error={errores['documento.numero']}
        onBlur={revisar}
        onChange={(e) => {
          alCambiar({ numero: e.target.value }, ['documento.numero']);
        }}
      />
    </FilaCampos>
  );
}

function CampoCelular({
  escrito,
  errores,
  alCambiar,
  alSalir,
}: Pick<Parameters<typeof CamposHuesped>[0], 'escrito' | 'errores' | 'alCambiar' | 'alSalir'>) {
  return (
    <Campo
      etiqueta="Celular"
      type="tel"
      inputMode="tel"
      autoComplete="off"
      maxLength={25}
      ayuda="Si es de otro país, empieza con + y el indicativo."
      value={escrito.telefono}
      error={errores.telefono}
      onBlur={() => {
        alSalir(['telefono']);
      }}
      onChange={(e) => {
        alCambiar({ telefono: e.target.value }, ['telefono', 'documento.numero']);
      }}
    />
  );
}

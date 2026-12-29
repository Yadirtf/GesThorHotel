import type { ChangeEvent } from 'react';

import { Campo } from '@/compartido/ui/campo';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { FilaCampos, SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import type { Campos, Credito } from '../dominio/companias';
import type { DatosEscritos } from '../dominio/validar-compania';
import { textoCredito } from './textos-companias';

export interface PropiedadesCampos {
  readonly escrito: DatosEscritos;
  readonly errores: Campos;
  readonly alCambiar: (cambio: Partial<DatosEscritos>, campos: readonly string[]) => void;
  readonly alSalir: (campos: readonly string[]) => void;
}

/** Lo que tiene toda empresa, nueva o guardada: razón social, contacto y crédito. El NIT va aparte: no se corrige. */
export function CampoRazonSocial({ escrito, errores, alCambiar, alSalir }: PropiedadesCampos) {
  return (
    <Campo
      etiqueta="Razón social"
      ayuda="Tal como aparece en su RUT."
      autoComplete="off"
      maxLength={200}
      aria-required
      value={escrito.razonSocial}
      error={errores.razonSocial}
      onChange={(e) => {
        alCambiar({ razonSocial: e.target.value }, ['razonSocial']);
      }}
      onBlur={() => {
        // Pasar de largo no es un error todavía.
        if (escrito.razonSocial.trim()) alSalir(['razonSocial']);
      }}
    />
  );
}

/** «Escribe uno de los dos» habla de ambos: al escribir en cualquiera, el error se va. */
const CONTACTO = ['correo', 'telefono'] as const;

export function SeccionContacto({ escrito, errores, alCambiar, alSalir }: PropiedadesCampos) {
  const enlazar = (campo: (typeof CONTACTO)[number]) => ({
    value: escrito[campo],
    error: errores[campo],
    autoComplete: 'off',
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      alCambiar({ [campo]: e.target.value }, CONTACTO);
    },
    onBlur: () => {
      if (escrito[campo].trim()) alSalir([campo]);
    },
  });
  return (
    <SeccionFormulario titulo="Contacto" descripcion="A dónde le cobras. Basta con uno de los dos.">
      <Campo
        etiqueta="Correo"
        type="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        {...enlazar('correo')}
      />
      <Campo
        etiqueta="Teléfono"
        ayuda="Celular o fijo. El fijo, con el 60 y la ciudad."
        type="tel"
        inputMode="tel"
        maxLength={30}
        className="sm:max-w-72"
        {...enlazar('telefono')}
      />
    </SeccionFormulario>
  );
}

/** El crédito lo pone el dueño: a los demás se les dice cómo está y a quién pedirle (#101). */
export function SeccionCredito({
  acordado,
  puedeFiar,
  ...campos
}: PropiedadesCampos & { readonly acordado: Credito | null; readonly puedeFiar: boolean }) {
  if (puedeFiar) return <CamposCredito {...campos} />;
  return (
    <SeccionFormulario titulo="Crédito" descripcion="El plazo y el tope los pone el dueño.">
      <p>{textoCredito(acordado)}</p>
    </SeccionFormulario>
  );
}

function CamposCredito({ escrito, errores, alCambiar, alSalir }: PropiedadesCampos) {
  return (
    <SeccionFormulario
      titulo="Crédito"
      descripcion="Si le das plazo, se hospedan hoy y la empresa te paga después."
    >
      <GrupoOpciones
        titulo="¿Le das crédito?"
        opciones={[
          { valor: 'no', texto: 'No, paga al salir' },
          { valor: 'si', texto: 'Sí, paga después' },
        ]}
        elegida={escrito.conCredito ? 'si' : 'no'}
        alElegir={(valor) => {
          alCambiar({ conCredito: valor === 'si' }, ['plazo', 'cupo']);
        }}
      />
      {escrito.conCredito ? (
        <FilaCampos>
          <Campo
            etiqueta="¿Cuántos días le das?"
            ayuda="Desde la fecha de la factura, entre 1 y 90."
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            aria-required
            value={escrito.plazo}
            error={errores.plazo}
            onChange={(e) => {
              alCambiar({ plazo: e.target.value }, ['plazo']);
            }}
            onBlur={() => {
              if (escrito.plazo.trim()) alSalir(['plazo']);
            }}
          />
          <CampoDinero
            etiqueta="Tope (opcional)"
            ayuda="Lo máximo que puede deberte al tiempo. Vacío es sin tope."
            cifras={escrito.cupo}
            error={errores.cupo}
            alCambiar={(cupo) => {
              alCambiar({ cupo }, ['cupo']);
            }}
          />
        </FilaCampos>
      ) : null}
    </SeccionFormulario>
  );
}

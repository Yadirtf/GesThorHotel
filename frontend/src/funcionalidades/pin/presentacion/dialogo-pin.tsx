import { useId } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { Dialogo } from '@/compartido/ui/dialogo';

import { AvisoErrorPin } from './aviso-error-pin';
import { useFormularioPin } from './use-formulario-pin';

export interface PropiedadesDialogoPin {
  /** Ya tiene uno: se cambia. */
  readonly cambia: boolean;
  readonly alCerrar: () => void;
  readonly alGuardar: () => void;
}

/** Crear o cambiar el PIN. Pide la contraseña: una sesión abierta ajena no debe dejar una entrada permanente. */
export function DialogoPin({ cambia, alCerrar, alGuardar }: PropiedadesDialogoPin) {
  const { formulario, enlazar, enviar, guardar, error } = useFormularioPin(alGuardar);
  const idFormulario = useId();
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={cambia ? 'Cambiar tu PIN' : 'Crear tu PIN'}
      descripcion="Son 6 números que solo sabes tú. Sirven únicamente en los dispositivos compartidos de tu sede."
      acciones={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form={idFormulario} cargando={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar PIN'}
          </Boton>
        </>
      }
    >
      <form
        ref={formulario}
        id={idFormulario}
        noValidate
        onSubmit={enviar}
        className="space-y-4 [&_input[inputmode]]:font-mono [&_input[inputmode]]:tracking-widest"
      >
        <AvisoErrorPin
          key={guardar.submittedAt}
          enfocado
          error={error}
          titulo="No se guardó tu PIN"
        />
        <CampoContrasena
          etiqueta="PIN nuevo"
          secreto="PIN"
          inputMode="numeric"
          // Así el navegador no ofrece guardarlo como contraseña.
          autoComplete="one-time-code"
          aria-required
          {...enlazar('pin')}
        />
        <Campo
          etiqueta="Repite el PIN"
          type="password"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-required
          {...enlazar('repetido')}
        />
        <CampoContrasena
          etiqueta="Tu contraseña"
          autoComplete="current-password"
          aria-required
          {...enlazar('contrasena')}
        />
      </form>
    </Dialogo>
  );
}

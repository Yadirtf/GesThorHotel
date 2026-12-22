import { type SyntheticEvent, useEffect, useId, useRef, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { Dialogo } from '@/compartido/ui/dialogo';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import { type ErrorDispositivos, LARGO_NOMBRE } from '../dominio/dispositivo';
import { AvisoErrorDispositivos } from './aviso-error-dispositivos';
import { useCasosDispositivos } from './contexto-dispositivos';
import { useAccionDispositivos } from './use-dispositivos';

export interface PropiedadesDialogoMarcar {
  readonly sede: { readonly sedeId: string; readonly nombre: string };
  readonly abierto: boolean;
  readonly alCerrar: () => void;
  readonly alMarcar: () => void;
}

/** Dice qué cambia antes de marcar y pide el único dato que hace falta: un nombre para reconocerlo en la lista. */
export function DialogoMarcar({ sede, abierto, alCerrar, alMarcar }: PropiedadesDialogoMarcar) {
  const casos = useCasosDispositivos();
  const [nombre, setNombre] = useState('');
  const marcar = useAccionDispositivos(sede.sedeId, casos.marcar, () => {
    setNombre('');
    alCerrar();
    alMarcar();
  });
  const idFormulario = useId();
  const error = marcar.data?.ok === false ? marcar.data.error : null;
  const formulario = useFoco(abierto, error);
  const cerrar = () => {
    marcar.reset();
    alCerrar();
  };
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!marcar.isPending) marcar.mutate(nombre);
  };
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={cerrar}
      titulo="¿Marcar este dispositivo como compartido?"
      descripcion={`Quedará para ${sede.nombre} durante 90 días; después tendrás que marcarlo de nuevo. Toda sesión abierta aquí se cerrará tras 15 minutos sin uso, también la tuya.`}
      acciones={
        <>
          <Boton variante="secundario" onClick={cerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form={idFormulario} cargando={marcar.isPending}>
            {marcar.isPending ? 'Marcando…' : 'Marcar como compartido'}
          </Boton>
        </>
      }
    >
      <form ref={formulario} id={idFormulario} noValidate onSubmit={enviar} className="space-y-4">
        {error && error.tipo !== 'nombre' ? <AvisoErrorDispositivos error={error} /> : null}
        <Campo
          etiqueta="Nombre"
          ayuda="Para reconocerlo en la lista. Por ejemplo: Recepción"
          autoComplete="off"
          maxLength={LARGO_NOMBRE}
          required
          value={nombre}
          error={error?.tipo === 'nombre' ? error.mensaje : undefined}
          onChange={(evento) => {
            setNombre(evento.target.value);
            marcar.reset();
          }}
        />
      </form>
    </Dialogo>
  );
}

/** Al abrir, el foco va al nombre; si se rechaza, vuelve a él. En un efecto, cuando el error ya está pintado. */
function useFoco(abierto: boolean, error: ErrorDispositivos | null) {
  const formulario = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (abierto) formulario.current?.querySelector('input')?.focus();
  }, [abierto]);
  useEffect(() => {
    if (error) enfocarPrimerError(formulario.current);
  }, [error]);
  return formulario;
}

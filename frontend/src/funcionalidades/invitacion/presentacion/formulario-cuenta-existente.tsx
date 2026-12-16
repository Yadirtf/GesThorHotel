import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type SyntheticEvent } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { useSesion } from '@/funcionalidades/sesion';
import { exito } from '@gesthor/dominio';

import { AvisoErrorInvitacion } from './aviso-error-invitacion';
import { enfocarPrimerError } from './enfocar-error';
import { useCasosInvitacion } from './contexto-invitacion';

export interface PropiedadesFormularioCuentaExistente {
  readonly token: string;
  readonly empresa: string;
  /** Se unió y ya entró. */
  readonly alEntrar: () => void;
  /** Se unió pero no pudo entrar sola (p. ej. su cuenta está en varios hoteles): que entre a mano. */
  readonly alIrAEntrar: (identificador: string) => void;
}

type Campos = { readonly identificador?: string; readonly contrasena?: string };

function camposQueFaltan(identificador: string, contrasena: string): Campos {
  return {
    ...(identificador.trim() === '' ? { identificador: 'Escribe tu correo o tu usuario' } : {}),
    ...(contrasena === '' ? { contrasena: 'Escribe tu contraseña' } : {}),
  };
}

/** Se une con la cuenta que ya tiene y entra de una vez, como quien crea una cuenta nueva. */
function useUnirse(
  token: string,
  alEntrar: () => void,
  alIrAEntrar: (id: string) => void,
  alNoCoincidir: () => void,
) {
  const casos = useCasosInvitacion();
  const { entrar } = useSesion();
  return useMutation({
    mutationFn: async (datos: { identificador: string; contrasena: string }) => {
      const unida = await casos.aceptar({ tipo: 'existente', token, ...datos });
      if (!unida.ok) return unida;
      return exito((await entrar(datos)).ok);
    },
    onSuccess: (r, datos) => {
      if (r.ok && r.valor) alEntrar();
      else if (r.ok) alIrAEntrar(datos.identificador);
      else if (r.error.tipo === 'credenciales') alNoCoincidir();
    },
  });
}

function CamposCuenta({
  identificador,
  contrasena,
  errores,
  alCambiar,
}: {
  readonly identificador: string;
  readonly contrasena: string;
  readonly errores: Campos;
  readonly alCambiar: (campo: keyof Campos, valor: string) => void;
}) {
  return (
    <>
      <Campo
        etiqueta="Correo o usuario"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={identificador}
        error={errores.identificador}
        aria-required
        onChange={(evento) => {
          alCambiar('identificador', evento.target.value);
        }}
      />
      <CampoContrasena
        etiqueta="Contraseña"
        autoComplete="current-password"
        value={contrasena}
        error={errores.contrasena}
        aria-required
        onChange={(evento) => {
          alCambiar('contrasena', evento.target.value);
        }}
      />
    </>
  );
}

/** Para quien ya trabaja en otro hotel con GesThorHotel: se une con la cuenta que ya tiene. */
export function FormularioCuentaExistente({
  token,
  empresa,
  alEntrar,
  alIrAEntrar,
}: PropiedadesFormularioCuentaExistente) {
  const [identificador, setIdentificador] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [errores, setErrores] = useState<Campos>({});
  const formulario = useRef<HTMLFormElement>(null);
  const unir = useUnirse(token, alEntrar, alIrAEntrar, () => {
    setContrasena('');
  });
  const error = unir.data?.ok === false ? unir.data.error : null;
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const faltan = camposQueFaltan(identificador, contrasena);
    setErrores(faltan);
    if (faltan.identificador || faltan.contrasena) {
      enfocarPrimerError(formulario.current);
    } else {
      unir.mutate({ identificador: identificador.trim(), contrasena });
    }
  };
  return (
    <form
      ref={formulario}
      noValidate
      onSubmit={enviar}
      className="space-y-5"
      aria-label={`Unirme a ${empresa}`}
    >
      <AvisoErrorInvitacion error={error} />
      <CamposCuenta
        identificador={identificador}
        contrasena={contrasena}
        errores={errores}
        alCambiar={(campo, valor) => {
          if (campo === 'identificador') setIdentificador(valor);
          else setContrasena(valor);
          setErrores({});
        }}
      />
      <Boton type="submit" variante="secundario" className="w-full" cargando={unir.isPending}>
        {unir.isPending ? 'Uniéndote…' : `Unirme a ${empresa}`}
      </Boton>
    </form>
  );
}

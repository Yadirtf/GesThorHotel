import { useRef, useState, type SyntheticEvent } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { RetoEntrada } from '@/funcionalidades/sesion';

import { AvisoErrorInvitacion } from './aviso-error-invitacion';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { useUnirse } from './use-unirse';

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

function textoBoton({ mutacion, reto }: ReturnType<typeof useUnirse>, empresa: string) {
  if (mutacion.isPending) return 'Uniéndote…';
  return reto.reto.esperando ? 'Verificando…' : `Unirme a ${empresa}`;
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
  const alNoCoincidir = () => {
    setContrasena('');
  };
  const union = useUnirse(
    token,
    { identificador, contrasena },
    { alEntrar, alIrAEntrar, alNoCoincidir },
  );
  const { mutacion: unir, reto, ocupado } = union;
  const error = unir.data?.ok === false ? unir.data.error : null;
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (ocupado) return;
    const faltan = camposQueFaltan(identificador, contrasena);
    setErrores(faltan);
    if (faltan.identificador || faltan.contrasena) enfocarPrimerError(formulario.current);
    // Si la API pidió el reto y aún se resuelve, el intento sale solo en cuanto llegue el token.
    else reto.pedirEnvio();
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
      <RetoEntrada reto={reto} />
      <Boton type="submit" variante="secundario" className="w-full" cargando={ocupado}>
        {textoBoton(union, empresa)}
      </Boton>
    </form>
  );
}

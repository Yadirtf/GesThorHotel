import { useEffect } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton, type VarianteBoton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { Dialogo } from '@/compartido/ui/dialogo';

import type { ErrorVerificacion, Identidad } from '../dominio/verificacion';
import { avisoVerificacion } from './textos-verificacion';
import { type ModoCodigo, useFormularioIdentidad } from './use-formulario-identidad';

export interface PropiedadesDialogoIdentidad {
  readonly abierto: boolean;
  /** Lo que se va a hacer, como pregunta: «¿Generar códigos nuevos?». */
  readonly titulo: string;
  readonly descripcion: string;
  /** El verbo de la acción, nunca «Aceptar». */
  readonly boton: string;
  readonly variante?: VarianteBoton;
  readonly cargando: boolean;
  /** El último rechazo; cada uno nuevo vacía el código para escribir el siguiente. */
  readonly error: ErrorVerificacion | null;
  readonly alConfirmar: (identidad: Identidad) => void;
  readonly alCancelar: () => void;
}

/**
 * «Confirma que eres tú» (#176): contraseña y código otra vez antes de cambiar la verificación. Una sesión
 * abierta en un equipo ajeno no basta. Un solo mensaje de error, sin decir cuál de los dos falló.
 */
export function DialogoIdentidad(p: PropiedadesDialogoIdentidad) {
  const { formulario, modo, cambiarModo, enviar, trasRechazo, contrasena, codigo } =
    useFormularioIdentidad(p.alConfirmar);
  // Solo un rechazo de la identidad invalida lo escrito; sin conexión o con espera, todo sigue aquí.
  useEffect(() => {
    if (p.error?.tipo === 'identidad') trasRechazo();
  }, [p.error, trasRechazo]);
  const aviso = p.error ? avisoVerificacion(p.error) : null;
  return (
    <Dialogo
      abierto={p.abierto}
      alCerrar={p.alCancelar}
      titulo={p.titulo}
      descripcion={p.descripcion}
    >
      <form ref={formulario} noValidate onSubmit={enviar} className="space-y-4">
        {aviso ? (
          <Aviso tono="peligro" titulo={aviso.titulo}>
            <p>{aviso.detalle}</p>
          </Aviso>
        ) : null}
        <CampoContrasena
          etiqueta="Tu contraseña"
          name="contrasena"
          autoComplete="current-password"
          // Su único propósito es escribir: el foco empieza aquí y no en «Cerrar».
          autoFocus
          value={contrasena.value}
          error={contrasena.error}
          onChange={(e) => {
            contrasena.onChange(e.target.value);
          }}
        />
        <CampoCodigo modo={modo} campo={codigo} alCambiarModo={cambiarModo} />
        <div className="flex flex-wrap justify-end gap-3">
          <Boton variante="secundario" onClick={p.alCancelar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante={p.variante ?? 'primario'} cargando={p.cargando}>
            {p.boton}
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}

interface PropiedadesCampoCodigo {
  readonly modo: ModoCodigo;
  readonly campo: ReturnType<typeof useFormularioIdentidad>['codigo'];
  readonly alCambiarModo: () => void;
}

function CampoCodigo({ modo, campo, alCambiarModo }: PropiedadesCampoCodigo) {
  const deApp = modo === 'app';
  return (
    <div className="space-y-2">
      <Campo
        etiqueta={deApp ? 'Código de tu app' : 'Código de recuperación'}
        ayuda={
          deApp
            ? '6 cifras; cambia cada 30 segundos'
            : '16 letras y números, como ABCD-EFGH-JKMN-PQRS. ¿Tampoco tienes códigos? Pídele a un dueño del hotel que restablezca tu verificación.'
        }
        name="codigo"
        type="text"
        inputMode={deApp ? 'numeric' : 'text'}
        autoComplete="one-time-code"
        autoCapitalize={deApp ? 'none' : 'characters'}
        autoCorrect="off"
        spellCheck={false}
        maxLength={deApp ? 9 : 24}
        className="[&_input]:font-mono [&_input]:tracking-widest"
        value={campo.value}
        error={campo.error}
        onChange={(e) => {
          campo.onChange(e.target.value);
        }}
      />
      {deApp ? <p className="text-texto-suave">¿No tienes tu celular?</p> : null}
      <Boton
        variante="fantasma"
        className="h-auto text-left whitespace-normal text-primario"
        onClick={alCambiarModo}
      >
        {deApp ? 'Usar un código de recuperación' : 'Usar el código de mi app'}
      </Boton>
    </div>
  );
}

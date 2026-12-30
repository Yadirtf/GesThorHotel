import { type ReactNode, useEffect } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton, type VarianteBoton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { Dialogo } from '@/compartido/ui/dialogo';

import type { ErrorVerificacion, Identidad } from '../dominio/verificacion';
import { avisoVerificacion, type TextoAviso } from './textos-verificacion';
import { type ModoCodigo, useFormularioIdentidad } from './use-formulario-identidad';

export interface PropiedadesMarcoIdentidad {
  readonly abierto: boolean;
  /** Lo que se va a hacer, como pregunta: «¿Generar códigos nuevos?». */
  readonly titulo: string;
  readonly descripcion: string;
  /** El verbo de la acción, nunca «Aceptar». */
  readonly boton: string;
  readonly variante?: VarianteBoton;
  readonly cargando: boolean;
  /** Por qué no se pudo. */
  readonly aviso: TextoAviso | null;
  /** Distinto de null: el código ya no sirve. Cada uno nuevo lo vacía para escribir el siguiente. */
  readonly rechazo: object | null;
  /** Otros campos, antes de la contraseña. El foco lo pone quien los da. */
  readonly antes?: ReactNode;
  /** false si a esos campos les falta algo, y ya quedó enfocado. */
  readonly validarAntes?: () => boolean;
  /** Qué hacer sin celular ni códigos. */
  readonly sinCodigos?: string;
  /** Mientras se confirma no se puede cerrar: parecería que se canceló. */
  readonly bloquear?: boolean;
  readonly alConfirmar: (identidad: Identidad) => void;
  readonly alCancelar: () => void;
}

const PIDELE_A_UN_DUENO = 'Pídele a un dueño del hotel que restablezca tu verificación.';

/**
 * «Confirma que eres tú» (#176): contraseña y código otra vez antes de algo delicado. Una sesión abierta en un equipo
 * ajeno no basta. Un solo mensaje de error, sin decir cuál de los dos falló.
 */
export function MarcoIdentidad({
  rechazo,
  cargando,
  bloquear = false,
  ...p
}: PropiedadesMarcoIdentidad) {
  const { formulario, modo, cambiarModo, enviar, trasRechazo, contrasena, codigo } =
    useFormularioIdentidad(p.alConfirmar, p.validarAntes);
  useEffect(() => {
    if (rechazo) trasRechazo();
  }, [rechazo, trasRechazo]);
  const ocupado = bloquear && cargando;
  return (
    <Dialogo
      abierto={p.abierto}
      alCerrar={p.alCancelar}
      bloqueado={ocupado}
      titulo={p.titulo}
      descripcion={p.descripcion}
    >
      <form
        ref={formulario}
        noValidate
        onSubmit={(evento) => {
          // Con Intro también se envía: una vez basta.
          if (cargando) evento.preventDefault();
          else enviar(evento);
        }}
        className="space-y-4"
      >
        {p.antes}
        {p.aviso ? (
          <Aviso tono="peligro" titulo={p.aviso.titulo}>
            <p>{p.aviso.detalle}</p>
          </Aviso>
        ) : null}
        <CampoContrasena
          etiqueta="Tu contraseña"
          name="contrasena"
          autoComplete="current-password"
          // Su único propósito es escribir: el foco empieza aquí y no en «Cerrar».
          data-foco-inicial={p.antes ? undefined : true}
          value={contrasena.value}
          error={contrasena.error}
          onChange={(e) => {
            contrasena.onChange(e.target.value);
          }}
        />
        <CampoCodigo
          modo={modo}
          campo={codigo}
          alCambiarModo={cambiarModo}
          sinCodigos={p.sinCodigos ?? PIDELE_A_UN_DUENO}
        />
        <Acciones {...p} ocupado={ocupado} cargando={cargando} />
      </form>
    </Dialogo>
  );
}

const Acciones = ({
  boton,
  variante = 'primario',
  cargando,
  ocupado,
  alCancelar,
}: Pick<PropiedadesMarcoIdentidad, 'boton' | 'variante' | 'cargando' | 'alCancelar'> & {
  readonly ocupado: boolean;
}) => (
  // Al pie y siempre a la vista, como en Dialogo.
  <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-wrap justify-end gap-3 bg-superficie px-6 pt-3 pb-6 *:max-w-full *:whitespace-normal">
    <Boton variante="secundario" disabled={ocupado} onClick={alCancelar}>
      Cancelar
    </Boton>
    <Boton type="submit" variante={variante} cargando={cargando}>
      {boton}
    </Boton>
  </div>
);

export interface PropiedadesDialogoIdentidad extends Pick<
  PropiedadesMarcoIdentidad,
  | 'abierto'
  | 'titulo'
  | 'descripcion'
  | 'boton'
  | 'variante'
  | 'cargando'
  | 'alConfirmar'
  | 'alCancelar'
> {
  /** El último rechazo. */
  readonly error: ErrorVerificacion | null;
}

/** El de la verificación. Solo un rechazo de la identidad invalida lo escrito; sin conexión o con espera, todo sigue aquí. */
export const DialogoIdentidad = ({ error, ...resto }: PropiedadesDialogoIdentidad) => (
  <MarcoIdentidad
    {...resto}
    aviso={error && avisoVerificacion(error)}
    rechazo={error?.tipo === 'identidad' ? error : null}
  />
);

interface PropiedadesCampoCodigo {
  readonly modo: ModoCodigo;
  readonly campo: ReturnType<typeof useFormularioIdentidad>['codigo'];
  readonly alCambiarModo: () => void;
  readonly sinCodigos: string;
}

function CampoCodigo({ modo, campo, alCambiarModo, sinCodigos }: PropiedadesCampoCodigo) {
  const deApp = modo === 'app';
  return (
    <div className="space-y-2">
      <Campo
        etiqueta={deApp ? 'Código de tu app' : 'Código de recuperación'}
        ayuda={
          deApp
            ? '6 cifras; cambia cada 30 segundos'
            : `16 letras y números, como ABCD-EFGH-JKMN-PQRS. ¿Tampoco tienes códigos? ${sinCodigos}`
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

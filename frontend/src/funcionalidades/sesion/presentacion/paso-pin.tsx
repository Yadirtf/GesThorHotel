import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Perfil, PersonaConPin } from '../dominio/sesion';
import { AvisoEntrada } from './aviso-entrada';
import { usePasoPin } from './use-paso-pin';

export interface PropiedadesPasoPin {
  readonly persona: PersonaConPin;
  readonly alEntrar: (perfil: Perfil) => void;
  readonly alCambiarPersona: () => void;
  readonly alUsarContrasena: () => void;
}

/** El PIN de quien se tocó en la lista (#66). Si ya no sirve aquí, lo único que queda es la contraseña. */
export function PasoPin({
  persona,
  alEntrar,
  alCambiarPersona,
  alUsarContrasena,
}: PropiedadesPasoPin) {
  const { formulario, enlazar, enviar, enfocarCampo, mutacion, error } = usePasoPin(
    persona.miembroId,
    alEntrar,
  );
  const pideContrasena = error?.tipo === 'pide-contrasena';
  return (
    <>
      <EncabezadoPagina
        antetitulo="Entrar con PIN"
        titulo={persona.nombre}
        descripcion={pideContrasena ? undefined : 'Escribe tu PIN de 6 números.'}
      />
      {error ? (
        <AvisoEntrada key={mutacion.submittedAt} error={error} enfocarCampo={enfocarCampo} />
      ) : null}
      {pideContrasena ? (
        <Boton className="w-full" onClick={alUsarContrasena}>
          Entrar con contraseña
        </Boton>
      ) : (
        <Tarjeta aria-label="Tu PIN">
          <form ref={formulario} noValidate onSubmit={enviar} className="space-y-5">
            <Campo
              etiqueta="PIN"
              type="password"
              inputMode="numeric"
              // Así el navegador no ofrece guardarlo: aquí entra todo el turno.
              autoComplete="one-time-code"
              maxLength={6}
              className="[&_input]:font-mono [&_input]:tracking-[0.5em]"
              autoFocus
              aria-required
              {...enlazar}
            />
            <Boton type="submit" className="w-full" cargando={mutacion.isPending}>
              {mutacion.isPending ? 'Entrando…' : 'Entrar'}
            </Boton>
          </form>
        </Tarjeta>
      )}
      <div className="flex flex-col items-center gap-1">
        <Boton variante="fantasma" onClick={alCambiarPersona}>
          Soy otra persona
        </Boton>
        {pideContrasena ? null : (
          <Boton variante="fantasma" onClick={alUsarContrasena}>
            Entrar con contraseña
          </Boton>
        )}
      </div>
    </>
  );
}

import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { Icono } from '@/compartido/ui/iconos';

import type { DispositivoCompartido, PersonaConPin } from '../dominio/sesion';
import { AvisoSesionTerminada } from './aviso-sesion-terminada';
import { useSesion } from './contexto-sesion';

export interface PropiedadesPasoPersonas {
  /** null mientras se pregunta a la API. */
  readonly compartido: DispositivoCompartido | null;
  readonly alElegir: (persona: PersonaConPin) => void;
  readonly alUsarContrasena: () => void;
}

/** «¿Quién eres?» en un dispositivo compartido (#66): un toque en el nombre y sigue el PIN. */
export function PasoPersonas({ compartido, alElegir, alUsarContrasena }: PropiedadesPasoPersonas) {
  const { sesion } = useSesion();
  return (
    <>
      <EncabezadoPagina
        antetitulo={compartido ? `${compartido.dispositivo} · ${compartido.sede}` : 'Bienvenido'}
        titulo="¿Quién eres?"
        descripcion="Toca tu nombre para entrar con tu PIN."
      />
      <AvisoSesionTerminada sesion={sesion} />
      {compartido ? (
        <ul aria-label="Personas del turno" className="grid gap-3">
          {compartido.personas.map((persona) => (
            <li key={persona.miembroId}>
              <Boton
                variante="secundario"
                className="min-h-14 w-full justify-start gap-3 text-left whitespace-normal"
                onClick={() => {
                  alElegir(persona);
                }}
              >
                <Icono nombre="usuario" className="size-5 shrink-0 text-primario" />
                <span className="min-w-0 flex-1 break-words">{persona.nombre}</span>
                <Icono nombre="flecha" className="shrink-0 text-texto-suave" />
              </Boton>
            </li>
          ))}
        </ul>
      ) : (
        <EsqueletoTexto lineas={3} />
      )}
      <div className="space-y-1 text-center">
        <p className="text-texto-suave">¿No estás en la lista?</p>
        <Boton variante="fantasma" onClick={alUsarContrasena}>
          Entrar con contraseña
        </Boton>
      </div>
    </>
  );
}

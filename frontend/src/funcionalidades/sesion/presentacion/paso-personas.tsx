import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { Icono } from '@/compartido/ui/iconos';

import type { DispositivoCompartido, PersonaConPin } from '../dominio/sesion';
import { AvisoSesionTerminada } from './aviso-sesion-terminada';
import { useSesion } from './contexto-sesion';

/** Quien aún no tiene PIN no sabría que existe. */
export const CREAR_PIN = 'Entra con tu contraseña y crea tu PIN en Tu cuenta.';

export interface PropiedadesPasoPersonas {
  /** null mientras se pregunta a la API, o si no se pudo. */
  readonly compartido: DispositivoCompartido | null;
  readonly fallo: boolean;
  readonly alReintentar: () => void;
  readonly alElegir: (persona: PersonaConPin) => void;
  readonly alUsarContrasena: () => void;
}

/** «¿Quién eres?» en un dispositivo compartido (#66): un toque en el nombre y sigue el PIN. */
export function PasoPersonas({
  compartido,
  fallo,
  alReintentar,
  alElegir,
  alUsarContrasena,
}: PropiedadesPasoPersonas) {
  const { sesion } = useSesion();
  return (
    <>
      {compartido || fallo ? (
        <EncabezadoPagina
          antetitulo={compartido ? `${compartido.dispositivo} · ${compartido.sede}` : 'Bienvenido'}
          titulo="¿Quién eres?"
          descripcion={compartido ? 'Toca tu nombre para entrar con tu PIN.' : undefined}
        />
      ) : null}
      <AvisoSesionTerminada sesion={sesion} />
      {fallo ? (
        <Aviso tono="peligro" titulo="No pudimos cargar la lista del turno">
          <p>Revisa tu internet y vuelve a intentarlo.</p>
          <Boton variante="secundario" className="mt-3" onClick={alReintentar}>
            Reintentar
          </Boton>
        </Aviso>
      ) : null}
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
      ) : fallo ? null : (
        <EsqueletoTexto lineas={3} />
      )}
      <div className="space-y-1 text-center">
        {compartido ? <p className="text-texto-suave">¿No estás en la lista? {CREAR_PIN}</p> : null}
        <Boton variante="fantasma" onClick={alUsarContrasena}>
          Entrar con contraseña
        </Boton>
      </div>
    </>
  );
}

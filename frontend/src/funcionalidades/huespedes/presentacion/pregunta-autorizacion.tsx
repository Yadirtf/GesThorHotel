import { leerTelefono } from '@gesthor/dominio';

import { Casilla } from '@/compartido/ui/casilla';
import { cn } from '@/compartido/ui/cn';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { CANALES, type Campos, type Canal } from '../dominio/huespedes';
import type { PermisoEscrito } from '../dominio/validar-huesped';
import { ETIQUETA_CANAL } from './textos-huespedes';

export const OPCIONES_CANAL = CANALES.map((valor) => ({ valor, texto: ETIQUETA_CANAL[valor] }));

const INSTRUCCION: Readonly<Record<Canal, string>> = {
  presencial: 'Léele este texto o muéstrale la pantalla.',
  telefono: 'Léele este texto completo.',
  whatsapp: 'Envíale el texto y espera su respuesta. Lo que escribiste sigue aquí al volver.',
};
const DIJO_QUE_SI: Readonly<Record<Canal, string>> = {
  presencial: 'Leyó o escuchó el texto y dijo que sí',
  telefono: 'Escuchó el texto y dijo que sí',
  whatsapp: 'Respondió que sí autoriza',
};

/** El mensaje lleva solo el texto: ni el nombre ni el documento. */
function EnviarPorWhatsapp({
  texto,
  telefono,
  claseEnlace,
}: {
  readonly texto: string;
  readonly telefono: string | null;
  readonly claseEnlace: string;
}) {
  const celular = telefono === null ? '' : leerTelefono(telefono);
  if (celular === null) return <p className="text-texto-suave">Escribe primero su celular.</p>;
  return (
    <a
      href={`https://wa.me/${celular.replace('+', '')}?text=${encodeURIComponent(texto)}`}
      target="_blank"
      rel="noreferrer"
      className={cn(claseEnlace, 'w-full sm:w-auto')}
    >
      Enviar por WhatsApp
    </a>
  );
}

/** Cómo autoriza, qué se le lee y qué respondió. La casilla nunca viene marcada, y cambiar de canal la desmarca. */
export function PreguntaAutorizacion({
  texto,
  telefono,
  escrito: { canal, acepta },
  errores,
  claseEnlace,
  enfocar = false,
  sinPreguntarCanal = false,
  alCambiar,
}: {
  readonly texto: string;
  /** Lo escrito. null: la ficha lo tiene pero no lo muestra, y en WhatsApp hay que elegir su chat. */
  readonly telefono: string | null;
  readonly escrito: PermisoEscrito;
  readonly errores: Campos;
  readonly claseEnlace: string;
  /** Si aparece como respuesta a un botón, toma el foco. */
  readonly enfocar?: boolean;
  /** Ya se sabe cómo: está al frente. */
  readonly sinPreguntarCanal?: boolean;
  readonly alCambiar: (cambio: Partial<PermisoEscrito>, campos: readonly string[]) => void;
}) {
  const pregunta = sinPreguntarCanal ? null : (
    <GrupoOpciones
      titulo="¿Cómo te está autorizando?"
      opciones={OPCIONES_CANAL}
      elegida={canal}
      error={errores.canal}
      alElegir={(elegido) => {
        alCambiar({ canal: elegido, acepta: false }, ['canal', 'acepta', 'telefono']);
      }}
    />
  );
  return (
    <>
      {enfocar ? <ZonaEnfocada>{pregunta}</ZonaEnfocada> : pregunta}
      {canal ? (
        <>
          <p className="font-medium" aria-live="polite">
            {canal === 'whatsapp' && telefono === null
              ? 'Elige su chat en WhatsApp, envíale el texto y espera su respuesta.'
              : INSTRUCCION[canal]}
          </p>
          {canal === 'whatsapp' ? (
            <EnviarPorWhatsapp {...{ texto, telefono, claseEnlace }} />
          ) : null}
          <TextoAutorizacion texto={texto} />
          <GrupoCampos titulo="Su respuesta" tituloOculto error={errores.acepta}>
            <Casilla
              etiqueta={DIJO_QUE_SI[canal]}
              checked={acepta}
              onChange={(e) => {
                alCambiar({ acepta: e.target.checked }, ['acepta']);
              }}
            />
          </GrupoCampos>
        </>
      ) : null}
    </>
  );
}

export function TextoAutorizacion({ texto }: { readonly texto: string }) {
  return (
    <blockquote className="rounded-control border-l-4 border-primario bg-superficie-alterna px-4 py-3 break-words whitespace-pre-line">
      {texto}
    </blockquote>
  );
}

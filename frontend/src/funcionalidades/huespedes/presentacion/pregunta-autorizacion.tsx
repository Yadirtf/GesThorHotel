import { leerTelefono } from '@gesthor/dominio';

import { Casilla } from '@/compartido/ui/casilla';
import { cn } from '@/compartido/ui/cn';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import { CANALES, type Campos, type Canal } from '../dominio/huespedes';
import type { PermisoEscrito } from '../dominio/validar-huesped';
import { ETIQUETA_CANAL } from './textos-huespedes';

export const OPCIONES_CANAL = CANALES.map((valor) => ({ valor, texto: ETIQUETA_CANAL[valor] }));

const INSTRUCCION: Readonly<Record<Canal, string>> = {
  presencial: 'Léele este texto o muéstrale la pantalla.',
  telefono: 'Léele este texto completo.',
  whatsapp: 'Envíale el texto y espera su respuesta. No cierres esta pantalla.',
};
const DIJO_QUE_SI: Readonly<Record<Canal, string>> = {
  presencial: 'Leyó o escuchó el texto y dijo que sí',
  telefono: 'Escuchó el texto y dijo que sí',
  whatsapp: 'Respondió que sí autoriza',
};

/** El mensaje lleva solo el texto: ni el nombre ni el documento. Sin un celular escrito, WhatsApp pregunta a quién. */
const enlaceWhatsapp = (texto: string, telefono: string): string =>
  `https://wa.me/${(leerTelefono(telefono) ?? '').replace('+', '')}?text=${encodeURIComponent(texto)}`;

/** Cómo autoriza, qué se le lee y qué respondió. La casilla nunca viene marcada, y cambiar de canal la desmarca. */
export function PreguntaAutorizacion({
  texto,
  telefono,
  escrito: { canal, acepta },
  errores,
  claseEnlace,
  alCambiar,
}: {
  readonly texto: string;
  readonly telefono: string;
  readonly escrito: PermisoEscrito;
  readonly errores: Campos;
  readonly claseEnlace: string;
  readonly alCambiar: (cambio: Partial<PermisoEscrito>, campos: readonly string[]) => void;
}) {
  return (
    <>
      <GrupoOpciones
        titulo="¿Cómo te está autorizando?"
        opciones={OPCIONES_CANAL}
        elegida={canal}
        error={errores.canal}
        alElegir={(elegido) => {
          alCambiar({ canal: elegido, acepta: false }, ['canal', 'acepta', 'telefono']);
        }}
      />
      {canal ? (
        <>
          <p className="font-medium" aria-live="polite">
            {INSTRUCCION[canal]}
          </p>
          <TextoAutorizacion texto={texto} />
          {canal === 'whatsapp' ? (
            <a
              href={enlaceWhatsapp(texto, telefono)}
              target="_blank"
              rel="noreferrer"
              className={cn(claseEnlace, 'w-full sm:w-auto')}
            >
              Enviar por WhatsApp
            </a>
          ) : null}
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

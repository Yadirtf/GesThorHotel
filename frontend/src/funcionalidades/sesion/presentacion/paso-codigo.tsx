import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { AvisoEntrada } from './aviso-entrada';
import { BotonVolver } from './boton-volver';
import type { SesionPorAbrir } from './contexto-sesion';
import { type ModoCodigo, usePasoCodigo } from './use-paso-codigo';

export interface PropiedadesPasoCodigo {
  readonly desafio: string;
  /** Entró: con un código de recuperación trae cuántos le quedan, para avisarle antes de seguir. */
  readonly alVerificar: (sesion: SesionPorAbrir, codigosRestantes: number | null) => void;
  readonly alVolver: () => void;
}

const TEXTOS: Record<ModoCodigo, { titulo: string; descripcion: string; etiqueta: string }> = {
  app: {
    titulo: 'Escribe el código de tu app',
    descripcion:
      'Abre tu app de autenticación y escribe el código de 6 cifras de GesThor. Cambia cada 30 segundos.',
    etiqueta: 'Código de 6 cifras',
  },
  recuperacion: {
    titulo: 'Usa un código de recuperación',
    descripcion:
      'Escribe uno de los códigos que guardaste al activar la verificación. Cada uno sirve una sola vez.',
    etiqueta: 'Código de recuperación',
  },
};

/**
 * Segundo paso de entrar (#62): el código de 6 cifras de la app. Si no tiene el teléfono, uno de sus códigos
 * de recuperación. Tras un código equivocado el campo se vacía y vuelve el foco.
 */
export function PasoCodigo({ desafio, alVerificar, alVolver }: PropiedadesPasoCodigo) {
  const { modo, cambiarModo, formulario, enlazar, mutacion, error, enfocarCampo, enviar } =
    usePasoCodigo(desafio, alVerificar);
  const textos = TEXTOS[modo];
  const app = modo === 'app';
  return (
    <>
      <EncabezadoPagina
        antetitulo="Verificación en dos pasos"
        titulo={textos.titulo}
        descripcion={textos.descripcion}
      />
      {error ? (
        <AvisoEntrada key={mutacion.submittedAt} error={error} enfocarCampo={enfocarCampo} />
      ) : null}
      {error?.tipo === 'desafio-vencido' ? (
        <Boton className="w-full" onClick={alVolver}>
          Volver a escribir mi contraseña
        </Boton>
      ) : (
        <Tarjeta aria-label="Código de verificación">
          <form ref={formulario} noValidate onSubmit={enviar} className="space-y-5">
            <Campo
              key={modo}
              etiqueta={textos.etiqueta}
              type="text"
              inputMode={app ? 'numeric' : 'text'}
              autoComplete={app ? 'one-time-code' : 'off'}
              autoCapitalize={app ? 'none' : 'characters'}
              autoCorrect="off"
              spellCheck={false}
              maxLength={app ? 9 : 24}
              className="[&_input]:font-mono [&_input]:tracking-widest"
              autoFocus
              aria-required
              {...enlazar}
            />
            <Boton type="submit" className="w-full" cargando={mutacion.isPending}>
              {mutacion.isPending ? 'Comprobando…' : 'Entrar'}
            </Boton>
          </form>
        </Tarjeta>
      )}
      <div className="flex flex-col items-center gap-1">
        <Boton variante="fantasma" onClick={cambiarModo}>
          {app
            ? 'No tengo mi teléfono: usar un código de recuperación'
            : 'Usar el código de mi app'}
        </Boton>
        <BotonVolver alVolver={alVolver} />
      </div>
    </>
  );
}

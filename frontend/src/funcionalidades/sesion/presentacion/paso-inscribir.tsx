import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { AvisoEntrada } from './aviso-entrada';
import { BotonVolver } from './boton-volver';
import { ConectarApp, InstalarApp } from './conectar-app';
import type { SesionPorAbrir } from './contexto-sesion';
import { usePasoInscribir } from './use-paso-inscribir';

export interface PropiedadesPasoInscribir {
  readonly desafio: string;
  readonly secreto: string;
  readonly uri: string;
  readonly alActivar: (sesion: SesionPorAbrir, codigos: readonly string[]) => void;
  /** Entrar con otra cuenta. */
  readonly alVolver: () => void;
  /** Volver a la contraseña de la misma cuenta, cuando el desafío venció. */
  readonly alReintentar: () => void;
}

function Paso({ numero, children }: { readonly numero: number; readonly children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="font-semibold text-primario">
        {numero}.
      </span>
      <div className="flex-1 space-y-4">{children}</div>
    </li>
  );
}

const ENCABEZADO = (
  <EncabezadoPagina
    antetitulo="Paso obligatorio, solo esta vez"
    titulo="Protege tu cuenta con tu celular"
    descripcion="Como dueño o administrador, además de tu contraseña darás un código que cambia cada 30 segundos en tu celular. Así nadie entra aunque conozca tu contraseña."
  />
);

/**
 * Conectar la app del celular (#62), obligatorio para dueños y administradores. Tres pasos numerados en una
 * sola pantalla: instalar la app, escanear (o copiar la clave) y confirmar con el primer código.
 */
export function PasoInscribir({
  desafio,
  secreto,
  uri,
  alActivar,
  alVolver,
  alReintentar,
}: PropiedadesPasoInscribir) {
  const { formulario, enlazar, mutacion, error, enfocarCampo, enviar } = usePasoInscribir(
    desafio,
    alActivar,
  );
  const vencido = error?.tipo === 'desafio-vencido';
  return (
    <>
      {ENCABEZADO}
      {error ? (
        <AvisoEntrada
          key={mutacion.submittedAt}
          error={error}
          enfocarCampo={enfocarCampo}
          contexto="inscribir"
        />
      ) : null}
      {vencido ? (
        <Boton className="w-full" onClick={alReintentar}>
          Volver a escribir mi contraseña
        </Boton>
      ) : (
        <Tarjeta aria-label="Conectar la app de autenticación">
          <ol className="space-y-6">
            <Paso numero={1}>
              <InstalarApp />
            </Paso>
            <Paso numero={2}>
              <ConectarApp secreto={secreto} uri={uri} />
            </Paso>
            <Paso numero={3}>
              <FormularioPrimerCodigo
                formulario={formulario}
                enlazar={enlazar}
                enviar={enviar}
                ocupado={mutacion.isPending}
              />
            </Paso>
          </ol>
        </Tarjeta>
      )}
      {vencido ? null : <BotonVolver alVolver={alVolver} className="mx-auto flex" />}
    </>
  );
}

/** Paso 3: el primer código prueba que la app quedó conectada. */
function FormularioPrimerCodigo({
  formulario,
  enlazar,
  enviar,
  ocupado,
}: Pick<ReturnType<typeof usePasoInscribir>, 'formulario' | 'enlazar' | 'enviar'> & {
  readonly ocupado: boolean;
}) {
  return (
    <form ref={formulario} noValidate onSubmit={enviar} className="space-y-4">
      <p>Escribe el código que muestra la app para GesThor.</p>
      <Campo
        etiqueta="Código de 6 cifras"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCorrect="off"
        spellCheck={false}
        maxLength={9}
        className="[&_input]:font-mono [&_input]:tracking-widest"
        aria-required
        {...enlazar}
      />
      <Boton type="submit" className="w-full" cargando={ocupado}>
        {ocupado ? 'Activando…' : 'Activar y entrar'}
      </Boton>
    </form>
  );
}

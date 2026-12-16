import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CodigoQr } from '@/compartido/ui/codigo-qr';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { AvisoEntrada } from './aviso-entrada';
import { BotonVolver } from './boton-volver';
import { ClaveManual } from './clave-manual';
import type { SesionPorAbrir } from './contexto-sesion';
import { usePasoInscribir } from './use-paso-inscribir';

export interface PropiedadesPasoInscribir {
  readonly desafio: string;
  readonly secreto: string;
  readonly uri: string;
  readonly alActivar: (sesion: SesionPorAbrir, codigos: readonly string[]) => void;
  readonly alVolver: () => void;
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
        <AvisoEntrada key={mutacion.submittedAt} error={error} enfocarCampo={enfocarCampo} />
      ) : null}
      {vencido ? (
        <Boton className="w-full" onClick={alVolver}>
          Volver a escribir mi contraseña
        </Boton>
      ) : (
        <Tarjeta aria-label="Conectar la app de autenticación">
          <ol className="space-y-6">
            <Paso numero={1}>
              <p>
                Instala una app de autenticación si aún no tienes una:{' '}
                <strong>Google Authenticator</strong> o <strong>Microsoft Authenticator</strong>,
                gratis en tu tienda de apps.
              </p>
            </Paso>
            <Paso numero={2}>
              <p>En la app toca «+» y escanea este código.</p>
              <CodigoQr texto={uri} etiqueta="Código QR para conectar la app de autenticación" />
              <ClaveManual secreto={secreto} uri={uri} />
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
      <BotonVolver alVolver={alVolver} className="mx-auto flex" />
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
      <Campo
        etiqueta="Escribe el código de 6 cifras que muestra la app"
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

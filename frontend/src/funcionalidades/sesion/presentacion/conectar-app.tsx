import { clasesBaseBoton, estilosVarianteBoton } from '@/compartido/ui/boton';
import { CodigoQr } from '@/compartido/ui/codigo-qr';
import { cn } from '@/compartido/ui/cn';

import { ClaveManual } from './clave-manual';

const TIENDAS = {
  android: 'https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2',
  iphone: 'https://apps.apple.com/app/google-authenticator/id388497605',
};

/** Paso 1: la app, con enlace directo a la tienda (para quien nunca instaló una). */
export function InstalarApp() {
  const enlace = 'font-semibold text-primario underline underline-offset-4';
  return (
    <p>
      Instala <strong>Google Authenticator</strong> (gratis) si aún no tienes una app de
      autenticación:{' '}
      <a href={TIENDAS.android} target="_blank" rel="noreferrer" className={enlace}>
        Android
      </a>{' '}
      o{' '}
      <a href={TIENDAS.iphone} target="_blank" rel="noreferrer" className={enlace}>
        iPhone
      </a>
      . También sirve Microsoft Authenticator.
    </p>
  );
}

/**
 * Paso 2: conectar la app. En el celular no se puede escanear la propia pantalla, así que ahí lo primero es
 * el botón que abre la app; en el computador, el QR. La clave queda para cuando nada de eso funciona.
 */
export function ConectarApp({ secreto, uri }: { readonly secreto: string; readonly uri: string }) {
  return (
    <>
      <a
        href={uri}
        className={cn(clasesBaseBoton, estilosVarianteBoton.secundario, 'w-full sm:hidden')}
      >
        Conectar con la app de este celular
      </a>
      <p>
        <span className="sm:hidden">¿Estás en un computador? </span>En la app toca «+» y escanea
        este código.
      </p>
      <CodigoQr texto={uri} etiqueta="Código QR para conectar la app de autenticación" />
      <ClaveManual secreto={secreto} />
      <p className="text-detalle text-texto-suave">
        Si ya habías agregado GesThor a tu app, bórralo y usa este código nuevo.
      </p>
    </>
  );
}

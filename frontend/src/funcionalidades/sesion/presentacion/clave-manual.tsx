import { Boton } from '@/compartido/ui/boton';
import { Icono } from '@/compartido/ui/iconos';
import { useCopiar } from '@/compartido/ui/use-copiar';

import { secretoEnGrupos } from '../dominio/codigo-verificacion';

/**
 * La clave para escribirla o pegarla en la app cuando no se puede escanear (por ejemplo, desde el mismo
 * celular). En el celular, el enlace abre la app de autenticación directamente.
 */
export function ClaveManual({ secreto, uri }: { readonly secreto: string; readonly uri: string }) {
  const [copiado, copiar] = useCopiar(secreto);
  return (
    <div className="space-y-3">
      <p className="text-texto-suave">
        ¿Estás en este mismo celular?{' '}
        <a href={uri} className="font-semibold text-primario underline underline-offset-4">
          Abrir en la app de autenticación
        </a>{' '}
        o copia la clave y pégala en la app («Ingresar clave de configuración»).
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code
          aria-label="Clave de configuración"
          className="flex-1 basis-56 rounded-control bg-superficie-alterna px-3 py-2 font-mono tracking-wider break-all select-all"
        >
          {secretoEnGrupos(secreto)}
        </code>
        <Boton variante="secundario" onClick={copiar}>
          <Icono nombre={copiado === 'si' ? 'check' : 'copiar'} />
          {copiado === 'si' ? 'Copiada' : 'Copiar clave'}
        </Boton>
      </div>
      {copiado === 'no' ? (
        <p role="status" className="text-texto-suave">
          No se pudo copiar: selecciona la clave y cópiala a mano.
        </p>
      ) : null}
    </div>
  );
}

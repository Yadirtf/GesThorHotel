import { Boton } from '@/compartido/ui/boton';
import { Icono } from '@/compartido/ui/iconos';
import { useCopiar } from '@/compartido/ui/use-copiar';

import { secretoEnGrupos } from '../dominio/codigo-verificacion';

/** La clave para escribirla o pegarla en la app cuando no se puede escanear ni abrir el enlace. */
export function ClaveManual({ secreto }: { readonly secreto: string }) {
  const [copiado, copiar] = useCopiar(secreto);
  return (
    <div className="space-y-2">
      <p className="text-detalle text-texto-suave">
        ¿No puedes escanear? En la app elige «Ingresar clave de configuración» y pega esta clave:
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="flex-1 basis-56 rounded-control bg-superficie-alterna px-3 py-2 font-mono tracking-wider break-normal whitespace-normal select-all">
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

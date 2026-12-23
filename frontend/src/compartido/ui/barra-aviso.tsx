import { Boton } from './boton';
import { cn } from './cn';
import { Icono } from './iconos';
import { estilosTono, type Tono } from './tonos';
import { useToqueDeliberado } from './use-toque-deliberado';

/** Sale donde estaba el botón que se acaba de tocar: un doble toque no debe deshacer lo hecho. */
const ESPERA_MS = 400;

/**
 * Lo que acaba de pasar, pegado abajo mientras se sigue trabajando, con su acción («Deshacer»). La zona que se anuncia
 * está siempre montada: si apareciera junto con el texto, el lector de pantalla no lo diría. No se cierra sola.
 */
export function BarraAviso({
  texto,
  tono = 'neutro',
  accion,
  alCerrar,
}: {
  /** null: no hay nada que contar. */
  readonly texto: string | null;
  readonly tono?: Tono;
  readonly accion?: { readonly texto: string; readonly alTocar: () => void };
  readonly alCerrar?: () => void;
}) {
  const { clases, icono } = estilosTono[tono];
  const siEsDeliberado = useToqueDeliberado(`${texto ?? ''} ${accion?.texto ?? ''}`, ESPERA_MS);
  return (
    <div
      className={cn(
        texto &&
          'sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 mx-auto flex max-w-xl flex-wrap items-center gap-x-3 rounded-tarjeta py-2 pr-2 pl-4 shadow-flotante ring-1 ring-current/20 ring-inset',
        texto && clases,
      )}
    >
      <p
        role="status"
        className={cn(texto && 'flex min-h-11 min-w-0 flex-1 basis-36 items-center gap-2')}
      >
        {texto ? (
          <>
            <Icono nombre={icono} />
            <span className="font-medium">{texto}</span>
          </>
        ) : null}
      </p>
      {texto && (accion || alCerrar) ? (
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
          {accion ? (
            <Boton
              variante="secundario"
              onClick={() => {
                siEsDeliberado(accion.alTocar);
              }}
            >
              {accion.texto}
            </Boton>
          ) : null}
          {alCerrar ? (
            <Boton
              variante="fantasma"
              aria-label="Cerrar el aviso"
              onClick={() => {
                siEsDeliberado(alCerrar);
              }}
            >
              <span aria-hidden="true">✕</span>
            </Boton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

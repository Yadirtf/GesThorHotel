import { Boton } from '@/compartido/ui/boton';
import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';
import { useToqueDeliberado } from '@/compartido/ui/use-toque-deliberado';

import type { Tarea } from '../dominio/reparto';
import { idFicha, MarcaEstado } from './ficha-limpieza';
import { iconoSituacion, textoSituacion } from './textos-reparto';
import { useTardaEnEnviar } from './use-tarda-en-enviar';
import type { Marcas } from './use-trabajo-limpieza';

const ESPERA_MS = 300;

export interface MarcasDeFila extends Marcas {
  readonly porEnviar: ReadonlySet<string>;
  /** Ya se sabe que no hay cómo enviar: se dice de una vez. */
  readonly hayCorte: boolean;
}

/** Una habitación de quien limpia: el botón es grande porque se toca con guantes. */
export function FilaTarea({
  tarea,
  marcas,
  alTerminar,
}: {
  readonly tarea: Tarea;
  readonly marcas: MarcasDeFila;
  readonly alTerminar: (tarea: Tarea) => void;
}) {
  const { habitacionId, numero, estado } = tarea;
  const siEsDeliberado = useToqueDeliberado(estado, ESPERA_MS);
  const falta = estado === 'sucia';
  const guardando = marcas.guardando.has(habitacionId);
  const porEnviar = marcas.porEnviar.has(habitacionId);
  const tarda = useTardaEnEnviar(porEnviar) || (porEnviar && marcas.hayCorte);
  return (
    <li
      id={idFicha(habitacionId)}
      tabIndex={-1}
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-tarjeta border border-borde p-4',
        falta ? 'bg-superficie shadow-reposo' : 'bg-superficie-alterna',
      )}
    >
      <div className="min-w-0 flex-1 basis-32">
        <p className="text-subtitulo font-semibold break-words tabular-nums">{numero}</p>
        {falta ? <Situacion tarea={tarea} /> : null}
        {marcas.sinGuardar.has(habitacionId) ? (
          <p className="flex items-center gap-1.5 text-detalle font-semibold text-peligro-texto">
            <Icono nombre="alerta" />
            Sin guardar
          </p>
        ) : null}
        {tarda ? (
          <p className="flex items-center gap-1.5 text-detalle font-semibold">
            <Icono nombre="reloj" />
            Por enviar
          </p>
        ) : null}
      </div>
      {falta ? (
        <BotonLimpia
          numero={numero}
          guardando={guardando}
          alTocar={() => {
            siEsDeliberado(() => {
              alTerminar(tarea);
            });
          }}
        />
      ) : (
        <MarcaEstado estado={estado} />
      )}
    </li>
  );
}

/** Si quien durmió ahí se queda, sale hoy o ya se fue: dice si se puede entrar. */
function Situacion({ tarea }: { readonly tarea: Tarea }) {
  const texto = textoSituacion(tarea);
  if (!texto) return null;
  return (
    <p className="flex items-center gap-1.5 text-detalle text-texto-suave">
      <Icono nombre={iconoSituacion(tarea)} className="shrink-0" />
      {texto}
    </p>
  );
}

function BotonLimpia({
  numero,
  guardando,
  alTocar,
}: {
  readonly numero: string;
  readonly guardando: boolean;
  readonly alTocar: () => void;
}) {
  return (
    <Boton
      className="min-h-14 flex-1 basis-40 max-sm:px-3 sm:flex-none"
      cargando={guardando}
      aria-label={guardando ? `Guardando la ${numero}` : `La ${numero} ya está limpia`}
      onClick={alTocar}
    >
      {guardando ? null : <Icono nombre="check" />}
      {guardando ? 'Guardando…' : 'Ya está limpia'}
    </Boton>
  );
}

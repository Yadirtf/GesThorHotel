import { cn } from './cn';
import { Icono, type NombreIcono } from './iconos';

const ICONO = {
  'al-dia': 'check',
  cargando: 'cargando',
  atrasado: 'alerta',
  pausa: 'reloj',
} as const satisfies Record<string, NombreIcono>;

/** Una línea que dice si lo que se ve es de ahora. No se anuncia: cambiaría cada pocos segundos. */
export function EstadoEnVivo({
  situacion,
  texto,
  accion,
}: {
  readonly situacion: keyof typeof ICONO;
  readonly texto: string;
  readonly accion?: {
    readonly texto: string;
    /** Lo que dice mientras trabaja: el botón no se va, para que el foco no se pierda. */
    readonly enCurso?: string | null;
    readonly alTocar: () => void;
  };
}) {
  return (
    <p
      className={cn(
        'flex min-h-11 flex-wrap items-center gap-x-2',
        situacion === 'atrasado' && 'text-advertencia-texto',
      )}
    >
      <span className="flex min-w-0 items-start gap-2">
        <Icono
          nombre={ICONO[situacion]}
          className={cn('mt-0.5', situacion === 'cargando' && 'motion-safe:animate-spin')}
        />
        <span className="min-w-0">{texto}</span>
      </span>
      {accion ? (
        <button
          type="button"
          className="min-h-11 cursor-pointer font-semibold text-primario underline underline-offset-4 aria-disabled:cursor-default aria-disabled:no-underline"
          aria-disabled={accion.enCurso ? true : undefined}
          onClick={() => {
            if (!accion.enCurso) accion.alTocar();
          }}
        >
          {accion.enCurso ?? accion.texto}
        </button>
      ) : null}
    </p>
  );
}

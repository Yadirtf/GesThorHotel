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
  readonly accion?: { readonly texto: string; readonly alTocar: () => void };
}) {
  return (
    <p
      className={cn(
        'flex min-h-11 flex-wrap items-center gap-x-2',
        situacion === 'atrasado' && 'text-advertencia-texto',
      )}
    >
      <Icono
        nombre={ICONO[situacion]}
        className={cn(situacion === 'cargando' && 'motion-safe:animate-spin')}
      />
      <span>{texto}</span>
      {accion ? (
        <button
          type="button"
          className="min-h-11 cursor-pointer font-semibold text-primario underline underline-offset-4"
          onClick={accion.alTocar}
        >
          {accion.texto}
        </button>
      ) : null}
    </p>
  );
}

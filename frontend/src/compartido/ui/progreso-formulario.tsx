import { cn } from './cn';
import { Icono } from './iconos';

export interface PropiedadesProgresoFormulario {
  readonly campos: number;
  /** Datos que aún faltan o no son válidos. */
  readonly pendientes: number;
  readonly className?: string;
}

/**
 * Cuánto falta para poder enviar, en palabras y con una barra: quien llena un formulario largo en el
 * celular sabe siempre si va cerca del final. Cuando no falta nada, lo confirma.
 */
export function ProgresoFormulario({
  campos,
  pendientes,
  className,
}: PropiedadesProgresoFormulario) {
  const listos = Math.max(0, campos - pendientes);
  const completo = pendientes <= 0;
  return (
    <div className={cn('flex items-center gap-3', className)}>
      {/* SVG con atributos y no style={{width}}: nada de estilos en línea, por la CSP. */}
      <svg aria-hidden="true" viewBox="0 0 100 6" preserveAspectRatio="none" className="h-1.5 w-20">
        <rect width="100" height="6" rx="3" className="fill-superficie-alterna" />
        <rect
          width={Math.round((listos / Math.max(campos, 1)) * 100)}
          height="6"
          rx="3"
          className="fill-exito"
        />
      </svg>
      {completo ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-exito-texto">
          <Icono nombre="check" />
          Todo listo
        </span>
      ) : (
        <span className="tabular-nums">
          {pendientes === 1 ? 'Falta 1 dato' : `Faltan ${String(pendientes)} datos`}
        </span>
      )}
    </div>
  );
}

import { BarraProporcion } from './barra-proporcion';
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
      <BarraProporcion parte={listos} entero={campos} className="h-1.5 w-20" color="fill-exito" />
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

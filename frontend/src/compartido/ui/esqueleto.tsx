import { cn } from './cn';

/**
 * Lugar reservado mientras llega el contenido: con el mismo alto que tendrá, la página no salta.
 * Decorativo: quien muestra el esqueleto anuncia la carga con texto (aria-busy o un estado).
 */
export function Esqueleto({ className }: { readonly className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-control bg-superficie-alterna motion-safe:animate-brillo', className)}
    />
  );
}

/** Varias líneas de texto en espera; la última más corta, como un párrafo real. */
export function EsqueletoTexto({
  lineas = 3,
  className,
}: {
  readonly lineas?: number;
  readonly className?: string;
}) {
  return (
    <div aria-hidden="true" className={cn('space-y-2.5', className)}>
      {Array.from({ length: lineas }, (_, i) => (
        <Esqueleto key={i} className={cn('h-4', i === lineas - 1 ? 'w-3/5' : 'w-full')} />
      ))}
    </div>
  );
}

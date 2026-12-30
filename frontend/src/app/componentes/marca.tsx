import { Link } from '@tanstack/react-router';

/** Logotipo: una llave de hotel dentro de un arco. Toma el color del texto. */
export function SimboloMarca({ className }: { readonly className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="1" y="1" width="30" height="30" rx="9" fill="currentColor" stroke="none" />
      <path d="M10 25V14a6 6 0 0 1 12 0v11" stroke="var(--sobre-primario)" />
      <circle cx="16" cy="16" r="2.25" stroke="var(--sobre-primario)" />
      <path d="M16 18.25V22" stroke="var(--sobre-primario)" />
    </svg>
  );
}

/**
 * En pantallas angostas queda solo el símbolo (el nombre sigue para el lector de pantalla): la barra
 * superior no debe empujar «Entrar» ni «Salir» fuera de la vista.
 * El nombre va en la tipografía de títulos. Quien solo ve su lista se queda en ella: pasar por Inicio la volvería a
 * abrir y perdería «Deshacer» (#116).
 */
export function Marca({ inicio }: { readonly inicio: '/' | '/limpieza' }) {
  return (
    <Link
      to={inicio}
      className="inline-flex min-h-(--altura-control) items-center gap-2.5 rounded-control pr-2 text-texto"
    >
      <SimboloMarca className="size-8 shrink-0 text-primario" />
      <span className="font-titulo text-subtitulo font-semibold tracking-tight max-[400px]:sr-only [[data-densidad=guiada]_&]:max-sm:sr-only">
        GesThorHotel
      </span>
    </Link>
  );
}

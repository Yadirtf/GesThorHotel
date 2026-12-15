import { Link } from '@tanstack/react-router';

/** Logotipo: una llave de hotel dentro de un arco, en el verde de la marca, y el nombre en la tipografía de títulos. */
export function Marca() {
  return (
    <Link
      to="/"
      className="inline-flex min-h-(--altura-control) items-center gap-2.5 rounded-control pr-2 text-texto"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 32 32"
        className="size-8 shrink-0 text-primario"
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
      <span className="font-titulo text-subtitulo font-semibold tracking-tight">GesThorHotel</span>
    </Link>
  );
}

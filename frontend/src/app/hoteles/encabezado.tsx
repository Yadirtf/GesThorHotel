import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { SimboloMarca } from '../componentes/marca';

const SALTOS = [
  { destino: '#dia', texto: 'Un día en tu hotel' },
  { destino: '#guiado', texto: 'Modo guiado' },
  { destino: '#plan', texto: 'Cómo se cobra' },
  { destino: '#preguntas', texto: 'Preguntas' },
] as const;

export function Encabezado() {
  return (
    <header className="px-4 sm:px-6">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 py-2">
        <a
          href="/hoteles"
          className="inline-flex min-h-(--altura-control) items-center gap-2.5 text-texto"
        >
          <SimboloMarca className="size-8 shrink-0 text-primario" />
          <span className="font-titulo text-subtitulo font-semibold tracking-tight">
            GesThorHotel
          </span>
        </a>
        <nav aria-label="Principal" className="flex items-center gap-6">
          <ul className="hidden items-center gap-6 lg:flex">
            {SALTOS.map((s) => (
              <li key={s.destino}>
                <a
                  href={s.destino}
                  className="inline-flex min-h-(--altura-control) items-center text-texto-suave hover:text-texto"
                >
                  {s.texto}
                </a>
              </li>
            ))}
          </ul>
          <a href="/entrar" className={clasesEnlaceTexto}>
            Entrar
          </a>
        </nav>
      </div>
    </header>
  );
}

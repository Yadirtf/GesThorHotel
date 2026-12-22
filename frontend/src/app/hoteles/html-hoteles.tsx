import { renderToStaticMarkup } from 'react-dom/server';

import { PaginaHoteles } from './pagina-hoteles';

/** El HTML de la página, para insertarlo en hoteles.html al compilar. */
export function htmlHoteles(): string {
  return renderToStaticMarkup(<PaginaHoteles />);
}

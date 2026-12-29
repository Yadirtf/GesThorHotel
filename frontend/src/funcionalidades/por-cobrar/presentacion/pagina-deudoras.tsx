import type { ComponentProps } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import { ListaDeudoras } from './lista-deudoras';

/** Para quien solo mira lo que deben, como el contador: ni registra empresas ni cambia sus datos. */
export const PaginaDeudoras = (de: ComponentProps<typeof ListaDeudoras>) => (
  <>
    <EncabezadoPagina
      titulo="Lo que te deben las empresas"
      descripcion="Entra a cada una para ver sus cuentas y sus pagos."
    />
    <ListaDeudoras {...de} />
  </>
);

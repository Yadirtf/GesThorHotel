import type { ReactNode } from 'react';

export function Boton({ children }: { readonly children: ReactNode }) {
  return <button type="button">{children}</button>;
}

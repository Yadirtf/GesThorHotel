import { Boton } from '@/compartido/ui/boton';

/** Las que falta limpiar, a un toque. */
export const VerLasDemas = ({
  cuantas,
  todas,
  setTodas,
}: {
  readonly cuantas: number;
  readonly todas: boolean;
  readonly setTodas: (todas: boolean) => void;
}) => (
  <Boton
    variante="fantasma"
    className="-ml-(--relleno-control) h-auto max-w-full justify-start text-left whitespace-normal"
    aria-expanded={todas}
    onClick={() => {
      setTodas(!todas);
    }}
  >
    {todas
      ? 'Ocultar las que no están listas'
      : cuantas === 1
        ? 'Ver 1 que no está lista'
        : `Ver ${String(cuantas)} que no están listas`}
  </Boton>
);

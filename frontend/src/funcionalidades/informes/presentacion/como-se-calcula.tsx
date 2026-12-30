import { Plegable } from '@/compartido/ui/plegable';

export function ComoSeCalcula() {
  return (
    <Plegable resumen="Cómo se calcula">
      <ul className="max-w-2xl list-disc space-y-2 pl-5 text-pretty text-texto-suave">
        <li>
          Una noche vendida es una habitación ocupada o reservada por una noche. Las canceladas y
          las que no llegaron no cuentan.
        </li>
        <li>Una habitación fuera de servicio cuenta como disponible.</li>
        <li>
          ADR es el ingreso entre las noches vendidas. RevPAR es el ingreso entre las habitaciones
          disponibles.
        </li>
        <li>
          Aquí llevan impuestos y lo que suma el plan. Tenlo en cuenta si los comparas con los de
          otro hotel, que suelen ir sin impuestos.
        </li>
      </ul>
    </Plegable>
  );
}

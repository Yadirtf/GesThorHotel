import { Plegable } from '@/compartido/ui/plegable';

export function ComoSeLee() {
  return (
    <Plegable resumen="Cómo se lee">
      <ul className="max-w-2xl list-disc space-y-2 pl-5 text-pretty text-texto-suave">
        <li>
          Cada caja cuenta en el día en que se abrió, que termina a las 5:00 a.&nbsp;m. del
          siguiente.
        </li>
        <li>
          Las formas de pago no se suman: lo que falta en una no lo tapa lo que sobra en otra.
        </li>
        <li>
          Que alguien devuelva lo que cobró es normal. Lo decimos por si algo no cuadra y quieres
          revisarlo.
        </li>
        <li>Los pagos anotados antes de que el hotel usara la caja no aparecen aquí.</li>
      </ul>
    </Plegable>
  );
}

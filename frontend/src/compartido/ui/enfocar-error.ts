/**
 * Tras marcar errores, lleva el foco al primer campo inválido (cuando React ya lo pintó): el lector de
 * pantalla lo anuncia (un grupo de campos se marca con data-invalido, ver GrupoCampos) y, en el modo guiado, el campo queda a la vista.
 * Si la persona ya pasó a otro campo del formulario, no se lo quita: lo que escribe caería en el equivocado.
 */
export function enfocarPrimerError(formulario: HTMLElement | null): void {
  const antes = document.activeElement;
  requestAnimationFrame(() => {
    const ahora = document.activeElement;
    if (ahora !== antes && formulario?.contains(ahora)) return;
    formulario?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalido]')?.focus();
  });
}

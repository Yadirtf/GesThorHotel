/**
 * Tras marcar errores, lleva el foco al primer campo inválido (cuando React ya lo pintó): el lector de
 * pantalla lo anuncia y, en el modo guiado, el campo queda a la vista.
 */
export function enfocarPrimerError(formulario: HTMLFormElement | null): void {
  requestAnimationFrame(() => {
    formulario?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}

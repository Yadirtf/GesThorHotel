/** Guarda en el dispositivo un archivo hecho aquí mismo: no pasa por ningún servidor. */
export function descargarArchivo(contenido: Blob, nombre: string): void {
  const url = URL.createObjectURL(contenido);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  // Safari y Firefox cancelan la descarga si la URL se libera en el mismo instante del clic.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

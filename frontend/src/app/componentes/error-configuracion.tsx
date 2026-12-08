/** Pantalla que se muestra si la configuración del frontend es inválida al arrancar. */
export function ErrorConfiguracion({ mensaje }: { readonly mensaje: string }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-bold text-peligro-texto">No se pudo iniciar GesThorHotel</h1>
      <p role="alert" className="mt-4 text-texto">
        {mensaje}
      </p>
    </main>
  );
}

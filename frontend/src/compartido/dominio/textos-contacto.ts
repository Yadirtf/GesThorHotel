/** «+573001234567» → «300 123 4567»; el de otro país, con su indicativo. */
export const textoTelefono = (telefono: string): string =>
  telefono.replace(/^\+57(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');

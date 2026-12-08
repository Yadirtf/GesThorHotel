// Atajos para escribir las políticas de eslint-plugin-boundaries de eslint/capas.js.

/** Captura de la funcionalidad de origen, para exigir que el destino sea la misma. */
export const mismaFuncionalidad = { funcionalidad: '{{ from.element.captured.funcionalidad }}' };

/** Lo contrario: el destino debe ser una funcionalidad distinta a la de origen. */
export const otraFuncionalidad = { funcionalidad: '!{{ from.element.captured.funcionalidad }}' };

/** Atajo: selector de elementos locales por tipo (y opcionalmente por funcionalidad). */
export const elemento = (tipo, captured) => ({
  element: captured ? { type: tipo, captured } : { type: tipo },
});

/** Atajo: destinos permitidos (locales o externos) dentro de un `allow`. */
export const hacia = (...destinos) => destinos.map((destino) => ({ to: destino }));

/** Atajo: selector de paquetes externos de npm permitidos. */
export const paquetes = (...fuentes) => ({ module: { origin: 'external', source: fuentes } });

/** La API pública de una funcionalidad: su index.ts. */
export const apiFuncionalidad = (captured) => ({
  element: {
    type: 'funcionalidad',
    fileInternalPath: 'index.ts',
    ...(captured ? { captured } : {}),
  },
});

/** La composición de una funcionalidad (fábricas de infraestructura y proveedor): solo para app/. */
export const composicionFuncionalidad = () => ({
  element: { type: 'funcionalidad', fileInternalPath: 'composicion.ts' },
});

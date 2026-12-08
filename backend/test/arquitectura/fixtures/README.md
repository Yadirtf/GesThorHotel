# Fixtures de arquitectura del backend

Código con violaciones **a propósito**. Lo usa `test/arquitectura/*.test.ts` para demostrar que
dependency-cruiser y ESLint siguen fallando ante cada regla. Imita la estructura de `src/` para que
las reglas se apliquen igual que en producción.

- No se compila, no se publica y el lint normal lo ignora.
- Cada archivo `viola-*.ts` rompe una regla; los demás son el código válido que las violaciones importan.
- Si agregas una regla, agrega su fixture y su caso en las pruebas: la prueba de cobertura de reglas falla si falta.
- Solo imports relativos entre fixtures; `src/` real nunca importa nada de `test/` (regla `src-no-importa-test`).
- Los comentarios `eslint-disable` no tienen efecto aquí: las pruebas lintean con `allowInlineConfig: false`.

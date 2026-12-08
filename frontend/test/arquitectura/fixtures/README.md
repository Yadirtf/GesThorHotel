# Fixtures de arquitectura del frontend

Código con violaciones **a propósito**. Lo usa `test/arquitectura/*.test.ts` para demostrar que
ESLint (boundaries, ciclos, dinero y seguridad) sigue fallando ante cada regla. Imita la estructura
de `src/` para que las reglas se apliquen igual que en producción.

- No se compila, no se publica y el lint normal lo ignora.
- Cada archivo `viola-*` rompe una regla; los demás son el código válido que las violaciones importan.

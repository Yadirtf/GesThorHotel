# Fixtures de arquitectura de los Workers

Código con violaciones **a propósito**, con la forma de `src/` de un Worker. `../dependency-cruiser.test.ts`
corre dependency-cruiser con la configuración real (`workers/compartido/dependency-cruiser.cjs`) y espera
cada regla. No se compila ni se lintea. Cada `viola-<regla>.ts` rompe justo esa regla: si agregas una regla,
agrega aquí su fixture (la prueba falla si una regla no tiene fixture).

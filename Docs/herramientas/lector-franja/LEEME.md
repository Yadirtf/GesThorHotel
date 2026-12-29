# Lector de la franja de los documentos

Cómo se hicieron los pesos de `frontend/src/funcionalidades/huespedes/infraestructura/camara/mrz/pesos.ts` (ADR-0031, punto 13). No
corre en el CI ni en la aplicación: solo hace falta para volver a entrenar.

1. Baja la letra OCR-B (`ocrb7.otf` a `ocrb10.otf`) del paquete `ocr-b-outline` de CTAN. No se guarda en el repositorio.
2. `python3 entrenar.py <carpeta-de-la-letra>` tarda unos cuatro minutos y deja `pesos.json`, con las escalas y los pesos en base 64.
3. `python3 dibujar_fotos.py <salida> <semilla> <cuántas> <carpeta-de-la-letra>` dibuja fotos simuladas, torcidas, borrosas y con
   sombra: `N.raw` en grises e `idx.json` con el ancho, el alto, la dificultad y el texto de cada una.
4. Pasa cada foto por `leerMrz` y compara. Con estos pesos, de 1080 fotos leyó 954 en una sola imagen y ninguna mal; la cámara
   intenta varias veces por segundo.

Las fotos simuladas no reemplazan una prueba con documentos reales.

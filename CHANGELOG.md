# Changelog — Mi Colección (app Android)

Paquete: `ar.micoleccion.discos`

> **Sobre el código de cada versión:** la **1.1** está completa (etiqueta `v1.1`). De la **1.0** solo se recuperó el código web, extraído de su APK (etiqueta `v1.0`); su proyecto Android no se conservó. El repositorio se creó el 1 de enero de 2027 y los commits de las versiones llevan la fecha en que se hizo ese código.

## [1.1] — 2026-12-21 (versionCode 2)

### Agregado
- **Precios de Discogs por unidad.** Para verlos hace falta cargar una clave personal de Discogs en Ajustes.
  - Bajo, mediano y alto son los precios que Discogs sugiere para un disco en estado Good (G), Very Good Plus (VG+) y Near Mint (NM). Salen de `marketplace/price_suggestions`, y Discogs pide tener completa la configuración de vendedor (Seller Settings).
  - Se muestra el precio que corresponde al estado elegido para cada disco.
  - Se muestran el precio más barato publicado y la cantidad de copias a la venta (`marketplace/stats`).
- **Búsqueda de la edición en Discogs** para los discos que no tienen ID de Discogs. Busca por código de barras y, si no encuentra nada, por artista y título. Se queda con el primer resultado del mismo formato, o con el primero de la lista.
- **Actualizar precio** en la ficha y **Actualizar precios de la colección**, que permite elegir entre todos los discos o solo los que no tienen precio. Hace como máximo una consulta por segundo y, si Discogs devuelve 429 (demasiadas consultas), espera 61 segundos.
- **Resumen y valor total:** tabla por formato (CD, vinilos, cassettes y otros) y total, con la cantidad de discos y la suma de bajo, mediano y alto. Abajo se indica el valor total según el estado de cada disco y cuántos discos no tienen precio.
- **Escuchar en YouTube Music:** botón en la ficha que abre la búsqueda de YouTube Music con el artista y el título.
- La lista muestra el estado y el precio mediano de cada disco.

### Cambiado
- **Estado** usa la escala de Discogs: M, NM, VG+, VG, G+, G, F y P. Tiene su propia fila, «Estado del disco». Los valores de la 1.0 se convierten al abrir la app:
  - Sellado pasa a M.
  - Excelente pasa a NM.
  - Muy bueno pasa a VG+.
  - Bueno pasa a G+.
  - Regular pasa a F.
- **Notas** ahora se llama **Notas y observaciones**. El campo es más grande y también entra en la búsqueda de la colección.
- La búsqueda en Discogs manda la clave en el encabezado `Authorization: Discogs token=…` y ya no en la URL.
- Al elegir un resultado de MusicBrainz, Notas queda vacío (en la 1.0 se completaba con la aclaración de MusicBrainz).
- **Excel:**
  - Columnas nuevas: Estado (con su nombre), Precio bajo, Precio mediano, Precio alto, Precio según estado, Más barato a la venta, Moneda, Precios al, Notas y observaciones.
  - Los links a YouTube Music y a Discogs (o a la fuente) van como hipervínculos.
  - Las fechas salen en formato dd/mm/aaaa.
  - La hoja Resumen calcula cantidades y montos por formato con fórmulas COUNTIF y SUMIF.
- Al importar un Excel se reconocen las columnas nuevas, precios incluidos.
- El formato de la copia de seguridad (JSON) pasa a `version: 2`.
- El texto de Ajustes explica cómo sacar la clave de Discogs y que hay que completar Seller Settings.
- «Leer código desde una foto» abre el selector de fotos, no directamente la cámara.
- El User-Agent pasa a `MiColeccionDiscos/1.1`.

### Quitado
- **Foto propia de la tapa.** Ya no se guardan imágenes en el teléfono: las tapas se ven solo desde internet (Discogs o Cover Art Archive). Al abrir la app se borra la carpeta `tapas/` que hubiera creado la 1.0.
- El campo `foto` del modelo de datos.

## [1.0] — 2026-12-21 (versionCode 1) — solo código web

Primera versión, hecha con Capacitor 7 (Android, minSdk 23 y targetSdk 35).

- **Escáner de códigos de barras** EAN-13, UPC-A, EAN-8 y UPC-E, con el escáner de Google (ML Kit, `@capacitor-mlkit/barcode-scanning`). La primera vez descarga el módulo del escáner.
- **Leer código desde una foto**, con BarcodeDetector o ZXing.
- **Búsqueda en MusicBrainz** por código de barras (prueba la variante de 12 y la de 13 dígitos) o por artista y título. Trae el género del release group y la tapa desde Cover Art Archive.
- **Búsqueda opcional en Discogs:** si hay clave cargada en Ajustes, busca primero en Discogs.
- **Lista de ediciones para elegir**, con las del formato elegido primero. Si un código devuelve una sola edición, abre la ficha directamente.
- **Ficha editable:** artista, título, formato, año, sello, número de catálogo, código de barras, país, género, estado (Sellado, Excelente, Muy bueno, Bueno, Regular) y notas.
  - Opción de foto propia de la tapa, que se guardaba en el teléfono.
- Aviso de disco repetido, cuando coinciden el formato y además el código de barras o el artista y el título.
- Modo **Escanear seguido**.
- **Colección guardada en el teléfono:** `coleccion.json` en los datos de la app, una copia anterior que se guarda al abrirla, y un respaldo en localStorage.
- Búsqueda dentro de la colección, filtros por formato y contadores en la cabecera.
- **Exportar a Excel**, con una hoja Colección y una Resumen con cantidades por formato. Se comparte con el menú de Android e intenta guardar una copia en Documentos › Mi Coleccion.
- **Copia de seguridad** en JSON, y **Restaurar o importar** desde JSON o Excel, sumando (se saltean los repetidos) o reemplazando la colección.
- Manejo del botón Atrás de Android, e ícono y pantalla de inicio propios.

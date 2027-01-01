# Mi Colección

[English](README.md) · **Español**

App Android para catalogar discos: vinilos, CD y cassettes. Escanea el código de barras, completa los datos y exporta la colección a Excel.

## Funciones

- **Escáner** de códigos de barras con la cámara.
- **Datos automáticos** desde MusicBrainz y, de forma opcional, Discogs.
- **Precios** sugeridos por Discogs según el estado del disco, con totales por formato.
- **Exportación a Excel** con un resumen que se recalcula solo.
- **Copia de seguridad** e importación desde JSON o Excel.
- **Enlace a YouTube Music** para escuchar cada disco.

## Tecnologías

JavaScript, HTML y CSS, Capacitor 7, ML Kit, ZXing y SheetJS. Usa las API de MusicBrainz, Cover Art Archive y Discogs.

## Compilar

Hace falta Node.js 20 o posterior, JDK 21 y el SDK de Android 35.

```bash
npm install
npx cap sync android
cd android && ./gradlew assembleDebug
```

Para una APK de producción se necesita una llave propia y el archivo `android/keystore.properties`, que no se incluyen.

## Clave de Discogs

Los precios necesitan una clave personal de Discogs, que se carga en Ajustes y se guarda en el teléfono. El repositorio no contiene ninguna.

## Limitaciones

- Discogs no ofrece por su API el historial de ventas. La app muestra precios sugeridos, no precios de venta reales.
- La colección se guarda en el teléfono. Conviene hacer copias de seguridad.

## Cómo se hizo

La desarrollé con Claude, de Anthropic, que escribió el código. Yo definí la idea, las funciones y los cambios de cada versión.

El detalle está en [CHANGELOG.md](CHANGELOG.md).

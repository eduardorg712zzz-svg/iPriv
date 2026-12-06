# Mi Privada

App web (PWA) para vecinos de la privada: códigos de acceso, clasificados, reportes, comunicados y botón SOS.
Funciona en iPhone y Android sin pasar por App Store ni Google Play.

## Estructura

```
mi-privada/
├── index.html      Pantallas y estructura
├── styles.css      Diseño (móvil primero)
├── app.js          Lógica (datos de prueba por ahora)
├── manifest.json   Nombre, colores e íconos para instalar la app
├── sw.js           Caché para abrir rápido y sin internet
└── README.md
```

## 1. Probar en tu computadora

1. Abre la carpeta `mi-privada` en VS Code.
2. Instala la extensión **Live Server**.
3. Clic derecho en `index.html` → **Open with Live Server**.

## 2. Agregar los íconos (pendiente)

Crea tres imágenes PNG cuadradas con el logo de la privada y colócalas en la carpeta:

- `icon-180.png` (180×180, para el iPhone)
- `icon-192.png` (192×192, para Android)
- `icon-512.png` (512×512, para Android)

Puedes hacerlas en Canva con tamaño cuadrado.

## 3. Publicar en GitHub Pages (gratis, con HTTPS)

1. Crea un repositorio público en GitHub, por ejemplo `mi-privada`.
2. Sube los archivos de esta carpeta.
3. En el repositorio ve a **Settings → Pages**, selecciona la rama `main` y guarda.
4. En un par de minutos tendrás una dirección del tipo `https://tuusuario.github.io/mi-privada/`.

## 4. Instalar en el iPhone

1. Abre la dirección **desde Safari** (no desde Chrome).
2. Toca el botón de compartir.
3. Elige **Agregar a pantalla de inicio**.

Se abrirá como una app, sin barra del navegador.

## Próximos pasos

- [ ] Conectar Supabase: tablas, registro e inicio de sesión de residentes
- [ ] Guardar publicaciones y alertas en la base de datos
- [ ] Generar códigos de acceso en el servidor, con QR para el visitante
- [ ] Página para el vigilante (`vigilante.html`) que escanee y valide QR
- [ ] Notificaciones push para las alertas SOS
- [ ] Ajustar el botón SOS para que también avise al vigilante

## Nota de seguridad

Esta versión es solo una demostración: no protege datos ni valida códigos. No la uses con datos reales de vecinos hasta conectar Supabase con reglas de seguridad (Row Level Security).

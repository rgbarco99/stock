# Stock

Stock y ventas de lo que vendo, con foto. Sin servidor, cifrado y gratis: la app es esta página y los datos viven,
cifrados, en un repositorio privado.

**[Abrir la app](https://rgbarco99.github.io/stock/)** · [Verla con datos de ejemplo](https://rgbarco99.github.io/stock/?demo)

- **Vender:** se toca la foto y se elige cómo paga. Nunca se vende más de lo que hay.
- **Generar foto:** un toque y queda copiada una imagen con todo lo que se vende, lista para pegar en un chat.
- **Movimientos, clientes y estadísticas:** el saldo, compras a su precio por unidad, lo que deben, regalos y el beneficio.

## Puesta en marcha

1. **Repositorio de datos:** `stock-data`, **privado**, con un README. Si es público, la app no deja seguir.
2. **Pages:** en este repositorio, *Settings → Pages → Source: GitHub Actions*.
3. Abre la app. Pide una contraseña y un token de GitHub *fine-grained* con acceso solo a `stock` y `stock-data`, y permiso
   *Contents: Read and write*.
4. Guarda el **código de recuperación** que enseña al terminar: es la única forma de entrar si se olvida la contraseña.
5. En el móvil: abre la dirección, entra y *Añadir a pantalla de inicio*.

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5173/stock/
npm test           # tests unitarios
npm run build      # comprobación de tipos + build

# Recorrido completo en Chrome contra un GitHub simulado (Python + Playwright)
npx vite preview --port 4175 &
python3 scripts/e2e.py
```

## Estructura

```
src/
  design/       tokens (colores, espacios, letra, movimiento) y estilos base
  domain/       stock, coste, ventas, estadísticas y collage (sin dependencias, con tests)
  lib/          cifrado, GitHub, sincronización, fotos y portapapeles
  motion/       muelles y la carta que vuela al ticket
  components/   atoms → molecules → organisms
  views/        las cuatro pantallas y el acceso
```

Cómo funciona por dentro: [docs/COMO-FUNCIONA.md](docs/COMO-FUNCIONA.md). La tipografía es Sofia Sans (OFL 1.1).

# Cómo funciona

## Datos y cifrado

```
stock-data/data/stock.enc.json    ← todo, en un documento cifrado
stock-data/photos/<id>.enc        ← una foto cada uno, cifrada
        ▲   │
        │   ▼
IndexedDB: última copia, fotos y cola de cambios, también cifradas
        ▲   │
        │   ▼
store.ts (base + cola = lo que se ve) → pantallas
```

- La llave maestra es aleatoria (AES-256-GCM). `public/config/auth.json`, público, la contiene envuelta dos veces, con la
  contraseña y con el código de recuperación (PBKDF2-SHA256, 600.000 vueltas), y también el token cifrado con ella.
- Los nombres de las fotos y los mensajes de los commits no dicen nada.
- La CSP de `index.html` solo deja hablar con la propia página y con `api.github.com`.

## El stock no se guarda, se suma

Hay tres movimientos: venta, compra y ajuste. `domain/ledger.ts` los recorre en orden y saca de ahí las unidades, el coste, el
saldo (lo cobrado menos lo gastado en compras) y lo que deben. Es la misma idea que los documentos de material de SAP.

- **Coste:** media ponderada de lo pagado, como el precio medio variable. Una venta saca las unidades al coste medio de ese
  momento. Si se corrige una compra antigua, todo lo de después se rehace.
- **Nunca por debajo de cero:** el ticket no deja añadir más de lo que hay, y tampoco deja editar o borrar un movimiento si
  con eso dejara de cuadrar.
- **Dos dispositivos a la vez:** cada escritura lleva el `sha` de la versión sobre la que se hizo. Si otro guardó antes, GitHub
  la rechaza, se baja lo nuevo, se aplica la cola encima y se reintenta. Si entre los dos han vendido más de lo que había, no se
  borra ninguna venta: sale un aviso en Stock para revisarlo.
- **Bizum:** el recargo se suma por unidad o por venta (Ajustes). En lo pendiente se decide al cobrar.

## Generar foto

`lib/studio.ts` empieza a copiar dentro del mismo toque, con la imagen aún por llegar: Safari no deja hacerlo después. Cada
foto se abre, se dibuja y se cierra antes de la siguiente, y la imagen no pasa de 12 millones de píxeles, que es lo que aguanta
un iPhone. `domain/collage.ts` elige las columnas; con 0 unidades pone AGOTADO y con 3 o menos, el número en un círculo.

## Diseño

La estantería es gris para que el color lo pongan las fotos. Hay un solo color fuerte, el naranja flúor de las etiquetas de
precio, y significa siempre lo mismo: esto vende. Cada producto es una pila de cartas tan gruesa como lo que queda. Verde es
cash, azul es Bizum, rojo es un regalo y ocre es lo que deben, en todas las pantallas. El dinero que entra y el que sale van en un
verde y un rojo más apagados.

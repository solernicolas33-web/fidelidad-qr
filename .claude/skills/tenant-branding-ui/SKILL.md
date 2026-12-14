---
name: tenant-branding-ui
description: Diseño mobile-first y no genérico que se adapta al color, logo y banner de cada local. Usar al crear o cambiar pantallas, componentes, estilos o la configuración de marca.
---

# UI mobile-first con marca por local

## Base
- Diseñar primero a 360 px de ancho; después escalar.
- Áreas táctiles de 44 px como mínimo, acción principal al alcance del pulgar, `safe-area-inset` respetado.
- Respetar `prefers-reduced-motion`; foco visible; no comunicar estado solo con color.

## Tema por local
- La marca se resuelve en el servidor y se aplica como variables CSS en el contenedor del local, sin parpadeo de colores.
- Los componentes usan tokens semánticos (`--brand`, `--on-brand`, `--surface`, `--text`). Sin colores de marca fijos ni clases de Tailwind armadas en runtime.
- Del color elegido se deriva la escala (OKLCH). El color de texto se calcula para cumplir 4.5:1 (3:1 en texto grande y controles). Si el color no alcanza, se ajusta el tono usado, no se pierde legibilidad.
- **El QR es siempre oscuro sobre blanco, con margen**, sea cual sea la marca.

## Entradas del dueño
- Color: solo hex `#RRGGBB`, validado en servidor antes de llegar a un estilo.
- Logo y banner: PNG, JPEG o WebP, con límite de peso y dimensiones. Sin SVG.
- Proporciones fijas, `next/image`, y diseño propio para cuando falta logo o banner.
- El dueño ve una vista previa antes de guardar.

## No genérico
- El local es la identidad de la pantalla: su banner y logo definen la composición.
- En la vista del cliente la tarjeta de sellos es el objeto principal y se siente como una tarjeta, con progreso y premio visibles de un vistazo.
- Evitar: grillas de cards idénticas, gradientes por defecto, todo centrado con el mismo radio y sombra, iconos de relleno.

## Pantallas por rol
| Rol | Prioridad |
|---|---|
| cliente | tarjeta, botón de escanear, QR de canje cuando está completa |
| empleado | generar QR grande con cuenta regresiva, validar canje; uso con una mano y apuro |
| dueño | configuración con vista previa, métricas, ofertas |

Para gráficos del panel usá la skill `dataviz`.

## Antes de terminar
- Estados de carga, vacío, error y sin conexión diseñados.
- Probado a 360 px con tres marcas: color muy claro, color muy oscuro y sin imágenes.

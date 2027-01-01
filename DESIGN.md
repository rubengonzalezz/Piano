---
name: Piano — Sala de práctica nocturna
version: "2.0"
theme: dark-warm
language: es
platform:
  - iPhone horizontal (844x390)
  - Desktop macOS / Web
  - iPhone vertical (390x844)
tokens:
  colors:
    bg_canvas: "#12100E"
    bg_surface: "#1B1815"
    bg_elevated: "#24201C"
    border_subtle: "#2F2924"
    text_primary: "#F5EFE6"
    text_secondary: "#B8AEA0"
    text_muted: "#968C7F"
    hand_right: "#2BA89C"
    hand_left: "#DF7B2A"
    sheet_paper: "#FAF6EE"
    sheet_ink: "#181614"
    cta_primary_bg: "#F5EFE6"
    cta_primary_text: "#12100E"
    loop_blue: "#4B8FD1"
    mic_ready: "#39B982"
    error_soft: "#E05858"
  typography:
    font_sans: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", system-ui, sans-serif'
    font_serif: none
  radii:
    sm: "8px"
    md: "12px"
    lg: "16px"
    xl: "18px"
    pill: "999px"
  spacing:
    unit: "4px"
    page_x: "20px"
    card_padding: "16px"
    grid_gap: "16px"
  practice_layout_844x390:
    header: "31px (~8%)"
    score_card: "38% (~148px)"
    central_info_strip: "24px (~6%, integrada en el borde inferior de la partitura)"
    keyboard_map: "46% (~182px)"
---

# DESIGN.md — Piano (Sala de práctica nocturna)

## Overview

**Piano** es una webapp personal de aprendizaje de piano en español pensada para colocarse sobre el atril del piano en un **iPhone en horizontal (`844×390`)** o en un portátil macOS. Su identidad visual sigue el concepto de **sala de práctica nocturna minimalista** —inspirada en el orden sereno y la claridad editorial de Apple Music en paleta cálida oscura—, combinando un entorno nocturno silencioso que reduce la fatiga visual con un atril de partitura marfil de alta legibilidad y un teclado-mapa de 88 teclas.

Principios rectores:
- **Cero ruido visual:** cada elemento en pantalla responde a una necesidad real de la práctica musical.
- **100 % local y autocontenido:** cero CDNs, cero fuentes de pago o externas, cero fotos de stock, cero librerías de terceros.
- **100 % español musical:** toda la interfaz y todas las notas (`Do, Do#, Re, Re#, Mi, Fa, Fa#, Sol, Sol#, La, La#, Si` con octava) en español claro para principiantes.

---

## Colors

### Superficies y texto (Contraste verificado WCAG AA / AAA)

| Token | Hex | Uso | Contraste sobre `#12100E` |
| --- | --- | --- | --- |
| `--noche-bg` | `#12100E` | Fondo principal (marrón casi negro cálido) | — |
| `--noche-panel` | `#1B1815` | Superficie de tarjetas, cabecera y franja central | — |
| `--noche-elev` | `#24201C` | Superficie elevada (controles interactivos, hover, popovers) | — |
| `--noche-borde` | `#2F2924` | Líneas divisorias y bordes discretos de 1 px | — |
| `--marfil` | `#F5EFE6` | Texto principal e iconos prioritarios | `16.4:1` (AAA) |
| `--marfil-sec` | `#B8AEA0` | Texto secundario, compositores, metadatos | `8.5:1` (AAA) |
| `--marfil-tenue` | `#968C7F` | Texto atenuado, ayudas discretas | `5.7:1` (`4.82:1` sobre `#24201C`, AA) |

### Acentos semánticos exclusivos

| Token | Hex | Regla de uso estricta |
| --- | --- | --- |
| `--derecha` | `#2BA89C` | **EXCLUSIVAMENTE mano derecha** (teclas activas, cabezas de nota activas, pastillas de dedo con texto `#12100E` `6.49:1`, silueta de mano derecha, aviso de desplazamiento derecho). |
| `--izquierda` | `#DF7B2A` | **EXCLUSIVAMENTE mano izquierda** (teclas activas, cabezas de nota activas, pastillas de dedo con texto `#12100E` `6.33:1`, silueta de mano izquierda, aviso de desplazamiento izquierdo). |
| `--cta-bg` / `--cta-txt` | `#F5EFE6` / `#12100E` | Botón protagonista «Continuar» en pastilla blanca marfil con contraste `16.4:1`. |
| `--atril-marfil` / `--atril-tinta` | `#FAF6EE` / `#181614` | Atril de partitura cálido de lectura continua (`16.7:1`). |
| `--micro-verde` | `#39B982` | Punto de estado del micrófono activo. |
| `--bucle-azul` | `#4B8FD1` | Rango de bucle y tiradores de compás en la partitura. |
| `--error` | `#E05858` | Nota errónea y estado de permiso de micrófono denegado. |

---

## Typography

- **Familia única en TODA la aplicación (cero fuentes serif en ningún sitio):**
  `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", system-ui, sans-serif`
- **Cifras tabulares (`font-variant-numeric: tabular-nums`)** en BPM, compases, duraciones (`mm:ss`) y contadores de práctica.
- **Sin `text-transform: uppercase` por sistema:** todos los encabezados, etiquetas y metadatos se escriben en estilo oración natural en español (*Seguir practicando*, *Tu biblioteca*, *Nivel: Principiante*, *Dificultad: Fácil*).

| Escala | Tamaño | Peso | Uso |
| --- | --- | --- | --- |
| Display sección | `1.55rem` (móvil `1.3rem`) | `700` | Título protagonista «Seguir practicando» |
| Título protagonista | `1.28rem` | `700` | Título completo de la obra en la tarjeta principal |
| Título tarjeta | `1.0rem` | `650` | Título completo de obra en «Tu biblioteca» (sin truncar) |
| Franja de atril | `0.95rem`–`1.05rem` | `700` | Nota actual, dedo, compás, siguiente nota y aviso de desplazamiento |
| Controles cabecera | `0.74rem`–`0.8rem` | `600` | Botones con texto visible en la barra de práctica |
| Metadatos limpios | `0.8rem`–`0.84rem` | `500` | Compositor, nivel, dificultad, compases, duración y estado |

---

## Layout & Spacing

### Pantalla 1 — Menú / Biblioteca (`#vista-biblioteca`)
- **Barra superior fina (`48 px`):** izquierda logotipo simple tecla+nota (sin degradados) + `Piano`; derecha estado clicable del micrófono (`Micrófono listo` / `Micrófono inactivo` / `Sin permiso`) + minutos practicados hoy (`0 min hoy`). Sin botón suelto de Calibrar.
- **Sección protagonista «Seguir practicando»:** título + subtítulo breve + tarjeta ancha con degradado cálido sutil (`linear-gradient(135deg, #2C2119 0%, #1D1713 55%, #191512 100%)`), portada de notación real, metadatos completos sin truncar y botón «Continuar» en pastilla blanca marfil.
- **Sección «Tu biblioteca»:** rejilla limpia aprovechando el ancho completo:
  - Horizontal / escritorio (`>= 720 px`): **3 columnas** (`repeat(3, minmax(0, 1fr))`).
  - Intermedio (`480–719 px`): **2 columnas**.
  - Vertical estrecho (`< 480 px`): **1 columna**.

### Pantalla 2 — Práctica (`#vista-practica`, `100dvh`)
Proporciones verticales exactas diseñadas para `844×390` y escritorio:
1. **Cabecera oscura fina (`36 px` en móvil horizontal / `44 px` en escritorio):** controles en una sola fila con texto visible (`← Inicio`, `c. 1`, título + nivel, `▶ Practicar` / `❚❚ Pausa`, `Escuchar` / `❚❚ Pausar`, `■ Detener`, `Ambas/Derecha/Izquierda`, `Bucle`, `BPM`, `Micro`, `Ajustes`), todos fuera del teclado y **siempre accesibles durante Practicar y Escuchar** (con cierre automático de popovers al elegir opción).
2. **Tarjeta de partitura (`flex: 0 0 39.5–40%` ≈ `154 px` en `390 px`):**
   - `5–6` compases visibles simultáneamente en `844 px` con espaciado compacto y clamping estricto (0 huecos al inicio ni al final).
   - Banda vertical ancha translúcida de `24 px` continua de arriba abajo, recortada a la tarjeta, con relleno de aguante integrado.
   - Sostenidos (`♯`) vectoriales nítidos y nombres de nota posicionados dinámicamente debajo del elemento más bajo con escalonado automático (0 colisiones).
   - **Colapso del pentagrama inactivo:** en `Solo derecha` solo se renderiza Clave de Sol llenando toda la altura; en `Solo izquierda` solo Clave de Fa.
3. **Franja central de atril (`40 px` móvil / `48 px` escritorio):** nota actual grande (`1.2–1.32 rem` bold con color de su mano), dedo (`Dedo 3`), figura/segundos, compás (`Compás 1 / 8`), siguiente nota (`Siguiente: Mi4`) y aviso de desplazamiento de mano en grande.
4. **Teclado-mapa de 88 teclas (`flex: 1 1 39–40%` ≈ `150–156 px` en `390 px`):**
   - Carril superior dedicado (`33 px`) para que etiquetas (`Do4`, etc.) y el corchete `Zona de esta obra` jamás se recorten, y etiquetas `Do1..Do8` siempre visibles sin ser tapadas por pastillas ni siluetas.
   - Por defecto 88 teclas completas con octavas no usadas atenuadas; modo Zoom opcional a 2–3 octavas con minimapa de 88 teclas y centrado inmediato.
   - Siluetas completas de manos (palma orgánica + muñeca + 5 dedos dentro del teclado) **siempre visibles** en pausa, `Escuchar` y `Practicar` (`opacity: 0.78` al practicar para destacar las pastillas de dedo `#12100E`), respetando el ajuste «Mostrar manos y digitación».
   - Padding inferior de protección (`max(22px, env(safe-area-inset-bottom))`).

---

## Elevation & Depth

- Jerarquía por pasos tonales cálidos (`#12100E` → `#1B1815` → `#24201C`) con bordes sutiles de `1 px` (`#2F2924`).
- **Degradado cálido sutil permitido únicamente** en el fondo de la tarjeta protagonista «Seguir practicando».
- **Prohibido `backdrop-filter: blur`**, glassmorphism, sombras neón o efectos de cristal.
- Popovers y modales usan fondo sólido `#1B1815`, borde `#2F2924` y sombra suave oscura `0 16px 40px rgba(0, 0, 0, 0.56)`.

---

## Shapes

- Tarjeta protagonista: `18px`.
- Tarjetas de biblioteca y modales: `14px`.
- Tarjeta de partitura y popovers: `12px`.
- Controles de cabecera y botones secundarios: `8px`–`10px`.
- Botón protagonista «Continuar»: pastilla (`999px`) blanca marfil `#F5EFE6` con texto `#12100E`.
- **Cero pastillas/chips decorativas** en metadatos de tarjetas o en la franja central.

---

## Motion & Micro-interactions

- Desplazamiento continuo de la partitura a 60 fps mediante `requestAnimationFrame` y `translate3d`, sincronizado al reloj de audio en Modo Escucha y al progreso real de aguante en Modo Espera.
- Transiciones rápidas y sobrias (`120–160 ms ease`) únicamente en estados de hover, foco y teclas pulsadas.
- Soporte explícito de `@media (prefers-reduced-motion: reduce)` desactivando animaciones no esenciales.
- **Cero parallax, cero vídeo de fondo, cero animaciones decorativas continuas.**

---

## Voice & Content Strategy

- Español claro, calmado y directo pensado para principiantes adultos y jóvenes.
- **Agnóstico del navegador:** el texto de permisos, HTTPS y modo compatible de micrófono dice «tu navegador» salvo cuando se detecta explícitamente Safari real.
- Separación clara y sin contradicción entre **Arreglo** (`Arreglo: Principiante` / `Intermedio` / `Experto`, siempre `Principiante` por defecto) y naturaleza base de la obra (`Obra de iniciación` / `Melodía intermedia`).
- Cuando una obra no se ha iniciado (`0 %`), el estado se muestra como **«Sin empezar»** sin barra pre-rellenada.

---

## Components

1. **Logotipo (`#logoPianoSvg`):** SVG geométrico inline (tecla + nota musical) con colores planos, sin degradados.
2. **Portadas de notación real (`generarPortadaNotacionSvg`):** SVG generado desde los 1–2 primeros compases reales de la obra (pentagrama, barra divisoria, cabezas rellenas/huecas, puntillos, plicas, barras de corchea/corchetes, sostenidos `♯`, líneas adicionales), recortando a 1 compás completo si 2 no caben limpios. Cero polilíneas.
3. **Tarjeta protagonista «Seguir practicando»:** degradado cálido sutil, portada de notación real, título completo, compositor, nivel, dificultad, compás actual y pastilla blanca «Continuar».
4. **Tarjetas de biblioteca:** 100 % clicables, sin selector de nivel embebido ni pastillas decorativas, con portada de notación real, título completo, compositor, nivel, compases, duración, dificultad y progreso real.
5. **Partitura adaptable:** Grand Staff compacto en `Ambas`, pentagrama único colapsado en `Derecha` (solo Sol) o `Izquierda` (solo Fa).
6. **Franja central de atril:** lectura instantánea de nota actual, dedo, duración, compás, siguiente nota y aviso anticipado de desplazamiento de mano.
7. **Teclado de 88 teclas + Zoom/Minimapa:** octavas no usadas atenuadas, corchete `Zona de esta obra`, siluetas completas de manos y pastillas grandes de dedo `1–5` siempre visibles en pausa, `Escuchar` y `Practicar`.
8. **Panel unificado de Micrófono y Calibración:** accesible desde el indicador de micrófono en cabecera; exige micrófono activo antes de lanzar la calibración de 3 pasos.
9. **Accesibilidad y sistema:** `focus-visible` de alto contraste, `aria-label` descriptivos en controles, `role="status"` / `aria-live="polite"` en avisos y Wake Lock durante la práctica.

---

## Do's and Don'ts

### Do's
- **SÍ** usa la fuente sans del sistema en absolutamente toda la aplicación.
- **SÍ** reserva `#2BA89C` exclusivamente para mano derecha y `#DF7B2A` exclusivamente para mano izquierda.
- **SÍ** genera cada portada de biblioteca desde las notas musicales reales de la obra (1–2 compases completos sin cortar notas).
- **SÍ** colapsa el pentagrama inactivo cuando el usuario practica solo mano derecha o solo mano izquierda.
- **SÍ** mantén las siluetas de manos y pastillas de dedo visibles en pausa, `Escuchar` y `Practicar` (`opacity: 0.78` en práctica) y usa iconos SVG reconocibles en controles principales.
- **SÍ** mantén intacta la lógica continua de «Escuchar melodía».
- **SÍ** etiqueta claramente `Nivel` y `Dificultad` como datos distintos y muestra `Sin empezar` al `0 %`.
- **SÍ** garantiza contraste WCAG AA (`>= 4.5:1`) en todo texto y `focus-visible` claro.

### Don'ts
- **NO** uses fuentes `serif` (como `Georgia` o `Palatino`) en ninguna regla CSS ni SVG de interfaz.
- **NO** dibujes polilíneas ni gráficas bursátiles en las portadas de obras.
- **NO** uses `backdrop-filter: blur`, parallax, imágenes externas/stock ni vídeo.
- **NO** añadas pastillas decorativas en metadatos, iconos de texto/emojis ni `text-transform: uppercase` por sistema.
- **NO** coloques un botón suelto de «Calibrar» en la barra superior de la biblioteca ni una pastilla `.leyenda-musical-discreta` flotando sobre la partitura.
- **NO** menciones «Safari» en avisos de error si el navegador del usuario no es Safari.
- **NO** muestres un botón `▶` encima del teclado ni recortes etiquetas (`Do4`, dedos) en los bordes del teclado.

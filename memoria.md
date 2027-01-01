# Memoria del Proyecto — Piano Paso a Paso

## 1. Objetivo
Construir una webapp personal, 100 % gratuita, privada y en español (notas `Do, Re, Mi, Fa, Sol, La, Si`) para aprender y practicar piano real escuchando con el micrófono del móvil (iPhone a 30–60 cm) o en el ordenador, con modelo musical rítmico real desde el primer día y arquitectura evolutiva en 3 fases.

## 2. Equipo de trabajo
- **Coordinador:** Planifica fases, revisa riesgos técnicos, coordina entregas y mantiene este documento.
- **Constructor:** Escribe y ajusta el código en pasos pequeños y verificables ([DESIGN.md](file:///Users/ruben/Desktop/PROYECTO%20PIANO/DESIGN.md), [index.html](file:///Users/ruben/Desktop/PROYECTO%20PIANO/index.html), [reglas_arreglos.md](file:///Users/ruben/Desktop/PROYECTO%20PIANO/reglas_arreglos.md), [validador_musical.js](file:///Users/ruben/Desktop/PROYECTO%20PIANO/validador_musical.js), [abrir_en_iphone.py](file:///Users/ruben/Desktop/PROYECTO%20PIANO/abrir_en_iphone.py), [verificar_fase1.js](file:///Users/ruben/Desktop/PROYECTO%20PIANO/verificar_fase1.js), [verificar_fase2.js](file:///Users/ruben/Desktop/PROYECTO%20PIANO/verificar_fase2.js)).
- **Checker:** Audita cada entrega contra los criterios de «Terminado significa» con pruebas adversarias (puntuación mínima 4/5 para aprobar; máximo 2 rondas automáticas por entrega).

## 3. Decisiones técnicas y de diseño
### Fase 1 (Aprobada 5/5 y validada por el usuario con su piano real)
1. **Una sola página 100 % autocontenida ([index.html](file:///Users/ruben/Desktop/PROYECTO%20PIANO/index.html)):** Cero librerías externas, cero CDNs, cero APIs de pago ni envío de audio fuera del dispositivo.
2. **Modelo musical real:** Eventos con `tipo`, `notas` (array MIDI), `tiempos` reales (`0.25` a `4`), `figura`, `mano`, `dedo`/`dedos` y `secciones`. Segundos dinámicos `(tiempos * 60) / bpm`.
3. **Detección monofónica YIN (`fftSize = 4096`):** Resuelve notas graves (`Sol2`, `La2`) con armónicos dominantes, prioridad honesta en Modo Espera, histéresis de decaimiento sin poner barra a cero y rearme en notas repetidas.
4. **Compatibilidad Safari iOS:** Fallback `{ audio: true }`, `navigator.audioSession`, recuperación de `AudioContext` `suspended`/`interrupted`, `Wake Lock`, `obtenerLocalStorageSeguro()` y servidor HTTPS local [abrir_en_iphone.py](file:///Users/ruben/Desktop/PROYECTO%20PIANO/abrir_en_iphone.py).

### Fase 2 — Bloque 1 (Aprobado 4/5: Interfaz estilo flowkey + 3 niveles + Partitura limpia + Scrubbing real)
5. **Rediseño sobrio en 2 pantallas (cero «AI slop»):**
   - `#vista-biblioteca`: diseño editorial claro (`#F6F6F4`) con repertorio de las 6 canciones, selector de 3 niveles por obra (`Principiante`, `Intermedio`, `Experto`), progreso guardado y modales aparte para calibración y ajustes de micrófono.
   - `#vista-practica` (`100dvh`, 50 % piano / 50 % partitura): en **Pausa** muestra `←`, `⏮` (volver al inicio), píldora `Título · Nivel ▾`, botón circular naranja `▶` central y 4 iconos con popovers blancos (**Bucle**, **Modo/Velocidad `50 %/75 %/100 %` + BPM**, **Elige una mano** con acompañamiento opcional, **Ajustes**); al pulsar **`▶`** se ocultan los menús y queda solo pausa discreta `❚❚` + 6 barritas de micrófono, nombres de nota sobre cada tecla activa y check verde `✓` al acertar.
6. **18 arreglos propios (6 canciones × 3 niveles) con armonía auténtica en mano izquierda:**
   - **Principiante:** melodía clara + bajos armónicamente fieles y primeras díadas de 2 notas en cadencias (ej. *Himno de la Alegría* en Do mayor con `Do3`, `Sol2`, díadas `Sol2+Re3` en c.4 y `Do3+Sol3` en c.8).
   - **Intermedio:** secciones ampliadas (ej. sección B de *Himno de la Alegría*, arpegios `La2–Mi3–La3` de *Para Elisa*, vals en *Cumpleaños feliz*) con díadas armónicas de 2 notas.
   - **Experto:** versiones completas con tríadas/arpegios en izquierda y pasajes más fluidos en derecha.
7. **Piano de 88 teclas + Manos SVG multi-dedo + `Shift + clic` en Mac:** Turquesa `#1E9E89` (derecha) y naranja `#E8891E` (izquierda); manos SVG posicionan todos los dedos activos en acordes de 2–3 notas con **0 px de desfase** en iPhone vertical y horizontal; en Mac, `Shift + clic` permite probar acordes con un solo ratón y `Espacio` / `←` / `→` controlan pausa y navegación.
8. **Partitura blanca Grand Staff SVG grande, limpia y desplazamiento continuo 60 fps + Scrubbing real:**
   - Base `ALTO_BASE_PARTITURA = 248`, escalado dinámico `150..370 px` compartido 1:1 entre Claves y Pentagrama (aprovecha bien la pantalla del Mac sin recortarse en iPhone).
   - Grabado editorial con **beaming real** en corcheas/semicorcheas (`129` barras verificadas sin errores), acordes sobre plica común, **espaciado proporcional a la duración real** (`pxPorTiempo = 80`: corchea `40 px`, negra `80 px`, blanca `160 px`, redonda `320 px`) y **nombre de la nota en español debajo de cada nota/acorde** (persistido en `localStorage`).
   - **Desplazamiento continuo 60 fps:** en **Modo Escucha** sincronizado continuamente con `AudioContext.currentTime` (incluyendo cambios en vivo de BPM y de rango de bucle sin re-ataques falsos); en **Modo Espera** avanza de `0` a `1` en tiempo real mientras mantienes la duración de cada nota o silencio (`1903/1903` transiciones sin discontinuidad en los 18 arreglos × 3 modos), con suavizado exponencial en saltos y seguimiento 1:1 al arrastrar.
   - **Scrubbing real:** arrastrar el pentagrama hacia atrás/adelante mueve en vivo `motor.irAEvento` al paso bajo el cursor y conserva esa posición al soltar y al reanudar `▶`.
9. **Despliegue continuo gratuito (GitHub + Netlify):** Repositorio local conectado a `https://github.com/rubengonzalezz/Piano.git` con [.gitignore](file:///Users/ruben/Desktop/PROYECTO%20PIANO/.gitignore) (excluyendo `.cert_local/`). Netlify despliega automáticamente `index.html` con HTTPS real en ~15 s tras cada `git push origin main` (GitHub Pages quedó atascado en cola *Queued*).

### Plan de 5 Bloques — Bloque 1 + 3 ajustes previos y Bloque 2: Diseño A «Sala de práctica nocturna» (Aprobado 5/5)
10. **Reglas de arreglo documentadas ([reglas_arreglos.md](file:///Users/ruben/Desktop/PROYECTO%20PIANO/reglas_arreglos.md)) y aplicadas a las 6 obras × 3 niveles (18 arreglos):**
    - *Principiante:* melodía intacta; mano izquierda con 1 nota por compás siguiendo armonía real (única excepción: cadencia final `V→I` documentada, ej. `Sol2→Do3` en c.8 del Himno); posición de 5 dedos siempre que sea posible, y **detección algorítmica de desplazamientos (`detectarDesplazamientosCincoDedos` → `DESPLAZAMIENTO_MANO_SIN_MARCAR`)** exigiendo `cambiosPosicion` estructurados (`compas`, `tiempoInicio`, `mano`, `notaDestinoMidi`, `rangoNuevo`, `mensaje`) con aviso anticipado (1–2 pasos antes) y resaltado de la nueva zona en el teclado-mapa.
    - *Intermedio:* quintas o acordes sencillos de 2 notas en blancas (o vals anatómico en `3/4` sin terceras `[5,1]`).
    - *Experto:* tríadas completas (`5-3-1`) y arpegios tocables (`5-2-1`, `5-1-3-1` Alberti).
    - *Correcciones clave:* *Himno de la Alegría (Principiante)* exactamente `Do, Sol, Do, Sol / Do, Sol, Do, Sol→Do` en 5 dedos `Sol2(5)–Re3(1)`; *Estrellita* en `2/4` real; *Cumpleaños feliz* y *Para Elisa* con anacrusa de `1t` en compás `0` + barra de compás `1` al inicio del compás 1 real + último compás compensado de `2t`; *Canon* en 9 compases; líneas adicionales verificadas y silencios vectoriales caligráficos auténticos.
11. **Validador musical automático ([validador_musical.js](file:///Users/ruben/Desktop/PROYECTO%20PIANO/validador_musical.js) + `PianoCore.validarObraMusical` / `prepararObraEnCuarentena`):**
    - Bloquea la publicación en cuarentena si falla cualquier regla: suma exacta de compases/anacrusa, tonalidad y alteraciones permitidas, líneas adicionales, coherencia armónica entre frases repetidas, cierre en tónica, digitación anatómica, desplazamientos de mano en Principiante sin marcar (`DESPLAZAMIENTO_MANO_SIN_MARCAR`) y procedencia/licencia libre obligatoria (bloquea marcas propietarias como `flowkey`). **9/9 pruebas doradas negativas bloqueadas.**
12. **Bloque 2 rehecho — Sistema de diseño [DESIGN.md](file:///Users/ruben/Desktop/PROYECTO%20PIANO/DESIGN.md) y «Sala de práctica nocturna» minimalista tipo Apple Music en cálido ([index.html](file:///Users/ruben/Desktop/PROYECTO%20PIANO/index.html)):**
    - **Sistema formal `DESIGN.md`:** fondo marrón casi negro `#12100E`, superficie `#1B1815`, texto marfil `#F5EFE6`, atenuado `#968C7F` (`>= 4,8:1`), `#2BA89C` exclusivo mano derecha y `#DF7B2A` exclusivo mano izquierda; **sans limpia en toda la app (cero `serif`)**, cero `backdrop-filter`, cero parallax, cero `text-transform: uppercase`, cero pastillas decorativas y cero fotos de stock.
    - **Portadas con notación musical real (`generarPortadaNotacionSvg`):** eliminadas las polilíneas; cada portada dibuja automáticamente los 1–2 primeros compases completos desde los datos musicales de la obra (pentagrama tenue, cabezas negras/blancas según duración real, puntillos, plicas, barras de corchea, sostenidos `♯` y líneas adicionales, recortando siempre por compás completo).
    - **Menú inicial minimalista cálido (`#vista-biblioteca`):** barra superior limpia (nombre/logo izquierda; estado micrófono clicable y minutos reales hoy a la derecha, sin botón suelto de Calibrar); título grande «Seguir practicando» + tarjeta protagonista ancha con degradado cálido y botón «Continuar» en pastilla blanca (`#F5EFE6`); debajo rejilla 3/2/1 columnas con `Dificultad` y `Nivel` separados y etiquetados (todas arrancan en `Principiante`), y `Sin empezar` al `0 %`.
    - **Proporciones de práctica verificadas en Chrome real `844×390`:** cabecera `38 px` (`9,7 %`) sin títulos truncados; partitura **`154 px` (`39,5 %`)** con **colapso real del pentagrama inactivo** al practicar una sola mano, `5–6` compases visibles, clamping `0 px` de hueco al inicio y sin 70 % vacío al final, y eliminación de `.leyenda-musical-discreta`; **franja central `34 px` (`8,7 %`)** con nota actual, dedo, duración, compás, siguiente nota y aviso de desplazamiento; **teclado-mapa abajo `152 px` (`39,0 %`)** con 88 teclas atenuadas, corchete «Zona de esta obra», carril `33 px` sin recortes en `Do3`/`Do4`, modo Zoom con minimapa centrado inmediatamente, siluetas solo en pausa y pastillas grandes con contraste WCAG AA+ (`6,49:1` / `6,33:1`).
    - **Ajustes cerrados:** digitaciones corregidas en *Estrellita* y *Canon* Principiante, sensibilidad defecto `55 %` (calibración `[30, 85]`), mensajes de micrófono agnósticos del navegador (sin mencionar Safari fuera de Safari), minutos reales hoy y antirrebote rápido en notas repetidas (`65 ms` / `1,35×`). Demo de escucha continua intacta.

## 4. Limitaciones conocidas (honestidad técnica)
- **Despliegue en iPhone resuelto vía Netlify + GitHub (100 % gratuito):** Al quedar atascada la cola de GitHub Pages en *Queued*, el usuario conectó su repositorio `Piano` a Netlify y ya accede sin avisos HTTPS desde el iPhone.
- **Acústica real con acordes por micrófono (medido a 48 kHz con inarmonicidad de piano):**
  - **1 nota (YIN):** probado ya por el usuario con su piano real con buena respuesta.
  - **2 notas simultáneas:** **99,7 % (359/360)** equilibrado, **100 % (360/360)** desbalanceado, **0 %** falsos positivos.
  - **3 notas simultáneas:** **90,0 % (162/180)** equilibrado, **87,2 % (157/180)** desbalanceado, **0 %** FP mano sola / ±1 semitono (2,8 % FP si falta 1 de 3 notas).
  - **4–5 notas simultáneas (nivel Experto / acorde final de Para Elisa Intermedio):** baja a **67,8 %** (4 notas) y **33,3 %** (5 notas) cuando hay duplicaciones de octava (`La2+Mi3+La3+La4`), por suma de techos armónicos; se ajustará antes de usar Experto con micrófono.

## 5. Errores detectados y cómo se resolvieron
- **Fase 1 (Checker 3/5 → 5/5):** Corregidos `localStorage` `SecurityError`, corte de voces largas al detener, rearme táctil con micro encendido, carrera asíncrona `pointerup` y guard `abriendoMicro`.
- **Fase 2 — Bloque 1, Ronda 1–2 (Checker 2/5 → 3/5):** Resueltos Goertzel 48 kHz, persistencia DOM de tiradores, escala compartida Claves↔Pentagrama y scroll de popovers.
- **Fase 2 — Bloque 1, Pulido visual + 3 niveles (Checker 4/5):**
  1. *Manos SVG desalineadas en iPhone vertical (`390 px`):* Corregido dividiendo entre `geomReferenciaUnitaria88.anchoBlanca` y bajando clamp mínimo a `320 px` → **0 px de desfase** en los 18 arreglos.
  2. *Salto en cascada al arrastrar `#tiradorBucleIzq`:* Resuelto con delta estable desde `pointerdown` (`xBaseSvg + dx / esc`) + `touch-action: none` y `pointercancel` → **0 saltos en cascada**.
  3. *Pentagrama inmóvil al arrastrar atrás:* Conectado el arrastre directamente a `motor.irAEvento(mejorIdx)` en vivo y al soltar.

- **Fase 2 — Bloque 1, Desplazamiento continuo 60 fps (Checker 3/5 → 5/5):**
  1. *Salto discreto nota a nota en Modo Escucha y Modo Espera:* Reemplazado por cronograma continuo en `AudioContext.currentTime` (`calcularXContinuoPartitura`, `pxPorTiempo = 80`) y avance continuo `0 → 1` durante el aguante sin `transition` CSS compitiendo con `rAF`.
  2. *Cambio de bucle / BPM en vuelta >= 1 durante Modo Escucha (Ronda 1 → 3/5):* Añadida `firmaBucleDemo` y reinicio seguro de `ultimaVuelta = 0` en `actualizarTickDemoContinua()` → verificado **5/5** sin re-ataques ni voces colgadas.
  3. *Detalles menores previos cerrados:* `mostrarNombresPartitura` persistido en `localStorage`, **0** choques verticales `yDedo` en los 18 arreglos y `liberarTeclasAncladas()` al navegar.

- **Plan de 5 Bloques — Bloque 1, Corrección musical y validador (Checker 3/5 → 5/5):**
  1. *Errores musicales previos:* Corregidos c.6 y cierre del *Himno Principiante*, compensación de anacrusa en *Cumpleaños feliz* y *Para Elisa*, digitaciones con dedo repetido en grado conjunto (*Estrellita* P/I/E e *Himno* I/E c.11–12), y silencios vectoriales caligráficos.
  2. *Brechas del validador detectadas por el Checker en Ronda 1 (3/5 → 5/5):* Añadidas validación real de escala/tonalidad (`ALTERACION_FUERA_DE_TONALIDAD`) y bloqueo estricto contra menciones propietarias (`PROCEDENCIA_O_LICENCIA_PROPIETARIA`) con 8/8 pruebas doradas negativas.

- **Plan de 5 Bloques — Bloque 2, «Sala de práctica nocturna» + 3 ajustes previos (Checker 3/5 → 5/5):**
  1. *Flujo `Escuchar → ❚❚ Pausa → ▶ Practicar` (Ronda 1 → 3/5):* `btnPlayPractica` no restablecía `modoPractica = 'espera'`, relanzando la demo. Corregido forzando `modoPractica = 'espera'` antes de `iniciarPractica()`.
  2. *Recorte de cabecera en iPhone horizontal `844×390` con notch/safe-area (Ronda 1 → 3/5):* Compactada `.barra-piano-top` en `@media (max-height: 440px)` (`<= 720 px` con etiqueta concisa `Ambas/Derecha/Izquierda`) + `overflow-x: auto` de respaldo → verificado **5/5**.

- **Plan de 5 Bloques — Bloque 2 rehecho con `DESIGN.md` + Chrome real `844×390` (Checker 3/5 → 5/5):**
  1. *Contraste WCAG AA en pastillas de dedo y texto atenuado (Ronda 1 → 3/5):* `#FFFFFF` sobre `#2BA89C`/`#DF7B2A` daba `2,92:1`/`3,00:1`. Corregido a `#12100E` (`6,49:1` / `6,33:1`) y `--marfil-tenue` subido a `#968C7F` (`>= 4,8:1`).
  2. *Título truncado `Hi...` en cabecera `844×390` (Ronda 1):* Subido `.btn-nivel-top` de `132px` a `245px` → título completo visible en una línea.
  3. *Hueco blanco en c.1 y 70 % vacío en c.8 (Ronda 1):* Añadido clamping `[minDesp, 0]` y cursor dinámico sincronizado `xContinuoSvg * esc + xPartituraVisual`.
  4. *Modo Zoom + minimapa desfasado en `Do4` (Ronda 1):* Centrado síncrono con `geomPiano88.anchoTotal` y actualización inmediata del minimapa → **5/5 verificado visualmente en Chrome**.

- **Plan de 5 Bloques — Bloque 2, corrección de 14 regresiones y ajustes (Checker 4/5 + pulido final en franja central, `20/20` en `verificar_fase2.js`):**
  1. *Sostenidos vectoriales (`<g class="sostenido-svg">`):* nítidos del tamaño de la cabeza y alineados en *Para Elisa* (partitura + portada), también en compases pasados y dentro del bucle.
  2. *Siluetas completas de mano en pausa:* restauradas con palma + muñeca + 5 dedos dentro del teclado (ambas manos y una mano); solo pastillas AA+ al practicar sin tapar `Do1..Do8`.
  3. *Mini menús siempre accesibles:* visibles y operativos al toque durante `Practicar` y `Escuchar` (cambio de mano sin pausar) con cierre automático del popover al elegir opción.
  4. *`Escuchar` / `Pausa` / `Detener` predecible y sin falsos minutos:* `Pausa` conserva posición exacta (también en bucle), `Detener` vuelve al inicio del bucle/obra, y la demo nunca suma `minutosHoy` ni progreso.
  5. *Banda ancha translúcida (`24 px`), llenado de partitura a una mano, franja central grande (`43 px`) y etiquetas dinámicas sin colisión:* 0 colisiones de nombres de nota en los 54 layouts (incluidos `Sol3` en *Cumpleaños feliz*, `Do4`, `Sol2`, `Fa2`), menú a ancho completo y copia `Arreglo` sin contradicción.

- **Plan de 5 Bloques — Bloque 2, blindaje funcional Safari, manos siempre visibles e iconos (Checker 3/5 → 5/5, `21/21` en `verificar_fase2.js`):**
  1. *Manos siempre visibles + remontaje limpio:* eliminada la regla que ocultaba `#capaManosSvg` al practicar/escuchar (ahora permanecen visibles en reposo, `Escuchar` y `Practicar` con `opacity: 0.78` en reproducción) e inmunes a `window.resize` espurio al abrir `<select>` en `#popover-bucle` en iOS Safari.
  2. *Limpieza integral de estado entre obras (`limpiarEstadoTransitorioPractica`):* al cambiar Obra A → Obra B se reinician modo, popovers, modales, timers, audio, micrófono, `xPartituraVisual = null` y mano (`'ambas'`); progreso estrictamente por `pasosCompletadosTocando` (entrar/escuchar/bucle mantiene `0 % Sin empezar`).
  3. *Higiene táctil Safari iOS:* cierre de popovers por `pointerdown` en fase de captura (funciona al primer toque en partitura/teclas/fondo en iOS), `touch-action: manipulation` en controles y 100 % de `:hover` envueltos en `@media (hover: hover) and (pointer: fine)`.
  4. *Iconos SVG en todos los controles + cabecera `844/844 px`:* iconos reconocibles de mano izquierda (`#DF7B2A`), derecha (`#2BA89C`), ambas y resto de controles; `Ajustes` 100 % dentro de `844 px`; dedos bold coloreados vs compases en cursiva gris; cambio de mano continuo sin reiniciar durante `Escuchar`; y banda inferior protectora de `22 px` bajo el teclado.

## 6. Estado actual y qué fase toca
- **Fase 1:** Completa (`18/18` tests, 0 regresiones).
- **Bloque 1 (Corrección musical y validador):** Aprobado sin regresiones (**5/5**, `6/6` obras / `18/18` arreglos, `9/9` doradas negativas).
- **Bloque 2 (estabilidad Safari, manos siempre visibles, iconos y progreso real):** Aprobado por el Checker en Chrome real `844×390` + auditoría WebKit (**5/5**, `21/21` en `verificar_fase2.js`) y subido a GitHub → Netlify. Nota honesta: `safaridriver` (Safari 18.6) en este Mac requiere activar *«Permitir automatización remota»* en Safari → Desarrollo para automatización directa; falta la confirmación final en Safari real del usuario.
- **Siguiente paso:** Esperar la prueba del usuario en **Safari móvil horizontal** (secuencia de 2 obras seguidas) y su aprobación antes de iniciar el **Bloque 3**.

### Auditoría de procedencia musical y 11 correcciones previas al Bloque 4 (Aprobado Checker Chrome `844×390`: **5/5**)
- **Procedencia auditada y documentada en [procedencia_musical.md](file:///Users/ruben/Desktop/PROYECTO%20PIANO/procedencia_musical.md):**
  - `cinco-dedos` rehecha sobre *J'ai du bon tabac* (tradicional francés, *La Clé du Caveau*, 1811, DP).
  - `estrellita` Intermedio rehecha con melodía original de Mozart K. 265 + bajo contrapuntístico original en A1 y Alberti en B/A2.
  - `cumpleanos` (Hill, 1893, DP) subida a `Sol4–Sol5` (cero solapamiento con mano izquierda `Fa2–Sol3`).
  - `para-elisa` (Beethoven WoO 59, DP) con compás final completo `3t` (`compasFinalCompleto: true`) y enlace `Mi4(1)–Mi5(5)` sin `5→5` sin aviso.
  - `canon-pachelbel` Principiante rehecha con tema reconocible de Violín I (PWC 37, DP) y bajo ostinato en blancas cambiando a mitad de compás (Intermedio/Experto: variaciones didácticas propias CC0-1.0 sobre el mismo ostinato).
  - `himno-alegria` (Beethoven Op. 125, DP) intacta en Re mayor (`Fa#`, `Do#`) con edición Breitkopf & Härtel (1864) documentada.
- **Correcciones funcionales y visuales en [index.html](file:///Users/ruben/Desktop/PROYECTO%20PIANO/index.html):**
  1. Mano dibujada respetando tonalidad/armadura (incluidas negras), sin duplicar texto en dedo activo cuando hay `.pastilla-dedo` (`dx = 0,04 px` sobre `Do#3`), ocultando dedos inactivos en arpegios (`esArpegioEnCompas`).
  2. Ventana de acorde persistente **900 ms** desde la 1.ª nota correcta aunque se suelte, con estado visual `Re3 ✓ · falta Fa#4` prioritario en franja y teclas (`.acorde-confirmada` / `.acorde-falta`).
  3. Portadas fieles con **Clave de Sol vectorial** (`.clave-sol-portada`), armadura y 100 % de cabezas de compases 1–2 sin muestrear ni saltar.
  4. Partitura paginada por **compases completos** (`clipPath` local sin recortar compases ni números a la derecha) y popovers anclados en el lado opuesto al cursor (`overlap: false`).
  5. Guía previa de **3 pantallas** (`1 · Posición`, `2 · Micrófono`, `3 · Aguante y acordes`) verificada sin recortes en `844×390`.
  6. Estado limpio: `bpmPorNivel` por nivel sin herencia; tarjetas de biblioteca abren nivel por defecto (`Principiante` / `Etapa 1`), compás 1 y tempo recomendado; «Seguir practicando» retoma posición y nivel.
  7. Feedback de soltar pronto con tiempo concreto: `Soltaste pronto · aguanta ~X,X s`.
- **Suites en verde:** `validador_musical.js` (`6/6` obras, `15/15` arreglos, `12/12` doradas), `verificar_fase1.js` (`18/18`), `verificar_fase2.js` (`26/26`, incluidas `F2.19`–`F2.23`). Checker en Chrome real `844×390` **5/5** (Ronda 2).

### Ajustes antes del Bloque 4 + cambio a Cloudflare (Aprobado Checker Chrome `844×390`: **5/5**)
- **Alojamiento actualizado:** publicación automática en **Cloudflare** (`piano.rubengonzalezruizgnz.workers.dev`) con cada `push` a `main`; Netlify queda desactivado.
- **9 ajustes completados (portadas sin tocar):**
  1. **Teclado grande en móvil horizontal:** zoom real `calcularAnchoZoomPiano88` a `15–18` blancas a todo ancho (`46,9 px` en `844 px`), minimapa fino de `11 px`, seguimiento automático de mano y reparto `38 %` partitura / `46,6 %` teclado (`27 %` / `57,6 %` en una sola mano colapsando pentagrama inactivo).
  2. **Sostenido de cortesía (`Recordatorio ♯`):** pequeño y discreto en la 1.ª alterada de armadura por compás, activado por defecto en Principiante (`OFF` en Intermedio/Experto), conservando armadura y etiquetas `Fa#4`.
  3. **Instalable sin barra de Safari (PWA):** [manifest.webmanifest](file:///Users/ruben/Desktop/PROYECTO%20PIANO/manifest.webmanifest) (`standalone`, `landscape`, `#12100E`), [icon-192.png](file:///Users/ruben/Desktop/PROYECTO%20PIANO/icon-192.png), [icon-512.png](file:///Users/ruben/Desktop/PROYECTO%20PIANO/icon-512.png), metas Apple, `viewport-fit=cover` con zonas seguras e instrucciones de «Añadir a pantalla de inicio» en la guía previa.
  4. **Partitura continua sin saltos:** eliminada paginación y `clipPath`; desplazamiento suave anclado al `37 %` del ancho con `>= 2` compases de anticipación y máscara opaca `.mascara-claves-opaca` en claves y armadura.
  5. **Parcial de acorde persistente:** `Re3 ✓ · falta Fa#4` no caduca tras `900 ms` (`ACORDE_PARCIAL_PERSISTENTE = true`); solo se limpia al completar el acorde o cambiar de paso.
  6. **Procedencia visible dentro de la obra:** barra compacta `#barraProcedenciaObra` bajo el pentagrama y detalle completo `#bloqueProcedenciaNivel` en el selector de nivel.
  7. **Para Elisa en `3/8`:** compás original `3/8` (anacrusa `0,5t`, compás final `1,5t`) en los 3 niveles y etiquetas de nota con octava exacta (`Mi5`, `Re#5`, `Fa#4`, `La2`) en partitura y teclas.
  8. **Controles limpios en `844×390`:** ocultado botón de pausa duplicado durante `Escuchar` (`data-escuchando="1"`), fallback del reloj demo a `performance.now()` si `AudioContext` no está en `running`, y `#popover-ajustes` acotado dentro de `844 px` (`right: 836`).
  9. **Suites y Checker en verde:** `validador_musical.js` (`6/6` obras, `15/15` arreglos, `12/12` doradas), `verificar_fase1.js` (`18/18`), `verificar_fase2.js` (`30/30`, incluidas `F2.24`–`F2.27`). Checker en Chrome real `844×390`: **5/5**.

### Pantalla completa 50/50 móvil horizontal + Bloque 4 · Progreso y estado (Aprobado Checker Chrome `874×402` y `852×393`: **5/5**)
- **Pantalla completa móvil horizontal (`@media (max-height: 460px)` — iPhone 17 `874×402`, iPhone 15 `852×393`, `844×390`):**
  1. Cero franja negra inferior (`pianoBottomGapPx: 0`) y reparto exacto **50 % partitura / 50 % teclado** (`42 % / 58 %` con una sola mano).
  2. Sin cabecera, sin banda de texto, sin fila de procedencia y sin minimapa permanentes; todo pasa a `#overlayPausaMovil` (se abre al pausar o tocar partitura/teclado y desaparece al reanudar) con iconos, `▶ Reproducir` grande, datos de nota/dedo/compás/siguiente y procedencia en 1 línea.
  3. Chip flotante discreto `#chipFlotantePractica` para avisos en vivo (parcial de acorde, error, soltar pronto, desplazamiento) sin consumir alto fijo.
  4. Teclado a ancho completo (`51,4 px` en `874×402`, `50,1 px` en `852×393`) sin laterales oscurecidos en modo Zoom (`opacity: 1`); `Mapa 88` opcional en el overlay.
  5. Sostenido de cortesía delante de **cada** nota alterada de armadura (`9/9` `Fa#4` en *Himno* Principiante, tamaño `7,4`, separación extra `minDx = 31–35 px` sin rozar la nota anterior).
  6. Obras cortas estiradas suavemente para llenar el ancho visible sin crema vacía a la derecha.
  7. Panel `#popover-ajustes` con altura máxima de pantalla y `overflow-y: auto` (`top: 6`, `bottom: 350`, `fits: true` en `393` y `402`).
- **Bloque 4 · Progreso y estado:**
  8. Progreso por **compases realmente tocados** independiente por nivel (`progresoPorNivel`, `calcularProgresoCompasesNivel`), sin contar demo ni saltos; «Seguir practicando» coherente con compás y nivel.
  9. Bucle de 1 compás (`#btnRepetirCompasActual` / `#ovBtnRepetirCompas`) sin estirar la partitura y restauración limpia al desactivar.
  10. Modal `#modalConfirmarNivel` al cambiar de nivel a mitad (opción de usar tempo del nivel o mantener tempo actual) + suelo real `20 BPM` (`50 %` de *Para Elisa* `42 BPM` = `21 BPM`).
  11. Demo pausada explícita (`Reanudar demo`, `Detener`, compás y nota exacta en `#ovEstadoDemoPausada`).
  12. Persistencia completa standalone (`CLAVE_STORAGE` v5 + `visibilitychange` + `pagehide`): ajustes, `Recordatorio ♯`, nombres, manos, vista de teclado, `modoManoPorNivel`, nivel, BPM y progreso por nivel.
- **Suites y Checker en verde:** `validador_musical.js` (`6/6`, `15/15`, `12/12`), `verificar_fase1.js` (`18/18`), `verificar_fase2.js` (`33/33`, incluidas `F2.28`–`F2.30`). Checker real en Chrome `874×402` y `852×393`: **5/5**.

## Cierre Bloque 4 + Bloque 5 (Metrónomo y Modo Continuo)
- **Iconos sin texto:** `#barraSuperiorPiano` y `#overlayPausaMovil` con botones solo icono + `aria-label` (micro-etiquetas únicamente para rango del bucle y BPM); barra oculta al practicar/escuchar. Botón de play circular 58×58 px.
- **Procedencia tocable + aviso único de micro:** `#ovBtnProcedencia` / `#btnProcedenciaTop` abren `#modalProcedenciaObra` (sin franja fija); `#avisoMicroUnico` con botón de cierre `×` descartable.
- **Bucle por notas:** `bucle.modo = 'notas' | 'compases'`, selección tocando notas en `#pistaPartituraSvg` (`data-paso-idx`), caja SVG exacta nota-a-nota, restauración de `indiceAntesDeBucle` al desactivar y selectores de compás confirmados con `#btnAplicarBucleCompases`.
- **Fix Safari `Detener` → `Escuchar` con bucle:** `reanudarAudioEnGestoUsuario()` síncrono en el toque, reloj monotónico `performance.now()/1000`, recreación limpia de `demoEstado` y vigilante de 500 ms (`demoWatchdogTimer`).
- **Biblioteca, Espera sin castigo y Sostenido global:** etiqueta de nivel correcta + pills por nivel + «Seguir» en `compasReanudar`; `TOPE_AGUANTE_ESPERA_SEG = 0.18 s` con anillo SVG `#anilloAguanteCursor`; `mostrarRecordatorioSostenido` global (`true` por defecto en Principiante, Intermedio y Experto).
- **Bloque 5:** metrónomo Web Audio (acento tiempo 1, volumen ajustable, cuenta atrás de 1 compás `#overlayCuentaAtras` en práctica y escucha); Modo continuo (`PianoCore.crearEvaluadorContinuo`) con temprana/a tiempo/tarde/fallada, `#modalResumenContinuo` y repaso de compases fallados en bucle por notas empezando por el de más fallos. Corregido `#btnPlayPractica` para no pisar `modoPractica = 'continuo'`.
- **Verificación:** `validador_musical.js` (6/6), `verificar_fase1.js` (18/18), `verificar_fase2.js` (38/38), Chrome Checker en `874×402` y `852×393` (iconos limpios, bucle `c.1 n.1–3`, **10/10** ciclos `Detener`→`Escuchar` en ambas, cuenta atrás visible, resumen continuo + repaso). Portadas intactas.

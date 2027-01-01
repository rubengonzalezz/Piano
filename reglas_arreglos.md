# Reglas de Arreglos Musicales y Validación — Piano en Español

Este documento define las normas estrictas de calidad musical, pedagógica y legal que deben cumplir todas las obras de la biblioteca (las 6 obras actuales con sus niveles idiomáticos reales = 15 arreglos) y cualquier obra futura que se importe en la Fase 3 (por ejemplo desde MusicXML).

---

## 1. Tonalidad original y armadura (sin transporte arbitrario)

- **Obras clásicas en su tonalidad original (`TONALIDAD_TRANSPORTADA`):** toda obra clásica con tonalidad original definida se mantiene en su tonalidad auténtica y **no se transporta a Do mayor**:
  - *Himno de la Alegría* (Beethoven): **Re mayor** (`Fa#`, `Do#` en armadura).
  - *Canon en Re mayor* (Pachelbel): **Re mayor** (`Fa#`, `Do#` en armadura).
  - *Para Elisa* (Beethoven): **La menor** (armadura vacía + alteraciones características `Re#` y `Sol#` declaradas en `alteracionesPermitidas`).
- **Obras tradicionales sin tonalidad fija (`NOTA_TONALIDAD_FALTANTE`):** las obras tradicionales (*Ejercicio de cinco dedos*, *Estrellita*, *Cumpleaños feliz*) deben declarar `tonalidadLibre: true` y `notaTonalidad` explícita (p. ej. `«Obra tradicional sin tonalidad fija; arreglada en Do mayor»`).
- **Armadura coherente (`ARMADURA_INCOHERENTE`):** `tonalidad.alteracionesArmadura` debe coincidir exactamente con la armadura estándar de esa tonalidad y se dibuja vectorialmente en Clave de Sol, Clave de Fa y portadas (suprimiendo sostenidos accidentales redundantes delante de notas ya cubiertas por la armadura).

---

## 2. Niveles idiomáticos reales y número de niveles por obra

**Regla fundamental:** queda **prohibida** la fórmula mecánica de «engordar» la mano izquierda (`1 nota → 2 notas → 3 notas`) sobre la misma melodía y longitud (`PATRON_ENGORDE_1_2_3`). Cada obra declara únicamente los niveles que tienen sentido musical real (`nivelesDisponibles`):

- **Obras con 2 etapas / niveles:**
  - *Ejercicio de cinco dedos:* `Etapa 1 · Posición base` y `Etapa 2 · Independencia` (sin etiqueta «Experto»; añade movimiento contrario, corcheas y patrón Alberti).
  - *Estrellita:* `Principiante` (tema tradicional A–B–A + bajo en blancas) e `Intermedio` (variación mozartiana en corcheas + acompañamiento Alberti en corcheas).
  - *Cumpleaños feliz:* `Principiante` (bajo sencillo en `3/4` con anacrusa compensada) e `Intermedio` (acompañamiento idiomático de vals `3/4` + cierre a dos voces).
- **Obras con 3 niveles reales:**
  - *Himno de la Alegría (Re mayor):* `Principiante` (8 c., 5 dedos, 1 nota/compás), `Intermedio` (16 c., añade sección B + acordes en bloque en Re mayor), `Experto` (16 c., melodía armonizada en terceras/sextas + tríadas en bloque y bajo marchando en sección B).
  - *Para Elisa (La menor):* `Principiante` (8 c., apoyos de bajo), `Intermedio` (8 c., **arpegios idiomáticos de Beethoven en corcheas** `La2–Mi3–La3`, `Mi2–Mi3–Sol#3`), `Experto` (12 c., añade sección B de transición a Do mayor con arpegios completos).
  - *Canon en Re mayor:* `Principiante` (9 c., bajo fundamental auténtico `Re–La–Si–Fa#–Sol–Re–Sol–La→Re` + melodía lírica), `Intermedio` (9 c., puntillos/corcheas + Alberti/arpegios en Re mayor), `Experto` (9 c., variación barroca en corcheas/semicorcheas + arpegios amplios de octava y cierre en tríada).

### Criterios por nivel
- **Principiante:** melodía intacta; puede incluir acordes cómodos de dos notas si la armonía y la digitación lo permiten (sin bloqueo por número fijo de notas). Mano izquierda con **1 evento por compás** (salvo cadencia final auténtica `V → I` o `I → V` documentada en `excepcionesArmonicas`); ventana activa de 5 dedos verificada algorítmicamente (`DESPLAZAMIENTO_MANO_SIN_MARCAR`) con avisos anticipados en `cambiosPosicion`.
- **Intermedio y Experto:** **sin reglas rígidas de número de notas por acorde** (un nivel avanzado puede tener 1 nota por mano con mayor subdivisión, arpegios, independencia o extensión estructural). El validador no exige ningún número de notas por nivel: exige una **diferencia musical real** entre niveles consecutivos (`NIVEL_SIN_DIFERENCIA_REAL`: longitud, densidad rítmica, subdivisión, arpegios/Alberti, armonización melódica o textura de acompañamiento) y bloquea el engorde mecánico `1→2→3` (`PATRON_ENGORDE_1_2_3`).

---

## 3. Compases, anacrusa y sincronización entre manos

1. **Sincronización exacta:** la suma total de tiempos de la mano derecha y de la mano izquierda debe ser idéntica (`|totalDer - totalIzq| < 0,0001`).
2. **Suma exacta por compás:** cada compás completo suma exactamente los tiempos de la indicación de compás (`4/4` = 4t, `3/4` = 3t, `2/4` = 2t), y ningún evento cruza una barra divisoria.
3. **Anacrusa y compensación obligatoria (o compás final completo explícito):** cuando `anacrusaTiempos > 0` (*Cumpleaños feliz*), la anacrusa ocupa el **compás 0** y el **último compás se compensa** (`anacrusaTiempos + duracionUltimoCompas === tiemposPorCompas`), salvo que el arreglo declare explícitamente `compasFinalCompleto: true` (*Para Elisa*), en cuyo caso el último compás suma un compás completo (`tiemposPorCompas`).
4. **Figuras estándar:** duraciones reales reconocidas (`4`, `3`, `2`, `1.5`, `1`, `0.75`, `0.5`, `0.25` tiempos).

---

## 4. Coherencia armónica, tonalidad y cierre en tónica

1. **Coherencia en frases repetidas:** compases completos con idéntica melodía mantienen armonía coherente en la izquierda salvo excepción declarada en `excepcionesArmonicas`.
2. **Cierre en tónica:** salvo `cadenciaFinalIntencionada`, la nota más grave del último evento real de izquierda es la fundamental de la tónica y el último evento de derecha pertenece a la tríada de tónica.
3. **Pertenencia a tonalidad (`ALTERACION_FUERA_DE_TONALIDAD`):** toda nota debe pertenecer a la escala diatónica de `obra.tonalidad` o figurar explícitamente en `alteracionesPermitidas` / `excepcionesArmonicas`.

---

## 5. Digitación pianística plausible

- Tantos dedos (`1`–`5`) como notas simultáneas; sin dedos duplicados en acordes (`DEDO_DUPLICADO_ACORDE`); orden anatómico (izq. decreciente `5 > 3 > 1`, der. creciente `1 < 3 < 5`); prohibidas terceras con `5` y `1` (`TERCERA_CON_DEDOS_5_Y_1`); alcance máximo `<= 14` semitonos por acorde y `<= 8` entre dedos contiguos sin pulgar; saltos `> 14` semitonos solo con cambio de posición documentado.

---

## 6. Grafía musical, procedencia libre y cuarentena (Fase 3)

- **Notación:** 100 % en español (`Do`, `Do#`, `Re`, `Re#`, `Mi`, `Fa`, `Fa#`, `Sol`, `Sol#`, `La`, `La#`, `Si` con octava), líneas adicionales exactas en ambas claves y silencios vectoriales reales.
- **Procedencia y licencia libre obligatorias:** `procedencia` completa y `licencia` libre verificada (`Dominio Público`, `Public Domain`, `CC0`, `CC-BY`, `Creative Commons`), con bloqueo automático anti-marcas propietarias (`PROCEDENCIA_O_LICENCIA_PROPIETARIA`).
- **Cuarentena (Fase 3):** cualquier obra importada pasa por `PianoCore.prepararObraEnCuarentena(obra)` → `PianoCore.validarObraMusical(obra)`; un solo error bloqueante impide su publicación en biblioteca.

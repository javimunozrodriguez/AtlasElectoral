# Atlas electoral municipal (Municipales 2023)

Aplicación web estática (Leaflet + JavaScript modular) con datos reales de Infoelectoral (resultados por mesa) y del INE (secciones censales).

## Ejecutar
```
cd app
python3 -m http.server 8000      # abrir http://localhost:8000
```
Necesita conexión a internet solo para cargar Leaflet (cdnjs) y el mapa base de OpenStreetMap (se puede desactivar con «Mapa base»).

## Estructura
```
index.html, css/app.css
js/calc.js       Participación, porcentajes, agregación (suma votos, nunca %), cortes de escala
js/strength.js   Índice y clasificación de fortaleza (comparaciones con enteros)
js/data.js       Carga de datos (separada de la interfaz)
js/map.js        Leaflet: capas, leyenda, tooltips y popups
js/ui.js         Paneles HTML (resumen, resultados, agrupaciones, agregación, fortaleza, validación)
js/store.js      Agrupaciones del usuario en localStorage (por navegador; candidaturas identificadas por siglas)
js/dhondt.js     Reparto D'Hondt con barrera del 5 %, votos necesarios y simulación (funciones puras)
js/dhondt_view.js  Apartado D'Hondt
js/diagnostico.js       Diagnóstico: cálculos puros (situación, fortalezas y debilidades, implantación, competitividad, síntesis)
js/diagnostico_view.js  Diagnóstico: interfaz (subapartados registrados en SUBS)
js/diag_evolucion.js    Diagnóstico › Evolución: series por convocatoria (reutiliza js/evolucion.js y las tablas de comparabilidad)
js/main.js       Estado y orquestación
config/municipales_2023.json   Posiciones de campos de los .DAT y del shapefile (por elección)
pipeline/build_data.py         Lee DAT + shapefile -> data/ (agrega mesas a secciones, reproyecta, valida)
data/<elección>/{index,validation}.json, res/<prov>.json, geo/<prov>.json
tests/           test_calc, test_real_data, test_dhondt, test_app (extremo a extremo), test_bundle (.mjs); verify_data.py
.nojekyll        evita el procesado Jekyll de GitHub Pages
```

## Cargar o actualizar datos
```
pip install numpy
python3 pipeline/build_data.py --dat <carpeta con los .DAT> --shp <carpeta con el shapefile> \
        --config config/municipales_2023.json --out data
```
Regenera `data/` y `validation.json` (visible en la pestaña Validación). La aplicación no cambia.

**Añadir otra elección:** copia `config/municipales_2023.json`, ajusta `id`, `suffix` y posiciones de campos según el diseño de registro de esa elección y ejecuta el pipeline con otra carpeta `--out`/config; la lista de elecciones (`data/elections.json`) alimenta el selector superior. (Si ejecutas el pipeline para varias elecciones, fusiona sus entradas en `elections.json`.)

## Publicar en GitHub Pages
Sube la carpeta completa (incluida `data/`, ~58 MB) a un repositorio y activa Pages sobre la rama/carpeta raíz. Todas las rutas son relativas, así que funciona también bajo `https://usuario.github.io/repositorio/`. No hay backend: las agrupaciones se guardan en el `localStorage` de cada navegador.

## Novedades (v2)
- **Agrupaciones** (Izquierdas, Derechas, No alineadas): herramienta «Ideología» con casillas por candidatura; sin clasificación previa; una candidatura pertenece a una sola agrupación; modalidades de mapa propias.
- **Participación** = (blancos + nulos + candidaturas) / censo de escrutinio: es la variable por defecto del mapa.
- Se elimina la población de las secciones (el municipio conserva su población de derecho).
- Secciones identificadas como «Distrito XX - Sección XXX» (el CUSEC sigue siendo la clave interna).
- **D'Hondt**: reparto con barrera del 5 % (≥ 5 % de votos válidos, blancos incluidos y nulos excluidos), votos necesarios para un concejal más, simulación y tabla de cocientes. Desempate: más votos; si también empatan, sorteo (se advierte).
- Tras actualizar a esta versión hay que regenerar `data/` (se añade el nombre completo de las candidaturas).

## Organización de la interfaz (v3)
- **Navegación principal (v5):** barra horizontal con **Mapa | Concejales | Análisis**, los tres al mismo nivel. Concejales es el antiguo apartado D'Hondt (misma funcionalidad). Para añadir otra sección principal basta un botón `data-view` en `index.html`, su contenedor y un caso en `setPage()` de `js/main.js`.
- **Menú lateral (solo en Mapa):** Resultados y Resumen (`TABS` en `js/ui.js`).
- **Menú inferior (v4):** franja horizontal independiente bajo el mapa y el menú lateral, a todo el ancho, con **Ideología**, **Fortaleza** y **Suma**. Es persistente: sigue disponible en Resultados, Resumen y Cruce (se oculta solo en Concejales, que no usa el mapa). Pulsar una opción la abre y pone el mapa en esa modalidad; pulsarla de nuevo la cierra. Cada herramienta tiene su explicación didáctica (título o icono ⓘ, `INFO` en `js/ui.js`). La lógica es la misma (`grupos()`, `agregacion()`, `fortaleza()`); solo cambia dónde se monta (`renderTools()` en `js/main.js`).
- **Resultados:** solo la tabla de resultados por candidatura.
- **Validación:** se retira el apartado visible. `validation.json` se sigue generando y cargando porque alimenta los avisos de cada municipio (secciones sin polígono, etc.).

## Análisis (antes «Cruce»; v5)
Dispersión de las secciones del municipio con dos variables a elegir, regresión lineal (pendiente, ordenada, r de Pearson, R²), Spearman ρ y n. Código: `js/cruce.js` (cálculo) y `js/cruce_view.js` (interfaz y SVG).
- **Variables (solo las que existen por sección):** censo electoral (de escrutinio), votantes, participación %, abstención % y n.º, votos válidos, blancos y nulos (n.º o %), y para cada candidatura, para la Suma y para cada grupo de Ideología: votos, % s/ válidos, índice de fortaleza y peso de la sección en el voto municipal. No hay población por sección.
- **Fórmulas:** participación = (cand. + blancos + nulos)/censo; % de voto = votos/válidos de la sección; índice = %sección/%municipio (misma base); peso = votos de la sección/votos del municipio; pendiente = Sxy/Sxx; r = Sxy/√(Sxx·Syy); R² = r²; ρ = Pearson sobre rangos con empates promediados.
- **Ausentes:** una sección sin dato en alguna de las dos variables se descarta (nunca se rellena con 0); se informa del recuento.
- **Filtros:** excluir secciones incompletas (sin censo o sin votos válidos), candidatura ganadora de la sección y agrupación líder (según tu Ideología).

## Concejales ampliado y Fortaleza ampliada (v6)
**Concejales** (`js/dhondt.js`, `js/dhondt_view.js`): resumen del reparto (concejales, candidaturas, barrera, representación, mayoría absoluta = ⌊N/2⌋+1), competitividad (diferencia de votos, de puntos porcentuales y de concejales entre las dos más votadas; candidaturas más cerca de un concejal más; margen para perder el último), coste del siguiente concejal por candidatura, simulador con tramos de cambio, mayorías (combinaciones matemáticas mínimas, no acuerdos políticos) y tabla de cocientes con orden de adjudicación. Todo se obtiene **recalculando el reparto completo** (`votesNeeded`, `votesToLose`, `timeline`), con la barrera del 5 % revisada con el nuevo total de válidos.
**Fortaleza** (`js/territorio.js`, `js/fortaleza_view.js`): un único cálculo (`profile`, `compare`) alimenta tablas y mapa. Indicadores por candidatura, peso de cada sección (votos de la sección ÷ votos de la candidatura), top 5, **HHI = Σ (votos de la sección ÷ votos de la candidatura)²** (referencia: HHI de todos los votos válidos) y comparación entre dos candidaturas o agrupaciones. Las secciones sin votos válidos se excluyen, nunca cuentan como 0 votos. Modos de mapa nuevos: *Peso de la sección* y *Comparación territorial*.

## Identidad visual (v8)
Blanco predominante, rojo corporativo como acento, grises claros y texto oscuro; triángulo rojo **invertido** (▽) en la cabecera y como favicon (geométrico propio, no es el logotipo oficial). Todo el color, los radios, las sombras y la tipografía salen de las variables de `:root` al principio de `css/app.css`: para ajustar el rojo basta cambiar `--red` (y `--red-dark`, `--red-tint`). Tema claro único. Las escalas de color de mapas y gráficos son datos (están en `js/`) y no dependen de esta paleta. El rediseño es solo de presentación: el JavaScript es idéntico a v7 salvo el número de versión.
Comprobación visual y de layout en un Chromium real (requiere `pip install playwright` y un navegador; usa una réplica mínima de Leaflet solo en entornos sin red): `python3 tests/visual/shots.py dist/index.html data capturas/`.

## Pruebas
```
node tests/test_calc.mjs
node tests/test_real_data.mjs
node tests/test_dhondt.mjs      # incluye contraste con el reparto oficial de los 5.272 municipios
node tests/test_territorio.mjs  # HHI, top 5, pesos, comparación\npython3 tests/verify_territorio.py  # contraste independiente con NumPy\nnode tests/test_cruce.mjs       # regresión, Pearson, Spearman, variables, filtros
python3 tests/verify_cruce.py   # contraste independiente con NumPy/SciPy
node tests/test_desplegables.mjs  # desplegables de Análisis (un clic no repinta; foco; ejes independientes)\nnode tests/test_diseno.mjs      # paleta, contraste WCAG AA, triángulo invertido, navegación intacta\nnode tests/test_diagnostico.mjs # Diagnóstico contrastado con cálculos independientes (--todos: todas las candidaturas y convocatorias)
node tests/test_app.mjs         # app real con DOM simulado y subruta tipo GitHub Pages
node tests/test_socioeconomica.mjs  # v20: renta (datos simulados), mapa, selector de año y Cruces
python3 tests/test_renta_pipeline.py # v20: pipeline de renta con tablas simuladas
node tests/test_educacion.mjs [carpeta CSV INE]  # v21: nivel educativo (datos reales; con la carpeta, lectura comparada con los originales)
python3 tests/test_educacion_pipeline.py # v21: pipeline de educación con tablas simuladas
node tests/test_votoeducacion.mjs        # v21: Diagnóstico › Voto y educación (lógica, Síntesis y app con datos reales)
node tests/visual/movil_desbordes.cjs     # v21: Chromium real; sin desplazamiento horizontal a 320–1400 px en todas las vistas
python3 tests/verify_data.py <carpeta DAT> data/municipales-2023
```

## Criterios aplicados
- Clave territorial: provincia(2)+municipio(3)+distrito(2)+sección(3) = CUSEC. Nunca por nombre.
- Censo electoral = censo de escrutinio. Válidos = candidaturas + blancos; emitidos = válidos + nulos.
- Tabla municipal = totales oficiales (ficheros 05/06). Mapa, agregaciones y fortaleza = suma de mesas por sección.
- Media municipal de fortaleza = votos del partido / votos válidos (todas las secciones con resultados).
- Municipios < 250 hab.: sin mapa ni candidaturas (el fichero no trae secciones). 44 municipios no están en ningún fichero.
- Las discrepancias del origen se informan, no se corrigen.

## Pendiente (arquitectura preparada)
Comparación de partidos y de elecciones, evolución por sección, exportación CSV/Excel/PNG/GeoJSON y la carga de ficheros brutos desde el navegador (hoy se hace con el pipeline).

## Si en GitHub Pages no ves los cambios
1. Junto al título debe verse **«v8»**. Si no aparece, el navegador (o el repositorio) tiene JavaScript antiguo.
2. Recarga sin caché (Ctrl+Shift+R, o Cmd+Shift+R en Mac). GitHub Pages cachea unos minutos.
3. Comprueba que en el repositorio están **todas** las carpetas: `js/`, `css/`, `data/`, `config/`, `pipeline/` y `index.html` en la raíz, no dentro de una subcarpeta `app/`.
4. En la pestaña Actions del repositorio, el último despliegue («pages build and deployment») debe estar en verde.

## Publicar subiendo un solo archivo (recomendado si no puedes subir carpetas)
```
python3 pipeline/build_single.py --out dist/index.html
```
`dist/index.html` lleva todo el código (CSS y JavaScript) dentro; los datos se siguen leyendo de `data/`. En GitHub Pages basta con sustituir el `index.html` de la raíz por este archivo (y mantener la carpeta `data/`). Las carpetas `js/` y `css/` dejan de usarse en el sitio publicado, pero siguen siendo el código fuente editable. Si algo falla en el navegador, aparece un aviso amarillo con el detalle técnico.

## Nota sobre el nombre «Análisis»
La pestaña «Cruce» pasó a llamarse **Análisis** (solo presentación). Los identificadores internos conservan el nombre antiguo (`data-view="cruce"`, `js/cruce.js`, `js/cruce_view.js`, `#cx`) para no tocar el código innecesariamente.

## Perspectiva histórica (v9): fase 2019
Convocatorias cargadas: **2023**, **2019**, **2015**, **2011** y **2007**.

**2015:** el `.dbf` de la cartografía viene en latin-1 (sin `.cpg`), indicado con `shapefile.encoding` en `config/municipales_2015.json`. Tres municipios segregados después del 1 de enero de 2015 (Montecorto, Serrato y Pueblonuevo de Miramontes) tienen resultados pero no cartografía: quedan registrados en `validation.json` y no aparecen en la app de 2015. Tablas de comparabilidad: 2015→2019, 2015→2023 y 2019→2023.

**2011:** cartografía `SECC_CE_20110101_03_R_INE` (UTF-8). 32 municipios (3 de Burgos y 29 de Navarra) tienen polígono pero no aparecen en ningún fichero de resultados (ni 05 ni 11): se muestran como «sin resultados». 541 municipios con diferencias entre el fichero 05 y la suma de mesas (registradas, sin corregir). Tablas de comparabilidad: 2011→2015, 2011→2019 y 2011→2023.

**2007:** la cartografía es la **depurada** en la fase de 2007 (`cartografia_2007_depurada.gpkg`, capa `secciones_2007_etrs89_utm30`, ya en ETRS89 / UTM 30N; ver su `INFORME_depuracion_cartografia_2007.md`). El pipeline la lee con `pipeline/gpkg.py` (SQLite + WKB, sin librerías nuevas); la configuración lo indica con `shapefile.format = "gpkg"`. El GeoPackage no trae nombres: el del municipio sale de los ficheros 05/11 de 2007 y, si no figura, de la cartografía de 2011, igual que el de la provincia. 184 secciones con resultados no tienen geometría fiable (Datos no disponibles: cuentan en los totales, no se ven en el mapa); 16 municipios con resultados no tienen ningún polígono y no aparecen en el mapa de 2007.
**Alerta de alineación (2007):** 114 municipios (3.040 secciones) cuyo contorno no coincide con el de 2011 (IoU municipal < 0,95) llevan `al: 1`. Criterio del usuario: sus resultados se consultan con una advertencia visible, pero quedan **fuera de las comparaciones del Histórico** (sin variación municipal ni por sección). En las tablas de comparabilidad sus secciones figuran con nivel N y un cuarto campo `"A"`.

**Precisión del IoU:** los límites que se repiten entre convocatorias pueden diferir en micras o milímetros. `pipeline/overlay.py` calcula en coordenadas centradas y usa una tolerancia de **1 cm** para tramos coincidentes (fase 2015: 1 mm; en 2011 apareció un caso con 2–3 mm de separación que dejaba abierto el contorno de la intersección). Además comprueba que el contorno calculado cierra (los vectores de sus tramos suman cero) y anota en `resumen.json` (`contornos_sin_cerrar`) los pares que no cierran.

**Generar una convocatoria** (mismo parser, parametrizado por `config/municipales_<año>.json`; solo cambian `id`, `label`, `suffix` y el nombre del shapefile):
```
python3 pipeline/build_data.py --dat <DAT 2019> --shp <SHP 2019> --config config/municipales_2019.json --out data
python3 tests/verify_data.py <DAT 2019> data/municipales-2019 041905          # contraste independiente desde los .DAT
ELEC=municipales-2019 node tests/test_dhondt.mjs                             # reparto calculado vs concejales oficiales
```
`data/elections.json` ahora se **amplía** (antes se sobrescribía). Cada convocatoria deja `validation.json`, `incidencias_05_vs_mesas.csv` (discrepancias entre el total municipal oficial y la suma de mesas, sin corregir) y `build_log.json` (huellas SHA-256 de las entradas, configuración y parámetros).

**Comparabilidad territorial** (por pareja de convocatorias, con la cartografía ORIGINAL en ETRS89/UTM30):
```
python3 pipeline/build_comparability.py --shp-a <SHP 2019> --config-a config/municipales_2019.json \
        --shp-b <SHP 2023> --config-b config/municipales_2023.json --out data
```
Salida: `data/comparabilidad/<antigua>__<reciente>/<prov>.json` (`{sección antigua: [sección reciente|null, IoU, nivel]}`) y `resumen.json`. IoU exacto calculado con `pipeline/overlay.py` (teorema de Green, solo numpy). Niveles: **C** IoU ≥ 0,98; **P** 0,95–0,98 (cautela); **N** < 0,95 (no comparable: «Datos no disponibles», sin variación). La correspondencia se busca por geometría, no por código. No se reparten votos.

**Criterios del histórico:** fuente de referencia = suma de mesas; concejales = oficiales (fichero 06); municipios < 250 hab. excluidos; sin equivalencias automáticas de candidaturas (selección manual por convocatoria; siglas, denominación y cabecera nacional solo como ayuda).

**Interfaz:** el selector superior cambia de convocatoria conservando el municipio. Nueva sección principal **Histórico** (menú superior, junto a Concejales y Análisis; antes «Evolución» en el menú inferior): usa el mismo mapa con tres modos propios (variación de la selección, variación de la participación y comparabilidad de secciones) y un panel propio a la derecha del mapa (dos columnas al 50 %; en pantallas estrechas, debajo). Al volver a «Mapa» se recupera la participación y el menú inferior. Las agrupaciones de Ideología se guardan **por convocatoria** (las de 2023 se migran solas). Pruebas: `node tests/test_evolucion.mjs`.

**Canarias:** la conversión UTM30→WGS84 usa ahora la serie de Krüger (error < 1 mm). La fórmula anterior desplazaba Canarias 7–20 m; la geometría de 2023 se regeneró con la fórmula exacta y se validó antes de sustituir la anterior con `python3 tests/compare_geo_versions.py <publicada> <corregida> data/municipales-2019 data/comparabilidad/municipales-2019__municipales-2023`: resultados, claves, índice y validación idénticos; solo se mueve Canarias (mediana 7,9 m, máximo 20 m) y su desfase con 2019 en secciones idénticas pasa de 5,6 m a 0.

## Diagnóstico (v13)
**Navegación principal:** Mapa · Concejales · **Diagnóstico** · Histórico. El antiguo «Análisis» pasa a ser **Diagnóstico › Cruces** (mismo módulo `js/cruce.js` + `js/cruce_view.js`, mismas variables y filtros; `data-view="cruce"` se redirige a Cruces por compatibilidad). Histórico sigue siendo independiente y no se duplica.
**Subapartados** (barra secundaria `#dxnav`, con selector de candidatura propio; la candidatura se recuerda por siglas dentro de la misma convocatoria, nunca entre años): Situación electoral · Fortalezas y debilidades · Competitividad electoral · Cruces · Síntesis. Salvo Cruces (a todo el ancho), usan el mapa a la izquierda y el panel `#dx` a la derecha; pulsar una sección de una tabla la localiza en el mapa.
**Criterios** (constantes en `CRIT`, `js/diagnostico.js`):
- Situación municipal = totales oficiales (05/06); análisis por sección = suma de mesas; % sobre votos válidos. Sin concejales, D'Hondt ni barreras (solo en Concejales).
- Fortaleza/debilidad destacada: z = (% sección − media municipal) ÷ desviación típica ponderada por votos válidos; destacada si |z| ≥ 1. Media municipal = votos ÷ válidos (suma de secciones).
- Implantación: coeficiente de variación del % por sección (comparado con las demás candidaturas), secciones que reúnen la mitad de sus votos frente a la mitad de los votos válidos, HHI relativo y desglose por distritos.
- Competitividad: diferencias de votos y puntos; competidoras directas por sección (justo por delante o por detrás); con una candidatura elegida, secciones a ≤ margen (5 p. por defecto, ajustable) y secciones donde su ventaja supera la habitual en ≥ 1 desviación típica. La proximidad no se interpreta como transferencia de votos.
- Síntesis: reglas fijas; cada respuesta separa dato observado, indicador e interpretación; sin afirmaciones causales. Asociación con la participación: r de Pearson (|r| ≥ 0,3 moderada, ≥ 0,5 fuerte).
**Añadir un indicador:** una función pura en `js/diagnostico.js` (incluida en `diagnose()`), su presentación en `js/diagnostico_view.js` y, si es un subapartado nuevo, una entrada en `SUBS` y en `DXMODE` (`js/main.js`).

## v14: «Fortaleza» sale del menú inferior y «Evolución» entra en Diagnóstico
- **Menú inferior:** Ideología y Suma. Se retiran la herramienta Fortaleza (`js/fortaleza_view.js`) y sus modalidades de mapa (Fortaleza, Peso, Comparación territorial); su función la cubre Diagnóstico › Fortalezas y debilidades. Se conservan los cálculos (`js/territorio.js`, `js/strength.js`), que usan el Diagnóstico y Cruces (índice de fortaleza y peso siguen disponibles como variables y columnas).
- **Diagnóstico › Evolución** (`js/diag_evolucion.js`): el usuario marca las convocatorias de la serie y elige en cada una la candidatura (selector por convocatoria; sin equivalencias automáticas; la memoria por siglas solo actúa dentro de la misma convocatoria). Estado propio (`S.ev`), independiente del Histórico (`S.evo`).
  - Municipio: % = votos ÷ válidos con la suma de mesas en todas las convocatorias (misma función `muniRow` que el Histórico). Gráfico de líneas (% por defecto, o votos).
  - Sección: correspondencia directa entre la convocatoria vista y cada una de las demás con las tablas de `data/comparabilidad` (C comparable, P con cautela: punto hueco ámbar y línea discontinua; N o sin tabla: n/d). Sin interpolar: la línea solo une convocatorias consecutivas de la serie con dato. El mapa colorea cuántas convocatorias tienen sección equivalente fiable; su ficha permite elegir la sección.
  - Lectura automática separada para municipio y sección: estabilidad (< 1 p. entre la primera y la última), crecimiento o retroceso, cambios importantes (≥ 3 p. entre convocatorias consecutivas de la serie), recuperación tras una caída. Umbrales en `ECRIT`.

## v15: Evolución compara varias candidaturas
- **Selección:** la tabla «Convocatorias y candidaturas» tiene una columna por serie. La primera es la **candidatura principal** (la del Diagnóstico en la convocatoria vista; mismo estado `S.ev.sel` que en v14). «Añadir candidatura a la comparación» crea otra columna (hasta `MAX_CMP` = 5) con la candidatura elegida en la convocatoria vista; en los demás años se elige a mano (no se asignan por siglas ni se agrupan coaliciones). «×» quita la columna. Una candidatura no puede estar en dos series del mismo año. Estado: `S.ev.cmp = [{ uid, sel: {elección: cod}, sigBy }]` (memoria por siglas solo dentro de la misma convocatoria, como la principal).
- **Ámbito:** Municipio o Sección electoral (botones; la sección se elige en el selector o pulsando el mapa, que activa el ámbito Sección). Cambiar de ámbito solo repinta.
- **Cálculo:** todas las series usan `seriesPoints` → `muniPoint` / `sectionPoint` (las mismas funciones y tablas de comparabilidad que la serie principal y que el Histórico). Sin dato = n/d (marca hueca tachada bajo el eje, en el color de la serie), nunca 0 ni interpolación.
- **Gráfico:** un único eje (% de voto por defecto, o votos). Principal en rojo y más gruesa, con etiquetas de valor; comparación con la paleta categórica validada `SERIES_COL`. Tooltip por punto (año, candidatura, %, votos) y por convocatoria (todas las series). Con una sola serie el gráfico es el de v14. Tabla comparativa y lectura comparativa (distancia en puntos con la principal; solo describe).
- **Otras arenas:** `timeOf` ordena el eje por `date` de `data/elections.json` si existe, o por año y mes del identificador (`generales-2019-04`, `generales-2019-11`); `short` sustituye al año como rótulo. La selección por convocatoria no depende de la arena.

## v16: arquitectura preparada para elecciones generales (sin datos de generales)

Esta versión **no añade elecciones generales**: solo prepara la estructura para que convivan con las municipales.

- **Cada convocatoria lleva `tipo`, `date` y `cartografia`** (`data/elections.json`, `config/municipales_*.json`). Las fechas salen del fichero 02 de cada convocatoria (posiciones 13-20). El orden y las parejas «antigua → reciente» se calculan por **fecha completa**, no por año, para que dos convocatorias del mismo año (generales de abril y noviembre de 2019) no se confundan. El año queda solo como etiqueta (`js/convocatorias.js`).
- **`date` es el único campo de fecha** (AAAA-MM-DD). El rótulo corto del eje ya no se guarda (`short`, previsto en v15, se retira por redundante): se deriva de `date` en `shortOf` (el año; «abr 2019» / «nov 2019» si dos convocatorias registradas comparten año).
- **Geometría compartida por cartografía:** `data/geo/<cartografía>/<provincia>.json` (incluye municipios de menos de 250 habitantes). La app la usa si `data/cartografias.json` la marca como «disponible»; si no, vuelve a `data/<convocatoria>/geo/` (que se conserva intacta).
- **Comparabilidad por cartografía:** `data/comparabilidad/<cartografía_a>__<cartografía_b>/<provincia>.json`, copias byte a byte de las tablas anteriores (`pipeline/migrar_comparabilidad.py`). Dos convocatorias con la **misma cartografía** se corresponden directamente por código de sección (IoU 1, sin tabla). Si falta la tabla nueva, se usa la anterior por convocatoria.
- `config/convocatorias_previstas.json` lista las siete generales previstas (2008–2023). La app no lo lee todavía.
- Pipeline: `pipeline/build_geo.py` (geometría compartida) y `build_data.py --sin-geo-convocatoria` (para convocatorias nuevas, sin duplicar geometría).
- Pruebas nuevas: `node tests/test_convocatorias.mjs`, `python3 tests/verify_geo_compartida.py` y, en navegador, `tests/visual/compara_versiones.mjs`.
- **Peso:** las rutas antiguas se mantienen, así que `data/` pasa de unos 304 MB a unos 615 MB. Borrar `data/<convocatoria>/geo/` (unos 260 MB) es reversible solo con copia y requiere autorización expresa.
- Versión v16 en todo el cache-busting (`?v=16`), integrada sobre la v15 de Evolución con varias candidaturas.

## v17: elecciones generales de abril y noviembre de 2019 y de 2023 (Congreso)

- **Datos:** `data/generales-2019-04`, `data/generales-2019-11` y `data/generales-2023` (resultados, índice y validación; sin geometría propia: usan `data/geo/2019` y `data/geo/2023`). Configuración en `config/generales_*.json`. Fechas verificadas en el fichero 02 de cada convocatoria.
- **Pipeline:** `build_data.py` procesa el Congreso con el mismo formato de registro que las municipales (ficheros 03, 05, 06, 09 y 10; según FICHEROS.rtf, el formato es común). No hay ficheros 11/12: los municipios de menos de 250 habitantes tienen mesas y se tratan como los demás (salen en el mapa). Se genera con `--sin-geo-convocatoria`.
- **C.E.R.A.:** el voto exterior (municipio 999 en 09/10; provincia 99 en los totales) se excluye de secciones, municipios y mapas. Queda registrado por provincia en `validation.json` (`cera_excluido`). Los ficheros originales no se tocan.
- **Candidaturas:** códigos propios de cada convocatoria (en el Congreso, el mismo código se usa en todas las provincias de esa convocatoria). Sin equivalencias entre años ni por siglas. Se conserva la denominación completa.
- **Interfaz:** un único selector, agrupado en «Municipales» y «Generales» (de la más reciente a la más antigua); se abre la municipal más reciente. Con una general se oculta «Concejales» (sin D'Hondt ni barrera) y, si se estaba en ella, se vuelve a «Mapa». El panel no muestra columna de concejales; en el Histórico, «No aplica».
- **Histórico y Evolución:** reconocen las generales. Con la misma cartografía (p. ej. municipales y generales de 2019) la correspondencia es directa por código. En Evolución se marcan por defecto solo las convocatorias del mismo tipo que la vista; el rótulo del eje es el año, o mes y año si dos convocatorias mostradas comparten año.
- Pruebas: `tests/test_convocatorias.mjs` (ampliada) y `tests/visual/comprueba_generales.mjs` (navegador).

## v18: generales y municipales juntas en Histórico y Evolución, con aviso metodológico

- **Aviso metodológico** cuando se mezclan municipales y generales (Histórico y Diagnóstico › Evolución): censos distintos (C.E.R.A. en las generales; extranjeros con derecho de voto en las municipales), otras candidaturas y otra movilización. En el Histórico mixto no se calcula la variación de la participación («No equiparable») ni se ofrece su mapa.
- **Evolución:** se pueden combinar municipales y generales, con la candidatura elegida a mano en cada convocatoria y la comparación de varias candidaturas de v15. Por defecto se marcan las del mismo tipo que la convocatoria vista; lo que el usuario marque o desmarque se respeta al cambiar de convocatoria.
- **Validación independiente:** `python3 tests/verify_generales.py <carpeta de generales> [salida.json]` relee los .DAT y contrasta totales provinciales y nacionales (07/08), municipales (05/06), mesas (09/10), la agregación a secciones publicada, el C.E.R.A., los municipios pequeños y las secciones sin polígono. Discrepancias de origen documentadas: generales 2023, Toledo (08 frente a mesas) y Cantabria (blancos y nulos del 07).

## v19: elecciones generales de 2008, 2011, 2015 y 2016 (Congreso)

- **Datos:** `data/generales-2008`, `data/generales-2011`, `data/generales-2015` y `data/generales-2016`, generados con `build_data.py --sin-geo-convocatoria` a partir de los .DAT originales (sin modificarlos) y de `config/generales_2008.json`, `_2011`, `_2015` y `_2016`. Cada convocatoria usa su cartografía: `data/geo/2008` (nueva, cartografía 2008 depurada), `data/geo/2011`, `data/geo/2015` y `data/geo/2016` (nueva, cartografía 2016 depurada). Tablas de comparabilidad nuevas en `data/comparabilidad/` (2007↔2008, 2008↔2011/2015/2016/2019/2023, 2007/2011/2015↔2016 y 2016↔2019/2023).
- **Pipeline:** las novedades se activan solo por configuración, de modo que las convocatorias anteriores se generan byte a byte igual: CERA solo provincial (`cera.solo_provinciales`) y recodificación de los códigos CERA de 2015 (`cera.recodificar`); votos a candidaturas como suma de los ficheros 10/06 conservando el campo 05/09 (`votos_candidaturas: "suma"`); doble censo de 2011 (`doble_censo`); marcas de mesa (`marcas_mesa`: posible acta duplicada en 2011, incoherencias I1–I4 en 2015); indicadores de sección de la auditoría (`indicadores_seccion`: delimitación incierta y código renumerado de 2015); posible truncación de siglas y nombres (`posible_truncacion`); aviso de sección con 0 votos en mesas y votos en el total municipal (`aviso_secciones_sin_votos`); notas por municipio (`notas_municipio`); totales provinciales oficiales 07/08 frente a los territoriales en `validation.json`.
- **Interfaz:** avisos de convocatoria (CERA, suma de candidaturas), «Votantes (calculados)» en 2015, doble censo con las dos participaciones en 2011, marca `*` de posible truncación, avisos por sección en el popup, en Diagnóstico y en el Histórico (recuento de delimitación incierta y código renumerado junto a la categoría IoU, que no cambia).
- **Validación independiente:** `python3 tests/verify_generales_historicas.py "<carpeta Elecciones generales>" <carpeta auditoría 2011-2015> [salida.json]` (V1–V8 y pruebas P de las especificaciones de 2011 y 2015).
- **Navegador:** `tests/visual/comprueba_generales_historicas.mjs`.

## v21: nivel educativo por sección censal en Socioeconómica (INE, 1 de enero de 2023)
- **Fuente:** INE, Censo Anual de Población (Educación y Relación con la actividad), tablas «Población de 15 y más años por sexo y nivel de estudios (agrupado)» por sección censal (una por provincia; manifiesto con URL y SHA-256 en `config/insumos/educacion/manifiesto_originales.json`). Solo la referencia **1/1/2023**, vinculada a las municipales y generales de 2023 (`"educacion": "2023"` en `data/elections.json`). Ninguna otra convocatoria tiene datos educativos y nunca se usa el dato de otro año.
- **Indicadores** (universo: población de 15 y más años): % con estudios superiores = categoría «Educación superior» ÷ total; % con estudios de primaria o inferiores = categoría «Educación primaria e inferior» ÷ total. Cada indicador es una sola categoría publicada por el INE. Composición de cada categoría agrupada (CNED-A adaptada) en `config/educacion.json` («agrupacion»), comprobada con las tablas nacionales 66596 y 67215.
- **Correspondencia:** el censo de 2023 usa las secciones del INE a 1/1/2023, el mismo fichero que la cartografía electoral 2023 (hashes iguales). IoU con `pipeline/build_renta_corr.py` (mismos umbrales que la renta): 36.462 secciones C. `config/insumos/educacion/correspondencia_2023.json`.
- **Datos:** `pipeline/build_educacion.py` → `data/educacion/2023/<prov>.json` = `{s: {sección: [recuentos | null, estado]}, m: {municipio: recuentos | null}}` con recuentos = [total 15+, primaria e inferior, 1.ª etapa de secundaria, 2.ª etapa y postsecundaria, superior]. Estados C/P/N/S como en la renta (sin A: el INE no asigna valores). 35.889 secciones con dato y 573 «Sin dato en el INE» (568 municipios de una sola sección y 5 secciones). Los ausentes son null, nunca cero, y no entran en cálculos. La cifra municipal es la fila municipal del INE, no una suma de secciones.
- **Interfaz:** en Socioeconómica, selector «Indicador del mapa» (renta, estudios superiores, primaria o inferiores), bloque «Nivel educativo» (dato municipal del INE, recuento de secciones por estado, rango) y «Fuente y metodología» (fuente, fecha, universo, clasificación y agrupaciones, cobertura, aviso de edad, sin causalidad). Ficha de la sección: detalle en Socioeconómica y versión breve en la ficha del Mapa (solo 2023). Base de menos de 100 personas de 15+: aviso en ficha, etiqueta y mapa (borde punteado), sin excluirla. Sin análisis de educación y voto.
- **Cambios mínimos fuera de la educación:** `build_renta_corr.py` acepta la clave `seccionado` además de `seccionado_renta`; la ficha de renta lee su valor del fichero de renta (antes, de los valores del mapa); `build_data.py` conserva el campo `educacion`; versión v21 (cache-busting).


### v21 (continuación): Voto y educación en Diagnóstico y diseño móvil

- **Diagnóstico › Voto y educación** (tras Voto y renta): mismo método que Voto y renta, con el núcleo común `analyzeRel` de `js/votorenta.js` (Voto y renta da exactamente el mismo resultado). Selector de candidatura y de indicador (% con estudios superiores o % con estudios primarios o inferiores; se analiza uno cada vez, nunca combinados). Diagrama de dispersión, r de Pearson (Spearman como comprobación), intensidad y signo, número de secciones, comparación de tercios y conclusión en lenguaje llano sin afirmar causalidad. Avisos visibles: falacia ecológica, población de 15 y más años (no censo electoral) y estructura de edad.
- Solo hay datos para las convocatorias de 2023; en las demás se muestra «No existen datos educativos para esta convocatoria» (sin interpolar). Las secciones sin dato (N, S o recuentos inválidos) quedan fuera del cálculo, nunca como cero.
- **Síntesis:** nueva pregunta «¿Cómo se relaciona su voto con el nivel educativo de las secciones?», que reutiliza la conclusión breve de Voto y educación y se actualiza con candidatura, indicador y convocatoria.
- **Diseño móvil:** la causa del desplazamiento horizontal en todas las vistas era la barra principal (`.main-nav`): cinco pestañas sin salto de línea (`white-space:nowrap`) y `overflow:visible`, unos 500 px de anchura mínima. En pantallas de hasta 900 px las pestañas pasan a una segunda línea; las rejillas de dos columnas (`.tcols`) se convierten en una; los selectores ocupan como máximo el ancho disponible; las etiquetas largas de las tablas de Socioeconómica pasan a varias líneas y las tablas numéricas anchas se desplazan dentro de su propio marco. Todos los cambios están dentro de `@media (max-width:900px)`, así que el escritorio no cambia.

## v20: apartado Socioeconómica (renta neta media por persona del INE)

- **Variable única:** renta neta media por persona del *Atlas de distribución de renta de los hogares* (ADRH, INE) por sección censal, en **euros corrientes** de cada año (sin ajuste por inflación; aviso visible). Solo años con municipales o generales desde 2015: 2015, 2016, 2019 y 2023. Cada convocatoria usa la renta de su mismo año (campo `renta` de `data/elections.json` y de `config/<convocatoria>.json`); las convocatorias del mismo año comparten un único fichero `data/renta/<año>/<provincia>.json`.
- **Estados por sección electoral:** `[valor | null, estado(, sección del INE si el código difiere)]`. **C** renta directa (IoU ≥ 0,98 sin trasvase relevante) y **P** renta con cautela (IoU 0,95–0,98 o trasvase ≥ 1 % y ≥ 1 ha) entran en los cálculos; **N** sin correspondencia territorial, **A** valor asignado por el INE (sección o municipio de menos de 100 habitantes, desde la renta de 2020) y **S** sin dato del INE quedan como «No disponible» (null, nunca cero). Sin imputaciones, interpolaciones ni sustituciones por otros años.
- **Insumos del pipeline (no se publican en la app):** `config/renta.json` (fuente, umbrales, cartografía del INE de cada año con su sha256, avisos) y `config/insumos/renta/correspondencia_<año>.json` (correspondencia sección electoral ↔ sección del INE a 1 de enero del año siguiente), generada con
  `python3 pipeline/build_renta_corr.py --anio <año> --shp-electoral <shp electoral> --shp-renta <seccionado_<año+1> del INE>` (reutiliza `build_comparability.py` sin cambios).
  Los ficheros originales del INE se guardan fuera de `data/`.
- **Generación de los datos:** `python3 pipeline/build_renta.py --anio <año> --renta <CSV «Indicadores de renta media y mediana»> [--poblacion <CSV «Indicadores demográficos»>] --out data` (`--poblacion` es obligatorio desde 2020). Escribe `data/renta/<año>/<prov>.json`, `data/renta/<año>/resumen.json` (recuentos, incidencias y huellas sha256 de las entradas) y `data/renta/index.json`. El formato del CSV se comprobó con las tablas reales del INE; el lector se detiene si no reconoce la estructura. Las 104 tablas originales (renta y demográficos de las 52 provincias, descargadas el 10-12-2026) se guardan fuera del repositorio; `config/insumos/renta/manifiesto_originales.json` recoge su URL y sha256, y `python3 pipeline/merge_adrh.py --orig <carpeta> --manifiesto config/insumos/renta/manifiesto_originales.json --out <carpeta>` las une (solo selecciona filas) en los dos CSV de entrada.
- **Datos generados (renta 2015, 2016, 2019 y 2023):** 3,7 MB en total. Estados: 2015 C 33.427 · P 226 · N 452 · S 2.124; 2016 C 33.666 · P 332 · N 372 · S 1.845; 2019 C 33.997 · P 42 · N 188 · S 2.090; 2023 C 34.683 · P 43 · N 322 · A 1.328 · S 86. Huecos reales del INE con aviso propio: Álava 2015–2019, Gipuzkoa 2015, Navarra 2019 (86 de 562 secciones) y Sevilla 2016.
- **Interfaz:** pestaña **Socioeconómica** (mapa por sección, selector de año vinculado a las convocatorias, leyenda en euros con P/N/A/S diferenciadas, ficha de sección, recuento por estado, fuente, año de referencia y avisos) y variable **Renta** en Diagnóstico › Cruces (los puntos P con borde naranja y aviso de inferencia ecológica).
- **Pruebas:** `python3 tests/test_renta_pipeline.py` (pipeline con tablas simuladas de valores ficticios: C, P, N, A, S, formato español, errores) `node tests/test_socioeconomica.mjs` (funciones puras, Cruces y app completa con esos ficheros simulados, que nunca se escriben en `data/`) y `node tests/test_renta_real.mjs` (datos reales: integridad, vínculo con la cartografía, huecos del INE, asignados de 2023, app y Cruces).

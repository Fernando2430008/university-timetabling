# University Timetabling Problem

Planificador universitario para Ingeniería en Tecnologías de la Información. Genera horarios con un algoritmo genético y muestra la cuadrícula semanal, el grafo de relaciones, la matriz de adyacencia y el historial de generaciones.

## Integrantes 

· Fernando Guadalupe Flores Flores - 2430008\
· Rodrigo Damián Alvarez Aguilar - 2430570\
· Emmanuel Gibran García Cervantes - 2330219\
· José Santiago Infante Euresti - 2430026\
· Cristian Armando Zurita Cervantes - 2430005

## Ejecutar

Necesitas Node.js 22.12 o posterior y Python 3.10 o posterior. En Windows, [run_project.bat](run_project.bat) prepara un entorno virtual con DEAP e inicia la aplicación. Para el arranque manual, ejecuta desde la raíz con tu entorno de Python activo:

```sh
python -m pip install -r backend/requirements.txt
npm --prefix server ci
npm --prefix frontend ci
npm --prefix frontend run dev
```

Abre la URL que indica Vite. Tanto el servidor de desarrollo como la vista previa incluyen la ruta `/api/solve`, que ejecuta el algoritmo en Python con DEAP y transmite el progreso. Puedes seleccionar el intérprete con `TIMETABLE_PYTHON`. Si sirves la compilación estática desde otro servidor, dirige esa ruta a la API:

```sh
cd server
npm start
```

La API recibe `POST /api/solve` con `teachers`, `rooms`, `courses` y, opcionalmente, `constraints`, `fixed` y `options`. `preferEarlyHours: true` activa la preferencia por jornadas tempranas y compactas. Una materia con `tutoring: true` representa una tutoría semanal adicional, que figura en `pendingTutorials` si queda pendiente. La API devuelve `schedule` cuando la auditoría confirma cero infracciones duras. `infeasible` indica que se detectó un faltante en los datos. `search_exhausted` indica que la búsqueda terminó sin encontrar un horario válido dentro de sus parámetros.

## Caso ITI · enero–abril de 2018

El selector **Cuatrimestres** muestra los diez cuatrimestres en los tres conjuntos de datos. Marca o desmarca cada cuatrimestre para actualizar la selección al instante. La selección se guarda por conjunto de datos. El caso histórico aporta grupos de 1°, 2°, 4°, 5°, 7° y 8°. Los otros cuatrimestres se pueden configurar en Datos propios o Nueva disponibilidad. La primera visita abre el segundo cuatrimestre, que encabeza la hoja ITI.

En el mismo selector se define cuántos grupos se incluyen por cuatrimestre. El caso histórico ofrece los grupos que figuran en el archivo. **Datos propios** admite hasta 99 grupos por cuatrimestre y conserva el límite de 35 alumnos por aula.

**Original de Excel** muestra los 371 bloques de la hoja ITI en sus franjas registradas y usa la etiqueta Tutoría para los ocho bloques correspondientes, también en la exportación. La fila 14 contiene las sesiones de las 13:00 de ITI 2-3 e ITI 7-1. La vista semanal normaliza la escritura de las horas y marca los recesos.

**Algoritmo genético** programa 299 sesiones de materias y conserva 64 reservas en la configuración inicial. Cada grupo activo recibe una tutoría semanal sin docente asignado. Se incorpora después de las materias y reservas, primero en un hueco y, si es necesario, al final de la jornada con la salida más temprana. Si esas opciones están agotadas, se busca otra franja libre sin salir del calendario permitido. El horario indica si alguna tutoría quedó pendiente. La población inicial puede aprovechar las sesiones compatibles del horario completo incluido.

En **Datos → Inglés y tutoría por grupo** puedes incluir o quitar Inglés. En el caso histórico puedes editar o restaurar sus franjas reservadas. En **Datos propios** y **Nueva disponibilidad** puedes limitar las franjas de Inglés del grupo. El generador respeta también la disponibilidad del docente asignado.

La disponibilidad parte de [Disponibilidad de horarios.docx](Disponibilidad%20de%20horarios.docx) y de las franjas del caso ITI. Para los bloques históricos cuyo docente se desconoce se comprueba la ocupación del grupo. Las aulas históricas son virtuales. La sección **Datos** detalla los criterios.

## Catálogo predefinido

El catálogo de **Datos propios → Datos → Materias** muestra los diez cuatrimestres y permite filtrarlos sin cambiar los grupos que se van a programar. Los predefinidos siguen el mapa curricular de Ingeniería en Tecnologías de la Información e Innovación Digital vigente desde septiembre de 2024. Cada materia conserva las horas del mapa y su carga semanal se calcula dividiéndolas entre 15. Cada hora curricular se programa como una sesión del horario. Los cuatrimestres con materias suman 525 horas (35 sesiones por semana) y cada estadía suma 600 horas (40 por semana).

En **Datos propios → Datos**, las fichas de profesores muestran las materias de todos los cuatrimestres. Las 58 materias del catálogo predefinido incluyen docente. Raquel está asignada a Estadía TSU y Said P. Martagón a Estadía Ingeniería. Para el plan editable se proponen Juan M. Ornelas en Evaluación de Proyectos de Tecnología y Omar Jasso Luna en Ciencia de Datos.

**Datos propios** parte de las franjas propuestas en **Nueva disponibilidad**. Las fichas predefinidas guardadas con las franjas antiguas se actualizan al abrir el catálogo. Las disponibilidades personalizadas se conservan.

En **Materias** se eligen los docentes y la carga semanal de cada grupo. Si hay varios docentes, se alternan por número de grupo o se asignan manualmente. Un docente puede atender varios grupos en franjas distintas. El campo **Máximo por día** permite limitar las repeticiones de una materia en un grupo. Al dejarlo vacío, las sesiones semanales pueden coincidir en un mismo día, cada una en una franja disponible.

## Reglas y evolución

El cromosoma guarda una combinación de franja y aula por sesión. La población inicial coloca primero las sesiones con menos opciones. Cada generación aplica selección por torneo, cruce por materia, mutación, reparación y elitismo. El motor compara primero el total de infracciones duras y luego el de rachas docentes.

Las reglas duras comprueban la carga semanal de materias, el máximo diario por materia, la disponibilidad, el turno, los recesos, la capacidad del aula y los traslapes de docente, grupo y aula. La preferencia docente penaliza cada ventana de tres clases seguidas. Un receso interrumpe la ventana. **Nueva disponibilidad** favorece entradas y salidas más tempranas, con los grupos compactos dentro de la ventana de 07:00 a 17:40.

## Verificar

```sh
node --test backend/genetic.test.mjs
npm --prefix frontend run build
```

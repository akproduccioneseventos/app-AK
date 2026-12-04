#!/usr/bin/env node
/**
 * LAS FORMAS QUE MIENTEN: busca solo las formas exactas de defecto que ya aparecieron.
 *
 * **Orden del dueno, 18 de septiembre de 2026: "mejorá el mecanismo, Codex sigue encontrando
 * cosas".** Tenia razon y el problema era de fondo: **mis preguntas son preguntas.** Dependen de
 * que alguien se acuerde de hacerselas. Codex encuentra cosas porque LEE el codigo, no porque
 * tenga mejores preguntas.
 *
 * Lo que si funciona en esta app son los controles que corren solos —el de "dijo que si y no paso
 * nada", el de las animaciones de mentira—. Este es de esos: **cada forma de defecto que Codex
 * encontro, buscada mecanicamente en todo el codigo, cada vez.**
 *
 * Informa siempre; **frena solo por lo que cambio en esta rama**, igual que el control de "lo que
 * se dijo es lo que es". Si frenara por lo viejo, no se podria subir nada y terminaria apagado.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';

const RAIZ = process.cwd();
const CARPETAS = ['src'];
const EXTENSIONES = ['.ts', '.tsx', '.mjs'];
const NO_MIRAR = ['node_modules', '.next', '__tests__', 'tests/e2e'];

function archivos(dir, acumulado = []) {
  for (const entrada of readdirSync(dir)) {
    const ruta = join(dir, entrada);
    const rel = relative(RAIZ, ruta);
    if (NO_MIRAR.some((n) => rel.includes(n))) continue;
    if (statSync(ruta).isDirectory()) archivos(ruta, acumulado);
    else if (EXTENSIONES.some((e) => entrada.endsWith(e))) acumulado.push(rel);
  }
  return acumulado;
}

/**
 * Cada forma lleva el caso real del que salio. Eso importa: cuando esto se ponga en rojo dentro
 * de dos meses, el que lo lea tiene que entender POR QUE en diez segundos.
 */
const FORMAS = [
  {
    nombre: 'El error que se tira a la basura',
    porque: 'Un borrado o un envio que falla y se traga el error, y despues se devuelve exito. Paso con el borrado de fotos del video de vida: decia "fotos eliminadas" con las fotos ahi.',
    buscar: /\.catch\(\s*\(\s*\w*\s*\)\s*=>\s*\{\s*(\/\*[^*]*\*\/|\/\/[^\n]*)?\s*\}\s*\)/g,
    comoSeArregla: 'Contar los que fallaron y devolver exito solo si no quedo ninguno. Si quedaron, decir cuantos.',
  },
  {
    nombre: 'El cartel de exito sin esperar el resultado',
    porque: 'Se anuncia "copiado" o "compartido" sin mirar si funciono. Paso en la hoja del DJ: decia "Enlace Copiado" con el portapapeles bloqueado.',
    // No cuenta cuando se encadena `.then(...).catch(...)`: ahi si se esta mirando el resultado.
    buscar: /(?<!await\s)(?<!return\s)navigator\.(?:clipboard\.writeText|share)\((?:[^;\n]*)\)(?!\s*\.(?:then|catch))/g,
    comoSeArregla: 'Esperar el resultado y avisar distinto si fallo, dejando al que lo usa una forma de seguir.',
  },
  {
    nombre: 'La comparacion que apaga al revisor de tipos',
    porque: 'Un control que compara un campo con `as any` puede estar mirando un campo que no existe, y entonces no frena nunca. Paso con el borrado de equipos: comparaba `activoId`, que no existe.',
    buscar: /\(\s*\w+\s+as\s+any\s*\)\.\w+\s*===/g,
    comoSeArregla: 'Poner el campo en el tipo, o comprobar contra el campo que el dato tiene de verdad.',
  },
  {
    nombre: 'La fecha suelta convertida por el navegador',
    porque: 'Una fecha escrita como dia suelto se entiende como hora de Greenwich y en Uruguay retrocede un dia. Paso en la hoja del DJ: se imprimia el dia anterior.',
    buscar: /new Date\(\s*\w*[Ff]echa\w*\s*\)\s*\.toLocale/g,
    comoSeArregla: 'Armar la fecha con los tres numeros del texto, sin que la zona horaria la mueva. Mirar `src/lib/reportes/rango-de-dias.ts`.',
  },
  // ── Desde la pregunta 117, cada pregunta nueva del método trae su escaneo acá, o figura en
  // ── PREGUNTAS_QUE_NO_SE_PUEDEN_ESCANEAR con el control que la cubre. Lo exige
  // ── src/__tests__/cada-pregunta-nueva-tiene-su-escaneo.test.ts (orden del dueño, 12/11/2026).
  {
    pregunta: 88,
    nombre: 'La hora de Greenwich puesta en un campo de fecha y hora local',
    porque: '"Crear publicación" proponía la hora tres horas adelantada, y cada edición la corría otras tres (auditor, 12/11/2026).',
    buscar: /toISOString\(\)\.(?:substring|slice)\(0,\s*16\)/g,
    comoSeArregla: 'Armar AAAA-MM-DDTHH:mm con la hora de Uruguay (src/lib/fechas/).',
  },
  {
    pregunta: 135,
    nombre: 'Una nota interna a la vista del cliente',
    porque: 'La página del Club Uruguay mostraba "Condición comercial del dueño" y "Foto cargada desde el módulo maestro de salones" (revisión comercial, 13/11/2026).',
    buscar: /m[oó]dulo maestro de salones|Condici[oó]n comercial del due[nñ]o|cuentas regresivas inventadas|no habilitaci[oó]n legal certificada/g,
    comoSeArregla: 'Escribir lo que le sirve al cliente; lo que es para el equipo va en un comentario o en el panel.',
  },
  {
    pregunta: 121,
    nombre: 'El texto para mandar afuera con marcadores sin completar',
    porque: 'El generador de marketing dejaba salir "[NOMBRE]" y "[X] años" en textos para redes (auditor, 12/11/2026).',
    buscar: /\[(?:NOMBRE|FECHA|MES\/AÑO|CLIENTE|EVENTO)\]|\[X\] años/g,
    comoSeArregla: 'Usar {{CLAVE}} con su reemplazo, y no dejar copiar si queda alguno sin dato.',
  },
  {
    pregunta: 124,
    nombre: 'La pantalla que corre una corrección antes de mostrar nada',
    porque: 'Presupuestos esperaba una corrección de fechas que lee la lista entera: 22 segundos en el celular (auditor, 12/11/2026).',
    buscar: /await\s+(?:withTimeout\(\s*)?(?:repair|migrate|reparar|migrar)\w*\(/g,
    comoSeArregla: 'Mostrar primero y correr la corrección después, sin esperarla, o una sola vez.',
  },
  {
    pregunta: 128,
    nombre: 'El booleano que no puede volver a falso',
    porque: 'isCeliac se calculaba "=== Celiaco || inv.isCeliac": pasar a "Ninguna" dejaba al invitado celíaco para la cocina (auditor, 12/11/2026).',
    buscar: /===\s*'[^']+'\s*\|\|\s*\w+\.is[A-Z]\w*/g,
    comoSeArregla: 'Calcular el campo sólo del valor nuevo; si el valor nuevo no vino, conservar los dos campos juntos.',
  },
  {
    pregunta: 138,
    nombre: 'La conversación filtrada por la pestaña activa',
    porque: 'El chat del equipo escondía la respuesta del especialista porque filtraba por el agente elegido (evaluación de Sofía, 13/11/2026).',
    buscar: /\.agentType\s*&&\s*\w+\.agentType\s*!==\s*active\w*/g,
    comoSeArregla: 'Mostrar en la conversación en curso todo lo que llega, con el nombre de quien contestó.',
  },
  {
    pregunta: 180,
    nombre: 'Los candidatos inventados cuando falta la lista real',
    porque: 'El control remoto del sorteo, sin lista, elegía entre "Mesa 1"…"Mesa 6" y anunciaba un ganador que nunca fue candidato (auditoría 18/11/2026, A18-05).',
    buscar: /\[\s*'(?:Mesa|Invitado|Participante|Ganador) 1'\s*,/g,
    comoSeArregla: 'Sin datos reales no se elige ni se anuncia: se avisa qué falta cargar.',
  },
  {
    pregunta: 181,
    nombre: 'Las horas del programa ordenadas como texto',
    porque: 'El cronograma ordenaba "01:00" antes de "18:00": la torta quedaba antes de la llegada (auditoría 18/11/2026, A18-06).',
    buscar: /\(?\w+\.hora(?:\s*\|\|\s*'')?\)?\.localeCompare\(/g,
    comoSeArregla: 'Ordenar por minutos desde el inicio del evento (ordenarPorHoraDelEvento).',
  },
  {
    pregunta: 183,
    nombre: 'El mínimo del plan distinto del que dice el contrato',
    porque: 'El plan guardaba $5.000 por trimestre y la cláusula 3 dice $10.000 (auditoría 18/11/2026, A18-01).',
    buscar: /pagoMinimoTrimestral\s*=\s*\d|setPagoMinimoTrimestral\]\s*=\s*useState\(\s*\d/g,
    comoSeArregla: 'Usar PAGO_MINIMO_TRIMESTRAL_DEL_CONTRATO de src/lib/planPagos.ts.',
  },
  {
    pregunta: 186,
    nombre: 'Los prospectos recortados sin forma de buscar el resto',
    porque: 'El asistente Vendedor veía 12 de 16 prospectos y no encontraba uno recién creado (auditoría 18/11/2026, A18-04).',
    buscar: /prospectos\.slice\(\s*0\s*,\s*\d+\s*\)/g,
    comoSeArregla: 'Dar una herramienta que busque en todo el CRM (buscarProspecto), o explicar en el contexto que hay más.',
  },
  {
    pregunta: 191,
    nombre: 'El campo de menores que muestra sólo niños',
    porque: 'La LED pasaba 10 menores como adolescentes y el presupuesto manual mostraba 0 (auditoría 18/11/2026, R18-03).',
    buscar: /value=\{formData\.invitadosNinos\b/g,
    comoSeArregla: 'Mostrar niños + adolescentes y, al cambiar, guardar una sola cifra (paso-1-datos-evento.tsx).',
  },
  {
    pregunta: 192,
    nombre: 'La lista de dietas que mira sólo la restricción y no el celíaco',
    porque: 'El celíaco marcado aparte no llegaba al reporte para cocina (auditoría 18/11/2026, R18-01).',
    buscar: /\.filter\(\s*\(?\w+\)?\s*=>\s*\w+\.dietaryRestriction\s*&&/g,
    comoSeArregla: 'Usar condicionesDelInvitado / tieneCondicionAlimentaria (src/lib/catering/condiciones-del-invitado.ts).',
  },
  {
    pregunta: 196,
    nombre: 'El total leído con el primer número suelto de la línea',
    porque: '"TOTAL: $2.500" daba $0 porque se tomaba el espacio antes del signo como monto (auditoría 18/11/2026, R18-06).',
    buscar: /line\.match\(\/\\\$\?\\s\*\(\[\\d/g,
    comoSeArregla: 'Leer el monto después de la etiqueta (montoTrasEtiqueta en src/lib/parse-budget-text.ts).',
  },
  {
    pregunta: 199,
    nombre: 'El enlace al hub o al recap del invitado sin su credencial',
    porque: 'Sin guestId y token el invitado cae en "Este acceso no es válido" o en un 404 (auditoría externa 21/11/2026).',
    buscar: /(?<!(?:guestPath|withGuestAccess)\(`)\/(?:evento\/hub\/\$\{[^}]+\}|invitacion\/\$\{[^}]+\}\/recap)(?![^`'"\n]*token)/g,
    comoSeArregla: 'Armar el enlace con withGuestAccess (src/lib/guest-portal/public-event-navigation.ts) o no mostrarlo sin credencial.',
  },
  {
    pregunta: 211,
    nombre: 'La fiesta entera con sólo tener sesión',
    porque: 'getEntretenimientoFiesta devolvía claves, sueldos y pagos de cualquier fiesta a cualquiera del equipo (auditoría de Gemini 23/11/2026).',
    buscar: /await requireAppSession\(\);\s*\n\s*(?:const \w+ = )?await \w+\(\s*fiestaId\s*,\s*LECTURA_COMPLETA\s*\)/g,
    comoSeArregla: 'Pedir permiso y pertenencia a la fiesta, y recortar por perfil (recortarFiestaPorPerfil) en vez de LECTURA_COMPLETA.',
  },
  {
    pregunta: 212,
    nombre: 'La demora disfrazada de "faltan credenciales" para saltear el control',
    porque: 'Borrar una factura caía al borrado sin transacción a los 1,5 s fingiendo que faltaban credenciales (auditoría de Gemini 23/11/2026).',
    buscar: /new Error\(\s*['"]Could not load the default credentials \(timeout\)['"]\s*\)/g,
    comoSeArregla: 'Si la base tarda, se avisa y no se borra; el camino sin transacción es sólo para el entorno sin base.',
  },
  {
    pregunta: 214,
    nombre: 'El panel del portal que mira la sesión en el navegador y no en el servidor',
    porque: 'Cinco solapas del portal rebotaban a quien entró por /entrar porque buscaban la clave en sessionStorage (auditoría de Gemini 23/11/2026).',
    buscar: /sessionStorage\.getItem\(\s*SESSION_KEY_PREFIX/g,
    comoSeArregla: 'Preguntarle al servidor si hay sesión de portal de esa fiesta (verificarSesionPortalCliente).',
  },
  {
    pregunta: 216,
    nombre: 'Un archivo del servidor leído con la ruta que viene de los datos',
    porque: 'Cuatro descargas hacían fs.readFile(msg.mediaUrl) sin mirar que la ruta quedara en la carpeta de la fiesta (auditoría general 23/11/2026).',
    buscar: /readFile\(\s*\w+\.(?:mediaUrl|fileName|url|path|ruta)\b/g,
    comoSeArregla: 'Resolver la ruta y comprobar que empiece con la carpeta de esa fiesta antes de leer.',
  },
  {
    pregunta: 217,
    nombre: 'Una firma que no coincide y sigue con un valor por defecto',
    porque: 'El ingreso con Google, con la firma del state mal, seguía como cuenta de la empresa (auditoría general 23/11/2026).',
    buscar: /signature mismatch[^\n]*\n\s*return \{ kind: 'company' \}/g,
    comoSeArregla: 'Con la firma mal se rechaza y se pide volver a conectar.',
  },
  {
    pregunta: 218,
    nombre: 'El panel de la fiesta que no mira la fiesta de la dirección',
    porque: 'Video de Vida usaba la fiesta de muestra y el Control en vivo armaba enlaces con undefined (auditoría funcional 23/11/2026).',
    buscar: /(?:=\s*await\s+getFiestaActual\(\s*\);)|(?:const params = useParams\(\);[\s\S]{0,80}?const fiestaId = params\.id as string;)/g,
    comoSeArregla: 'Leer el fiestaId de la dirección (useSearchParams) y, sin id, mostrar un cartel en vez de elegir una fiesta.',
  },
  {
    pregunta: 220,
    nombre: 'El cartel de "sincronizado" fijo, que no depende del guardado',
    porque: 'La lista de carga decía "Tildes sincronizadas online" con el guardado fallado (auditoría funcional 23/11/2026).',
    buscar: />\s*(?:Tildes|Cambios|Datos|Todo)\s+(?:sincronizad|guardad)[ao]s?[^<{]*</g,
    comoSeArregla: 'El cartel sale del resultado del último guardado: guardado, guardando o no se guardó con su motivo.',
  },
  {
    pregunta: 221,
    nombre: 'Un desplegable armado con datos sin descartar valores vacíos',
    porque: 'Las alertas de Mi Día se caían porque una opción venía con fiestaId vacío (auditoría funcional 23/11/2026).',
    buscar: /\.map\(\(\[(\w+),\s*\w+\]\)\s*=>\s*\(?\s*<SelectItem key=\{\1\} value=\{\1\}/g,
    comoSeArregla: 'Filtrar los vacíos antes del map, o darles un valor fijo que no sea "".',
  },
  {
    pregunta: 222,
    nombre: 'Un texto con marcador {X} mostrado sin reemplazar',
    porque: 'La presentación LED mostraba el literal {SENIA} en las preguntas frecuentes (auditoría funcional 23/11/2026).',
    buscar: /<p[^>]*>\{faq\.answer\}<\/p>/g,
    comoSeArregla: 'Reemplazar el marcador con el dato de Ajustes antes de mostrarlo, como la página pública.',
  },
  {
    pregunta: 223,
    nombre: 'La fecha de la dirección convertida con new Date',
    porque: 'Del LED al presupuesto manual la fecha aparecía un día antes (auditoría funcional 23/11/2026).',
    buscar: /new Date\(\s*\w*Param\s*\)/g,
    comoSeArregla: 'parseUruguayDate de src/lib/utils.ts para AAAA-MM-DD.',
  },
  {
    pregunta: 224,
    nombre: 'Un enlace de acceso armado con la credencial vacía',
    porque: 'Mi Mesa mandaba al hub con token vacío y el invitado veía "Este acceso no es válido" (auditoría funcional 23/11/2026).',
    buscar: /&& token\s*\?[\s\S]{0,200}?:\s*`[^`]*token=\$\{/g,
    comoSeArregla: 'Sin credencial no se arma el enlace: se le explica al invitado cómo entrar.',
  },
  {
    pregunta: 228,
    nombre: 'Un contador en el título que se pinta antes de cargar',
    porque: 'Listado de Empleados (0) al lado de "Cargando empleados…" (cuarta auditoría externa, 25/11/2026).',
    buscar: /<CardTitle[^>]*>[^<]*\(\{\w+\.length\}\)/g,
    comoSeArregla: 'Mientras carga, sin número: un esqueleto o "…".',
  },
  {
    pregunta: 229,
    nombre: 'El título de la página con el nombre de la empresa que ya pone la plantilla',
    porque: 'Once páginas públicas salían "| AK Producciones | AK Producciones" en Google (cuarta auditoría externa, 25/11/2026).',
    // Sólo el objeto metadata escrito a mano: createEventLandingMetadata ya lo pasa como título absoluto.
    buscar: /export const metadata[^=\n]*=\s*\{[^}]*?\n  title:\s*['"`][^'"`\n]*\|\s*AK Producciones(?: Eventos)?['"`]/g,
    comoSeArregla: 'Sacar el sufijo del title de primer nivel; openGraph y twitter lo conservan.',
  },
  {
    pregunta: 231,
    nombre: 'Un texto fijo que afirma cómo entraste o dónde es la reunión',
    porque: 'El perfil decía "contraseña compartida" a quien entró con Google y las citas decían "Oficina AK Producciones" sin oficina (25/11/2026).',
    buscar: /contraseña compartida|Oficina AK Producciones|Presencial en Oficina/g,
    comoSeArregla: 'Sacarlo de la sesión o decir "a coordinar".',
  },
  {
    pregunta: 232,
    nombre: 'La IA llamada por la puerta lateral, sin el cerebro',
    porque: '20 archivos llamaban a la IA con generateWithGeminiFallback, sin tope ni registro (robot, vuelta 3, 26/11/2026).',
    buscar: /\b(?:generateWithGeminiFallback|ejecutarPromptConFallback)\(/g,
    comoSeArregla: 'pedirTexto de src/ai/cerebro.ts.',
  },
  {
    pregunta: 233,
    nombre: 'Una marca de terminado que se prende con el primer elemento',
    porque: 'El Video de Vida decía "fotos recibidas" con 1 de 50 y le sacaba al cliente el enlace para subir (robot, vuelta 4, 26/11/2026).',
    buscar: /\b(?:photosUploaded|\w+(?:Uploaded|Enviad[oa]s?|Completad[oa]))\s*:\s*true\b/g,
    comoSeArregla: 'Que la marca diga cuántos de cuántos, y se apague si se borra todo.',
  },
  {
    pregunta: 235,
    nombre: 'Una acción que sale para afuera se confirma con lo que dice el modelo o con un "si" suelto',
    porque: 'El asistente agendaba la reunión y le llegaba la invitación al cliente con "no sé si puedo" o con el confirmado que ponía el modelo (robot, vuelta 7, 26/11/2026).',
    buscar: /esUnSi\([^)]*\)\s*\|\|\s*Boolean\(\s*data\??\.confirmado/g,
    comoSeArregla: 'Preguntar primero y ejecutar sólo si el mensaje siguiente es un sí solo; lo que dice el modelo no confirma.',
  },
  {
    pregunta: 238,
    nombre: 'Una ruta que, sin clave configurada, deja pasar a cualquiera y corre lo que manda',
    porque: 'El despachador, sin CRON_SECRET, dejaba que cualquiera desde internet disparara los recordatorios a invitados y los avisos al cliente (robot, vuelta 10, 26/11/2026).',
    buscar: /if\s*\(\s*!\s*\w*(?:[Ss]ecret|[Cc]lave)\w*\s*\)\s*\{?[^}]{0,300}?(?:return\s+true|autorizado:\s*true)/g,
    comoSeArregla: 'Sin clave, correr sólo lo que no manda mensajes ni borra; lo que manda espera la clave.',
  },
  {
    pregunta: 239,
    nombre: 'Instrucciones de la IA que prometen lo que el dueño prohibió',
    porque: 'Sofía, la asistente del simulador, tenía escrito "congelamos el precio tras la seña del 30%" (robot, vuelta 11, 26/11/2026).',
    buscar: /congelamos\s+(?:el\s+)?precio|seña del 30\s?%/gi,
    comoSeArregla: 'Sacarlo del texto de la IA y armar la seña con el monto de Ajustes.',
  },
  {
    pregunta: 241,
    nombre: 'Una palabra corta buscada por pedazos adentro de otras',
    porque: 'La ganancia tomaba "Comisión por compra" como comisión de Mercado Pago porque buscaba "mp", que está en "compra" (robot, vuelta 12, 26/11/2026).',
    buscar: /\.includes\(\s*'(?:mp|mo|nin|ni|kg|uy)'\s*\)/g,
    comoSeArregla: 'Buscar la palabra entera (\\b) o el nombre completo, no un pedazo de dos o tres letras.',
  },
  {
    pregunta: 243,
    nombre: 'Una marca de hecho que se pone antes de saber si lo de afuera salió',
    porque: 'Un comentario quedaba "Oculto" en la app aunque Meta no lo hubiera ocultado, y nunca se reintentaba (robot, vuelta 13, 26/11/2026).',
    buscar: /isAutoHidden\s*=\s*true;[\s\S]{0,600}?await\s+hideCommentOnMeta\(/g,
    comoSeArregla: 'Marcar hecho sólo con la respuesta buena de afuera; si falla, queda pendiente y se reintenta.',
  },
  {
    pregunta: 244,
    nombre: 'Una copia de lo leído que pierde la marca de lectura fallida',
    porque: 'leerFacturasSinGuardia hacía readData y enseguida .map: con la base caída, los recordatorios de cuota decían "al día" (robot, vuelta 14, 26/11/2026).',
    buscar: /readData<[^>]+\[\]>\([^)]*\[\]\);\s*\n\s*return\s+\w+\.(?:map|filter)\(/g,
    comoSeArregla: 'Pasar la marca a la copia (marcarLecturaFallida) o devolver la falla antes de copiar.',
  },
  {
    pregunta: 249,
    nombre: 'Una acción que devuelve al navegador lo guardado entero, con secretos',
    porque: 'Guardar la URL de Facebook devolvía la conexión completa con el token de publicación (robot, vuelta 18, 26/11/2026).',
    buscar: /return \{ success: true, connection: (?:updatedConnection|updated) \}/g,
    comoSeArregla: 'Devolver la conexión sin tokens ni claves, como getSocialConnectionsPublicas.',
  },
  {
    pregunta: 250,
    nombre: 'Un filtro de texto público que borra cualquier número',
    porque: 'La respuesta automática a un comentario se publicaba sin horas ni años: el filtro de precios sacaba todos los números (robot, vuelta 19, 26/11/2026).',
    buscar: /\.replace\(\/\\\$\?\\s\*\\d\+/g,
    comoSeArregla: 'Sacar sólo los montos (con $, pesos, USD o separador de miles) y dejar el resto de los números.',
  },
  {
    pregunta: 255,
    nombre: 'Un objeto pasado con un campo cambiado mientras el que lo recibe lee otro',
    porque: 'Los avisos de mozos se sumaban a itemsPrincipales y el WhatsApp de la mañana leía items primero (robot, vuelta 21, 26/11/2026).',
    buscar: /const actuales = parte\.items \?\? parte\.itemsPrincipales/g,
    comoSeArregla: 'Cambiar también el campo que se lee primero, o que quien recibe lea una sola lista.',
  },
  {
    pregunta: 256,
    nombre: 'Un envío al cliente forzado, sin la mano de una persona',
    porque: 'Procesar una reunión con IA le mandaba al cliente el mail de acuerdos con forceEmail, cada vez (robot, vuelta 21, 26/11/2026).',
    buscar: /(?<!\? )\{\s*sendEmails:\s*true,\s*forceEmail:\s*true\s*\}/g,
    comoSeArregla: 'Dejar el mail preparado y mandarlo con un botón; nada de forzar el control de ya enviado.',
  },
  {
    pregunta: 258,
    nombre: 'Un .catch pegado a una lectura que nunca tira error',
    porque: 'Ajustes mostraba "0 integraciones" cuando la lectura fallaba: readData no tira error y el .catch nunca corría (auditoría externa 2/12/2026).',
    buscar: /readData(?:<[^>]*>)?\([^;]*?\)\.catch\(/g,
    comoSeArregla: 'Mirar esLecturaFallida donde el vacío se muestra o decide algo; donde no cambia nada, sacar el .catch.',
  },
  {
    pregunta: 261,
    nombre: 'El respaldo que reescribe la lista entera cuando el guardado de uno dice que no existe',
    porque: 'Un posteo borrado mientras se publicaba volvía a aparecer y se pisaba la lista (robot, vuelta 22, 3/12/2026).',
    buscar: /if \(!(?:saved|guardado)\) \{\s*\w+\[\w+\] = \w+;\s*await writeData\(/g,
    comoSeArregla: 'Si el guardado de uno devuelve null porque ya no existe, no se escribe nada.',
  },
  {
    pregunta: 260,
    nombre: 'La descripción para Google que se pasa sin recortar',
    porque: 'Las notas del blog, el catálogo y las landings ponían el texto entero como descripción y Google lo cortaba (auditoría externa 2/12/2026).',
    buscar: /[Mm]etadata[\s\S]{0,800}?description:\s*\w+\.(?:excerpt|descripcion|description)\b/g,
    comoSeArregla: 'Pasar la descripción por recortarDescripcionSeo de src/lib/seo/recortar.ts.',
  },
  {
    pregunta: 262,
    nombre: 'El respaldo que descuenta o cobra sin mirar si la operación ya quedó hecha',
    porque: 'Si el pedido de la barra quedaba guardado y la respuesta se cortaba, el respaldo descontaba las botellas otra vez (robot, vuelta 22, 3/12/2026).',
    buscar: /if \(!hecho\w*\) \{[\s\S]{0,200}?await (?:descontar|cobrar|registrar)\w*\(/g,
    comoSeArregla: 'Antes del respaldo, volver a leer por id: si ya quedó hecho, devolverlo sin repetir.',
  },
  {
    pregunta: 263,
    nombre: 'Lo que se manda afuera mirando una marca leída antes, sin reservarlo',
    porque: 'Dos sincronizaciones de comentarios a la vez mandaban dos mensajes privados al mismo comentario (robot, vuelta 22, 3/12/2026).',
    buscar: /if \(!\w+\.\w*[Ee]nviad[oa]\w*[^)]{0,80}\)[\s\S]{0,300}?await (?:send|post|enviar)\w*\(/g,
    comoSeArregla: 'Reservar en la base con una transacción antes de mandar, y marcar enviado con la respuesta.',
  },
  {
    pregunta: 264,
    nombre: 'La fecha del evento leída con new Date, que cae el día anterior a la noche',
    porque: 'La tarea de montaje del día de la fiesta salía con la fecha de la víspera y vencida desde las 21:00 (robot, vuelta 23, 3/12/2026).',
    buscar: /new Date\((?:fechaEvento\w*|[a-zA-Z.?]*\.fechaEvento|fecha|fechaStr)\)/g,
    comoSeArregla: 'Leer la fecha del evento con parseUruguayDate y comparar contra hoyEnUruguay.',
  },
  {
    pregunta: 268,
    nombre: 'La marca de hecho que se escribe aunque algo de adentro falló',
    porque: 'La copia de cuotas pagadas tragaba cada error y marcaba la tarea hecha: la cuota no se copiaba nunca más (robot, vuelta 24, 3/12/2026).',
    buscar: /\.catch\(\(\) => (?:null|\{\})\);\s*\n\s*\}\s*\n\s*(?:\n\s*)?await writeData\(/g,
    comoSeArregla: 'Contar las fallas y no escribir la marca si hubo alguna; la próxima corrida reintenta.',
  },
  {
    pregunta: 272,
    nombre: 'Un permiso decidido por el nombre del rol escrito en un texto',
    porque: 'El asistente por WhatsApp daba la agenda a quien tuviera "ventas" en el nombre del rol, sin mirar el permiso (robot, vuelta 26, 3/12/2026).',
    buscar: /\/[^/\n]*(?:secret|coordin|administr|ventas)[^/\n]*\/\.test\(/g,
    comoSeArregla: 'Decidir con puede(usuario, PERMISOS.X), no con el texto del rol.',
  },
  {
    pregunta: 273,
    nombre: 'Una lectura con null por omisión, que no distingue la falla de "no existe"',
    porque: 'Guardar una fiesta con la lectura caída la tomaba como nueva y pisaba los cobros hechos en el medio (robot, vuelta 27, 3/12/2026).',
    buscar: /readData<[^>]*\| null>\([^,]+, null\)/g,
    comoSeArregla: 'Leer con readDataConDetalle y no escribir si la lectura falló.',
  },
  {
    pregunta: 275,
    nombre: 'Un enlace al invitado armado sin su token',
    porque: 'El recordatorio de los dos días antes mandaba un enlace sin token y la invitación decía "Enlace invalido" (robot, vuelta 27, 3/12/2026).',
    buscar: /`https?:\/\/[^`]*\/portal-invitado\/\$\{[^}]+\}\/\$\{[^}]+\}`/g,
    comoSeArregla: 'Agregar ?token=${inv.guestAccessToken}, como el recordatorio de las invitaciones no abiertas.',
  },
  {
    pregunta: 278,
    nombre: 'Un error reconocido por su texto, que el que lo tira ya no usa',
    porque: 'Las estaciones con IA esperaban "Rate limit exceeded" y el limitador tiraba otro texto: el invitado nunca veía qué hacer (robot, vuelta 29, 3/12/2026).',
    buscar: /\b(?:error|err|e|rateError)\??\.message === ['"][^'"]{3,}['"]/g,
    comoSeArregla: 'Reconocer el error por un code, no por el texto.',
  },
  {
    pregunta: 284,
    nombre: 'Un porcentaje del contrato escrito a mano en un aviso',
    porque: 'El aviso decía "el contrato permite un 30%" y el contrato vigente dice 20% (robot, vuelta 33, 3/12/2026).',
    buscar: /\(un \d+% sobre los \$\{/g,
    comoSeArregla: 'Armar el porcentaje desde la constante y probar que coincide con el contrato.',
  },
  {
    pregunta: 285,
    nombre: 'Un texto de respaldo atribuido a una persona cuando la IA falla',
    porque: 'Encuestas sugería un testimonio del cliente armado por la app (robot, vuelta 33, 3/12/2026).',
    buscar: /function buildFallback[\s\S]{0,600}?testimonial:\s*`/g,
    comoSeArregla: 'Sin IA no hay texto atribuido: se muestra la frase literal o nada.',
  },
  {
    pregunta: 286,
    nombre: 'Un bucle que paga la IA sin mirar lo ya generado',
    porque: 'Encuestas regeneraba los testimonios en cada carga (robot, vuelta 33, 3/12/2026).',
    buscar: /for \(const \w+ of [^\n]*\)\s*\{[\s\S]{0,900}?await generate\w+Flow\(/g,
    comoSeArregla: 'Guardar lo generado por id y buscarlo antes de llamar a la IA.',
  },
  {
    pregunta: 287,
    nombre: 'Un recorte al que se le suma algo después',
    porque: 'Threads recortaba a 490 y después sumaba el enlace (robot, vuelta 33, 3/12/2026).',
    buscar: /\.slice\(0, \d+\)[^;\n]*;\s*\}\s*\n\s*if \(link\) text \+=/g,
    comoSeArregla: 'Reservar el lugar de lo que se suma antes de recortar.',
  },
  {
    pregunta: 288,
    nombre: 'Un borrador escrito solo con la lectura del principio',
    porque: 'El contrato del salón podía pisar un texto guardado en el medio (robot, vuelta 33, 3/12/2026).',
    buscar: /if \(!guardado[^\n]*\)\s*\{\s*const \w+ = await update\w+\(/g,
    comoSeArregla: 'Mirar adentro de la escritura que el campo siga vacío.',
  },
  {
    pregunta: 289,
    nombre: 'Un stock que se lee para decir agotado y nadie lo baja',
    porque: 'El stock de cada trago no bajaba con los pedidos (robot, vuelta 34, 3/12/2026).',
    buscar: /\(\w+\.stockDisponible \?\? 1\) <= 0/g,
    comoSeArregla: 'Bajarlo en la misma escritura que guarda el pedido, y reponerlo al cancelar.',
  },
  {
    pregunta: 290,
    nombre: 'Una huella de doble toque sin lo que se escribió',
    porque: 'El cierre de barra tomaba un segundo conteo distinto como repetido (robot, vuelta 34, 3/12/2026).',
    buscar: /JSON\.stringify\(ajustes\.map\(\(a\) => \[a\.insumoId, a\.ajuste\]\)/g,
    comoSeArregla: 'La huella incluye lo que la persona escribió.',
  },
  {
    pregunta: 291,
    nombre: 'El primero de una lista de personas como dato de otra',
    porque: 'El proveedor sin persona veía la llegada del primero del personal (robot, vuelta 34, 3/12/2026).',
    buscar: /\.(?:personalAsignado|invitados|contactos)(?:\?\.)?\[0\]\.(?:checkInTimestamp|rsvp|contacto|telefono)/g,
    comoSeArregla: 'Buscar a la persona por su id; si no hay, no mostrar nada.',
  },
  {
    pregunta: 292,
    nombre: 'Un control que corta por la sesión sin probar el enlace',
    porque: 'Una sesión sin permiso frenaba el enlace vigente del proveedor (robot, vuelta 34, 3/12/2026).',
    buscar: /catch \{\s*return \{ authorized: false[^}]*motivo: 'sin-permiso'/g,
    comoSeArregla: 'Si la sesión no alcanza, se prueba el enlace.',
  },
  {
    pregunta: 293,
    nombre: 'Un botón que avisa sólo cuando sale bien',
    porque: 'Guardar la plantilla de Repostería con error no mostraba nada (robot, vuelta 34, 3/12/2026).',
    buscar: /if \(res\.success\) toast\(\{[^}]*\}\);\s*\n\s*\}\s*catch/g,
    comoSeArregla: 'Con success false, mostrar el error.',
  },
  {
    pregunta: 294,
    nombre: 'Un mismo día comparado con el texto de una fecha con hora',
    porque: 'El gemelo de un cobro de factura se buscaba con el día de Greenwich (robot, vuelta 35, 3/12/2026).',
    buscar: /return \w+\.slice\(0, 10\) === \w+\.slice\(0, 10\)/g,
    comoSeArregla: 'Pasar las dos fechas al día de Uruguay antes de comparar.',
  },
  {
    pregunta: 295,
    nombre: 'Una acción con fiestaId que sólo mira la sesión',
    porque: 'El multiagente leía y cerraba cualquier fiesta llamando la acción directo (robot, vuelta 35, 3/12/2026).',
    buscar: /export async function cerrarFiestaConRetroalimentacion\([\s\S]{0,200}?requirePermisoAlguno\([^)]*\);\s*const fiesta = await getFiestaById/g,
    comoSeArregla: 'Pedir el permiso de esa fiesta con requireEventPermission.',
  },
  {
    pregunta: 296,
    nombre: 'Aceptar una propuesta sin mirar si es de tu área',
    porque: 'La bandeja escondía las propuestas de plata y aceptarlas no pedía el permiso (robot, vuelta 35, 3/12/2026).',
    buscar: /export async function aceptarPropuestaAction\(propuestaId: string\) \{\s*const session = await verifySession\(\);/g,
    comoSeArregla: 'La acción usa la misma regla que la lista.',
  },
  {
    pregunta: 297,
    nombre: 'Un recibo por persona y fiesta sumado en cada rol',
    porque: 'El reporte del empleado contaba dos veces el recibo de quien tiene dos roles (robot, vuelta 35, 3/12/2026).',
    buscar: /asignaciones\.map\(\(\w+\) => \{[\s\S]{0,200}?allRecibos\.find\(/g,
    comoSeArregla: 'Una fila por fiesta, o repartir el recibo entre los roles.',
  },
  {
    pregunta: 298,
    nombre: 'Un filtro de precios que sólo ve cifras pegadas a la moneda',
    porque: 'Las respuestas públicas dejaban pasar "quince mil pesos" (robot, vuelta 35, 3/12/2026).',
    buscar: /export function sanitizarTextoRespuesta\(texto: string\): string \{\s*return texto\s*\.replace\(\/\(\?:\\\$\|u\\\$s\|usd\|pesos/g,
    comoSeArregla: 'Sumar "mil", "millón" y los números escritos con palabras.',
  },
  {
    pregunta: 299,
    nombre: 'Un tope de gasto leído y sumado en dos pasos',
    porque: 'Las estaciones con IA pasaban el tope con dos pedidos a la vez (robot, vuelta 36, 3/12/2026).',
    buscar: /if \(!\(await hayPresupuestoParaIA\(\)\)\)[\s\S]{0,500}?await registrarConsumoIA\(/g,
    comoSeArregla: 'Reservar con reservarConsumoIA y liberar si el pedido no se procesa.',
  },
  {
    pregunta: 300,
    nombre: 'Lo publicado vuelve a Programado si falla anotarlo',
    porque: 'Un posteo aceptado por la red se volvía a publicar en la corrida siguiente (robot, vuelta 36, 3/12/2026).',
    buscar: /const saved = await mutarPosteo\(postId, \(\) => updatedPost\);/g,
    comoSeArregla: 'Guardar lo publicado en su propio try y no soltar el reclamo si falla.',
  },
  {
    pregunta: 301,
    nombre: 'Un botón que crea los mismos registros en cada toque',
    porque: 'Generar borradores duplicaba los posteos de la fiesta (robot, vuelta 36, 3/12/2026).',
    buscar: /const selectedPhotos = approvedPhotos\.slice\(0, \d+\);/g,
    comoSeArregla: 'Saltear lo que ya existe.',
  },
  {
    pregunta: 302,
    nombre: 'Un precio buscado en una tabla que vale cero si no encuentra',
    porque: 'Un servicio por tramos valía $0 con invitados en un hueco (robot, vuelta 37, 3/12/2026).',
    buscar: /itemTotal = tramo\?\.precio \|\| 0/g,
    comoSeArregla: 'Tomar el tramo más cercano y avisar.',
  },
  {
    pregunta: 303,
    nombre: 'Un efecto que pisa lo guardado con un cálculo de hoy',
    porque: 'El panel del contrato recalculaba el plan de pagos firmado (robot, vuelta 37, 3/12/2026).',
    buscar: /useEffect\(\(\) => \{\s*recalcularPlan\(\);\s*\}, \[recalcularPlan\]\);/g,
    comoSeArregla: 'Si hay plan guardado, se muestra ése.',
  },
  {
    pregunta: 304,
    nombre: 'Un repetido devuelto como éxito sin mirar si sigue vigente',
    porque: 'El reintento de un cambio de trago devolvía el pedido cancelado (robot, vuelta 37, 3/12/2026).',
    buscar: /return \{ success: true, order: yaEsta \};/g,
    comoSeArregla: 'Mirar el estado del repetido antes de devolverlo.',
  },
  {
    pregunta: 305,
    nombre: 'Un error de conexión informado como no configurado',
    porque: 'Meta con el permiso vencido figuraba "no configurado" (robot, vuelta 37, 3/12/2026).',
    buscar: /if \(summary\.connectionStatus !== 'connected'\) \{\s*hallazgos\.push\('Meta Ads no está configurado/g,
    comoSeArregla: 'Separar "no configurado" de "falló la conexión", y lo segundo es error.',
  },
  {
    pregunta: 306,
    nombre: 'Un pedido agregado una vez por cada ítem que lo menciona',
    porque: 'El panel de personal pedía la cocina dos veces con dos ítems de cocina (robot, vuelta 38, 3/12/2026).',
    buscar: /if \(name\.includes\('cocina'\) \|\| name\.includes\('chef'\)\) \{[\s\S]{0,300}?findAndAdd\(/g,
    comoSeArregla: 'Agregarlo una sola vez por fiesta.',
  },
  {
    pregunta: 307,
    nombre: 'Una promesa de deshacer sin quien lo haga',
    porque: 'El asistente prometía deshacer durante 24 horas y no había forma (robot, vuelta 38, 3/12/2026).',
    buscar: /deshacerla dentro de|24h para deshacer/g,
    comoSeArregla: 'Hacer el deshacer o sacar la promesa.',
  },
  {
    pregunta: 308,
    nombre: 'Un total ya ajustado al que se le vuelve a aplicar el ajuste',
    porque: 'El portal sumaba el 15% dos veces al agregar invitados (robot, vuelta 39, 3/12/2026).',
    buscar: /estimateGuestIncrease\(\{\s*currentTotal: totalPresupuesto,/g,
    comoSeArregla: 'Pasar el total sin ajuste.',
  },
  {
    pregunta: 309,
    nombre: 'Un no pude calcular tomado como está bien',
    porque: 'El operador de la noche daba "sin stock bajo" sin haber podido calcular (robot, vuelta 39, 3/12/2026).',
    buscar: /return disponibles !== null && disponibles < \d+ \?/g,
    comoSeArregla: 'Juntar los que no se pudieron calcular y decirlo.',
  },
  {
    pregunta: 310,
    nombre: 'Un en progreso que nunca vence',
    porque: 'La limpieza de 2027 quedaba en progreso para siempre si se cortaba (robot, vuelta 39, 3/12/2026).',
    buscar: /data\.estado === 'en_progreso' \|\|\s*data\.estado === 'completada'/g,
    comoSeArregla: 'Con un tope de tiempo, marcar interrumpida y avisar.',
  },
  {
    pregunta: 311,
    nombre: 'Un catch sobre readData que no ve la lectura fallida',
    porque: 'Las tareas figuraban nunca corridas con la base lenta y se volvían a disparar (robot, vuelta 40, 3/12/2026).',
    buscar: /readData<[^>]+>\([^)]*\)\.catch\(\(\) =>/g,
    comoSeArregla: 'Mirar esLecturaFallida en vez del catch.',
  },
  {
    pregunta: 312,
    nombre: 'Un campo borrado con delete que la mezcla no ve',
    porque: 'Recibo de seña pendiente no se borraba al guardar (robot, vuelta 40, 3/12/2026).',
    buscar: /delete updatedFiesta\.\w+;/g,
    comoSeArregla: 'Mandar el campo en null y que el guardado lo borre.',
  },
  {
    pregunta: 313,
    nombre: 'Un período dividido por un total de siempre',
    porque: 'El costo por fiesta mezclaba 30 días de gasto con todas las fiestas (robot, vuelta 40, 3/12/2026).',
    buscar: /calculateCommercialAdsRoi\(\{\s*adsSummary,\s*leads,\s*budgets,/g,
    comoSeArregla: 'Contar sólo lo del mismo período.',
  },
  {
    pregunta: 314,
    nombre: 'Una copia que se lleva lo único o personal',
    porque: 'Duplicar una fiesta copiaba el enlace de la invitación y la clave del portal (robot, vuelta 41, 3/12/2026).',
    buscar: /const newFiesta: FiestaEnPlanificacion = \{\s*\.\.\.original,/g,
    comoSeArregla: 'Sacar de la copia lo único y lo personal.',
  },
  {
    pregunta: 315,
    nombre: 'Un interruptor que nadie lee',
    porque: 'El Laboratorio apagaba módulos que seguían andando (robot, vuelta 41, 3/12/2026).',
    buscar: /El módulo fue \$\{enabled \? 'activado' : 'desactivado'\} globalmente/g,
    comoSeArregla: 'Engancharlo o sacarlo.',
  },
  {
    pregunta: 316,
    nombre: 'Un contacto limpiado a dígitos sin mirar si es correo',
    porque: 'El recordatorio a confirmados salteaba los correos (robot, vuelta 41, 3/12/2026).',
    buscar: /const tel = inv\.contacto;\s*if \(!String\(tel \?\? ''\)\.replace\(/g,
    comoSeArregla: 'Si tiene @, es un correo.',
  },
  {
    pregunta: 317,
    nombre: 'Una cuota vencida contada entera y en hora de Greenwich',
    porque: 'El chat del asistente decía la cuota entera y vencida desde la noche anterior (robot, vuelta 42, 3/12/2026).',
    buscar: /const due = c\.fechaVencimiento \? new Date\(c\.fechaVencimiento\) : null;/g,
    comoSeArregla: 'Usar la función compartida de cuotas vencidas.',
  },
  {
    pregunta: 318,
    nombre: 'Un resumen con títulos que la lista esconde',
    porque: 'El resumen de la madrugada mostraba títulos de plata (robot, vuelta 42, 3/12/2026).',
    buscar: /detalles: resultadoPersistencia\.agregadas\.map\(\(p\) => p\.titulo\)/g,
    comoSeArregla: 'Filtrar los títulos con la misma regla que la lista.',
  },
  {
    pregunta: 319,
    nombre: 'Un dato que falta guardado como cero',
    porque: 'El gasto de Meta quedaba en $0 si fallaba (robot, vuelta 42, 3/12/2026).',
    buscar: /adSpend = params\.adsSummary\?\.totalSpend \|\| 0/g,
    comoSeArregla: 'Guardar null y avisar.',
  },
  {
    pregunta: 320,
    nombre: 'Una cuenta de cuotas que lee campos que el plan no tiene',
    porque: 'Las cuotas vencidas leían monto y montoPagado y nunca aparecía ninguna (robot, vuelta 43, 3/12/2026).',
    buscar: /\(Number\(c\.monto\) \|\| 0\) - \(Number\(c\.montoPagado\) \|\| 0\)/g,
    comoSeArregla: 'Usar montoMinimo/montoObjetivo y montoAcumulado.',
  },
  {
    pregunta: 321,
    nombre: 'Un archivo borrado antes que el registro',
    porque: 'Una publicación quedaba con la foto rota si fallaba el guardado (robot, vuelta 43, 3/12/2026).',
    buscar: /await fs\.unlink\(filePath\);[\s\S]{0,300}?await writeData\(POSTS_FILE/g,
    comoSeArregla: 'Guardar el registro primero y borrar el archivo después.',
  },
  {
    pregunta: 322,
    nombre: 'Un agente que promete mirar lo que no mira',
    porque: 'El Operador de la Noche prometía vigilar las estaciones (robot, vuelta 43, 3/12/2026).',
    buscar: /colas offline trabadas/g,
    comoSeArregla: 'La descripción dice lo que hace la función.',
  },
  {
    pregunta: 323,
    nombre: 'Un aviso de enviado sin acción que mande',
    porque: '"Mandar" en Presencia digital decía "Respuesta enviada al canal" sin llamar a nada (robot, vuelta 44, 3/12/2026).',
    buscar: /Respuesta enviada al canal/g,
    comoSeArregla: 'Llamar a la acción que manda, o dejar la respuesta a un toque con un aviso honesto.',
  },
  {
    pregunta: 324,
    nombre: 'Un catch que se traga la falla y la pantalla sigue',
    porque: '"Llamar" en la impresión anunciaba el número aunque no se guardó (robot, vuelta 44, 3/12/2026).',
    buscar: /updateMobilePrintStatus\([^)]*\)\.catch\(\(\) => undefined\)/g,
    comoSeArregla: 'Mirar success y avisar si falló, sin dar por hecho el cambio.',
  },
  {
    pregunta: 325,
    nombre: 'Una fecha con hora comparada como texto contra un día',
    porque: '"Mi día" ponía en Próximos días las tareas que vencen hoy (robot, vuelta 44, 3/12/2026).',
    buscar: /fechaLimite <= hoyStr/g,
    comoSeArregla: 'Comparar por día de Uruguay.',
  },
  {
    pregunta: 326,
    nombre: 'Un enlace del cliente que devuelve el registro entero',
    porque: 'El enlace del presupuesto mandaba el recargo de marketing y la comisión (robot, vuelta 44, 3/12/2026).',
    buscar: /return soloOperativo \? sinCobros\(encontrado\) : encontrado;/g,
    comoSeArregla: 'Por el camino del token, sacar lo interno.',
  },
  {
    pregunta: 327,
    nombre: 'Buscar palabras en un texto con tildes sin sacarlas',
    porque: '"Ensalada de maní" no avisaba a un alérgico (robot, vuelta 44, 3/12/2026).',
    buscar: /\.join\(' '\)\}`\.toLowerCase\(\);/g,
    comoSeArregla: 'Normalizar con NFD y sacar las tildes antes de buscar.',
  },
  {
    pregunta: 328,
    nombre: 'Un resultado con motivos que la tarea no mira',
    porque: 'El aviso de la noche no salía y la tarea quedaba en verde (robot, vuelta 44, 3/12/2026).',
    buscar: /avisosOperativos = await enviarAvisosOperativosWhatsApp\(/g,
    comoSeArregla: 'Sumar los motivos a los fallos antes de marcar la tarea.',
  },
  {
    pregunta: 329,
    nombre: "Un cálculo de plata de respaldo mientras carga el oficial",
    porque: "La liquidación de una fiesta suspendida mostraba números sin ajuste (robot, vuelta 45, 3/12/2026).",
    buscar: /calcularLiquidacionSuspension\(fiesta, cuentaPresupuesto\?\.total/g,
    comoSeArregla: "Mostrar \"calculando\" o el error hasta tener el dato oficial.",
  },
  {
    pregunta: 330,
    nombre: "Una acción sin pantalla que devuelve plata con sólo sesión",
    porque: "obtenerFiestasParaRevisarAction devolvía lo cobrado a cualquiera (robot, vuelta 45, 3/12/2026).",
    buscar: /export async function obtenerFiestasParaRevisarAction\(\) \{\s*await requireAppSession\(\);/g,
    comoSeArregla: "Pedir CONTABILIDAD.",
  },
  {
    pregunta: 331,
    nombre: "Una tarea que da ok con una lectura fallida",
    porque: "Los posteos programados no salían con el panel al día (robot, vuelta 45, 3/12/2026).",
    buscar: /const posts = await readData<SocialPost\[\]>\(POSTS_FILE, \[\]\);/g,
    comoSeArregla: "Mirar esLecturaFallida y devolver ok: false.",
  },
  {
    pregunta: 332,
    nombre: "Un control de repetido sobre una lista que pudo no leerse",
    porque: "El alta de empleado creaba fichas repetidas (robot, vuelta 45, 3/12/2026).",
    buscar: /let empleados = await readData<Empleado\[\]>\(EMPLEADOS_FILE, \[\]\);/g,
    comoSeArregla: "Cortar si la lectura falló.",
  },
  {
    pregunta: 333,
    nombre: "Un tope diario leído con readData y escrito sin turno",
    porque: "El tope de búsquedas web se abría o se pasaba (robot, vuelta 45, 3/12/2026).",
    buscar: /readData<\{ fecha: string; count: number \}>/g,
    comoSeArregla: "Sumar dentro de un turno y cortar si la lectura falla.",
  },
  {
    pregunta: 334,
    nombre: "Un cobro del portal que no se descuenta de las cuotas",
    porque: "El pago aprobado del portal no marcaba la cuota (robot, vuelta 46, 3/12/2026).",
    buscar: /referencia: `Pago verificado desde Portal VIP/g,
    comoSeArregla: "Repartir el pago en las cuotas y no cobrar dos veces.",
  },
  {
    pregunta: 335,
    nombre: "Datos de ejemplo cuando la lectura falla",
    porque: "La limpieza de 2027 armaba contratos con RUT de ejemplo (robot, vuelta 46, 3/12/2026).",
    buscar: /readDataFn<Partial<CompanyInfo>>\('company-info\.json', \{\}\)/g,
    comoSeArregla: "Mirar esLecturaFallida y no generar con los de ejemplo.",
  },
  {
    pregunta: 336,
    nombre: "Un recorte para afuera que deja costos anidados",
    porque: "La fiesta para afuera llevaba costos de bebidas y decoración (robot, vuelta 46, 3/12/2026).",
    buscar: /export const CAMPOS_DEL_EQUIPO = \[/g,
    comoSeArregla: "Sacar también los costos anidados.",
  },
  {
    pregunta: 337,
    nombre: "IA o subida antes del permiso",
    porque: "La IA de reuniones corría con sólo sesión (robot, vuelta 47, 4/12/2026).",
    buscar: /export async function processReunionIntelligence\([\s\S]{0,400}?await requireAppSession\(\);/g,
    comoSeArregla: "Pedir el permiso de la fiesta antes de subir o llamar a la IA.",
  },
  {
    pregunta: 338,
    nombre: "Una plantilla leída con valor por defecto y guardada entera",
    porque: "Las plantillas se pisaban con la de fábrica (robot, vuelta 47, 4/12/2026).",
    buscar: /readData<MeetingMasterTemplate>\(TEMPLATE_FILE, defaultTemplate\)/g,
    comoSeArregla: "Devolver la marca de lectura fallida y no dejar guardar.",
  },
  {
    pregunta: 339,
    nombre: "Una promesa de aviso que nadie manda",
    porque: "\"Te notificaremos\" sin aviso al cliente (robot, vuelta 47, 4/12/2026).",
    buscar: /Te notificaremos cuando sea aprobado/g,
    comoSeArregla: "Decir dónde lo va a ver, sin prometer un aviso.",
  },
  {
    pregunta: 340,
    nombre: "Un cartel que culpa a la sesión cuando falló la base",
    porque: "El asistente del cliente decía \"tu sesión venció\" con la base caída (robot, vuelta 48, 4/12/2026).",
    buscar: /'Tu sesión del portal venció\. Volvé a entrar\.'/g,
    comoSeArregla: "Distinguir la lectura fallida y decirlo.",
  },
  {
    pregunta: 341,
    nombre: "Una tarea apagada contada como falla",
    porque: "El recordatorio apagado figuraba como falla (robot, vuelta 48, 4/12/2026).",
    buscar: /motivo: 'tarea apagada en ajustes'/g,
    comoSeArregla: "Marcarla apagada y que esFalla no la cuente.",
  },
  {
    pregunta: 342,
    nombre: "Un doble toque que sólo se mira cuando hay algo para mover",
    porque: "El segundo toque del cierre borraba la diferencia (robot, vuelta 48, 4/12/2026).",
    buscar: /ajustes\.length > 0 && ultimo\?\.depositoAjustado/g,
    comoSeArregla: "Reconocer el mismo cierre por lo contado, haya o no ajustes.",
  },
  {
    pregunta: 343,
    nombre: "Una propuesta aceptada sin acción",
    porque: "Aceptar el comprobante no anotaba el gasto (robot, vuelta 49, 4/12/2026).",
    buscar: /tipoPropuesta: 'gasto_boleta'/g,
    comoSeArregla: "Aceptar abre el gasto cargado y se marca aceptada sólo si se guardó.",
  },
  {
    pregunta: 344,
    nombre: "IA gastada antes de saber si se usa",
    porque: "La pasada de comentarios gastaba IA sin poder publicar (robot, vuelta 49, 4/12/2026).",
    buscar: /const agradecimientoBase = await armarAgradecimientoComentario\(/g,
    comoSeArregla: "Mirar las credenciales antes y marcar el intento fallido.",
  },
  {
    pregunta: 345,
    nombre: "Una cola sin señal que sólo se vacía con online",
    porque: "Los ingresos sin señal quedaban en el aparato (robot, vuelta 49, 4/12/2026).",
    buscar: /const handleOnline = \(\) => \{\s*setIsOffline\(false\);[\s\S]{0,200}?flushOfflineQueue/g,
    comoSeArregla: "Vaciar también al abrir la pantalla.",
  },
  {
    pregunta: 346,
    nombre: "Un interruptor que se prende con una lectura fallida",
    porque: "\"publicar solo\" se volvía a prender (robot, vuelta 50, 4/12/2026).",
    buscar: /readData<AjustesPublicarSolo>\(AJUSTES_PRESENCIA_FILE, \{ activo: true \}\)/g,
    comoSeArregla: "Ante la lectura fallida, apagado y sin escribir.",
  },
  {
    pregunta: 347,
    nombre: "Un cobro contado distinto en el reporte",
    porque: "El reporte al contador no sumaba el recargo (robot, vuelta 50, 4/12/2026).",
    buscar: /const monto = roundMoney\(pago\.monto\) - comision;/g,
    comoSeArregla: "Una sola función de neto: base + recargo − comisión.",
  },
  {
    pregunta: 348,
    nombre: "Una unidad sin cantidad que deja el costo en 0",
    porque: "Dos latas costaban $0 en el plato (robot, vuelta 51, 4/12/2026).",
    buscar: /const converted = convertirCatering\(quantity, recipeUnit, catalogUnit \|\| recipeUnit\);\s*if \(converted === null\) return 0;/g,
    comoSeArregla: "Misma unidad: cantidad por costo; distinta: avisar que no se pudo calcular.",
  },
  {
    pregunta: 349,
    nombre: "Una cantidad a pedir redondeada para abajo",
    porque: "El pedido al proveedor pedía de menos (robot, vuelta 51, 4/12/2026).",
    buscar: /Math\.ceil\(cantidad\) : Number\(cantidad\.toFixed\(2\)\)/g,
    comoSeArregla: "Redondear para arriba.",
  },
  {
    pregunta: 350,
    nombre: "Un resumen que dice \"todo al día\" sin mirar si leyó todo",
    porque: "El resumen de la mañana decía \"todo al día\" con datos incompletos (robot, vuelta 51, 4/12/2026).",
    buscar: /'1\. Por hoy está todo al día\.'/g,
    comoSeArregla: "Mirar incompleto antes y decir que no se pudo revisar.",
  },
  {
    pregunta: 351,
    nombre: "Un reporte armado sin mirar si leyó",
    porque: "El reporte al contador salía en cero (robot, vuelta 52, 4/12/2026).",
    buscar: /const \[allInvoices, presupuestos, fiestasRaw, roles, gastosGenerales\] = await Promise\.all\(/g,
    comoSeArregla: "Cortar con success: false si alguna lectura falló.",
  },
  {
    pregunta: 352,
    nombre: "Un permiso alternativo que entrega sueldos o ganancias",
    porque: "Analytics mostraba sueldos a la secretaria (robot, vuelta 52, 4/12/2026).",
    buscar: /await requirePermisoAlguno\(PERMISOS\.CONTABILIDAD, PERMISOS\.CRM\); \/\/ Plata: no cualquier sesión/g,
    comoSeArregla: "Filtrar lo de sueldos y ganancias por su permiso.",
  },
  {
    pregunta: 353,
    nombre: "Una ganancia calculada sin los puestos",
    porque: "Finanzas daba la ganancia sin sueldos (robot, vuelta 52, 4/12/2026).",
    buscar: /calcularGananciaDeEvento\(fiesta\.gestionCostos, fiesta\.pagosProveedores, pagosCliente, fiesta\.personalAsignado\)\.costoReal/g,
    comoSeArregla: "Pasar los puestos como las otras pantallas.",
  },
  {
    pregunta: 354,
    nombre: "Cuotas leídas sin aplicar los pagos",
    porque: "El portal pedía una seña ya pagada (robot, vuelta 53, 4/12/2026).",
    buscar: /const cuotas = fiesta\?\.contratoDatos\?\.planPagos\?\.cuotas \?\? \[\];/g,
    comoSeArregla: "Aplicar recalcularEstadoCuotas con los pagos antes de leer.",
  },
  {
    pregunta: 355,
    nombre: "Un recorte por perfil que deja costos anidados",
    porque: "El operador veía los costos de bebidas (robot, vuelta 53, 4/12/2026).",
    buscar: /if \(!puede\(usuarioEfectivo \?\? null, PERMISOS\.GANANCIAS\)\) \{\s*delete copia\.gestionCostos;\s*\}/g,
    comoSeArregla: "Sacar también los costos anidados sin GANANCIAS.",
  },
  {
    pregunta: 356,
    nombre: "Una suma de grupo en la unidad de cada renglón",
    porque: "Docenas y unidades se sumaban como iguales (robot, vuelta 53, 4/12/2026).",
    buscar: /const enBase = convertir\(raw\.cantidadNecesaria, raw\.unit, base\) \?\? raw\.cantidadNecesaria;/g,
    comoSeArregla: "Convertir a la unidad del grupo antes de sumar.",
  },
  {
    pregunta: 357,
    nombre: "Algo borrado que una tarea vuelve a crear",
    porque: "Los borradores posfiesta borrados volvían (robot, vuelta 54, 4/12/2026).",
    buscar: /if \(existentesDeFiesta\.length >= 2\)/g,
    comoSeArregla: "Anotar que ya se generó una vez y no mirar sólo lo que existe.",
  },
  {
    pregunta: 358,
    nombre: "El mismo total con reglas distintas",
    porque: "El Club se excluía del descuento en el simulador y no al recalcular (robot, vuelta 54, 4/12/2026).",
    buscar: /const discount = calculateDiscountAmount\(subtotal, presupuesto\);/g,
    comoSeArregla: "Una sola función que excluya los mismos ítems en todos lados.",
  },
  {
    pregunta: 359,
    nombre: "Un horario con un solo extremo",
    porque: "La barra con sólo cierre quedaba cerrada toda la noche (robot, vuelta 54, 4/12/2026).",
    buscar: /if \(closingMinutes !== null && nowMinutes > closingMinutes\)/g,
    comoSeArregla: "Tratar el cierre de madrugada como del día siguiente.",
  },
  {
    pregunta: 360,
    nombre: "Una fecha que falta reemplazada por ahora",
    porque: "Una reunión sin fecha se agendaba para ya (robot, vuelta 54, 4/12/2026).",
    buscar: /const startIso = datos\.fecha \|\| datos\.startIso \|\| new Date\(\)\.toISOString\(\);/g,
    comoSeArregla: "Si falta la fecha, preguntarla.",
  },
  {
    pregunta: 361,
    nombre: "Un respaldo que manda la fiesta entera",
    porque: "El zip del Video de Vida llevaba la fiesta cruda (robot, vuelta 55, 4/12/2026).",
    buscar: /fiesta\?\.invitacionConfig \|\| fiesta \|\| \{\}/g,
    comoSeArregla: "Armar sólo lo necesario (construirEstiloJson).",
  },
  {
    pregunta: 362,
    nombre: "Un guardando sin finally",
    porque: "Los botones de Mi cuenta quedaban girando (robot, vuelta 55, 4/12/2026).",
    buscar: /setIsSavingRecovery\(true\);\s+const result = await/g,
    comoSeArregla: "try/catch/finally con aviso de error.",
  },
  {
    pregunta: 363,
    nombre: "Días de a 24 horas",
    porque: "El seguimiento contaba días de a 24 horas (robot, vuelta 55, 4/12/2026).",
    buscar: /Math\.floor\(\(ahora\.getTime\(\) - new Date\(p\.timestamp\)\.getTime\(\)\) \/ \(1000 \* 60 \* 60 \* 24\)\)/g,
    comoSeArregla: "Contar con los días de Uruguay.",
  },
  {
    pregunta: 364,
    nombre: "Un vencimiento que no se muestra",
    porque: "El enlace general vencía sin que la lista lo dijera (robot, vuelta 55, 4/12/2026).",
    buscar: /Válido para: \{acceso\.fiestaId \? 'Evento Actual' : 'General'\}<\/p>/g,
    comoSeArregla: "Mostrar la fecha de vencimiento.",
  },
  {
    pregunta: 365,
    nombre: "Una tarea con candado de un solo lado",
    porque: "El resumen del blog sale sin candado desde la ruta (robot, vuelta 56, 4/12/2026).",
    buscar: /const resultado = await enviarResumenMensualBlogASuscriptores\(\);/g,
    comoSeArregla: "Tomar intentarAdquirirLock también en la ruta.",
  },
  {
    pregunta: 366,
    nombre: "Un monto crudo al lado de uno resuelto",
    porque: "El sueldo en 0 se imprimía $0 (robot, vuelta 56, 4/12/2026).",
    buscar: /<span className=\"hidden print:inline\">\{formatCurrency\(detail\.eventSalary\)\}<\/span>/g,
    comoSeArregla: "Mostrar el monto resuelto con la misma función que cuenta.",
  },
  {
    pregunta: 367,
    nombre: "Un filtro que deja pedazos",
    porque: "\"24 horas\" quedaba \"oras\" (robot, vuelta 56, 4/12/2026).",
    buscar: /\.replace\(\/24\\s\*hs\?\/gi, ''\)/g,
    comoSeArregla: "Sacar primero la forma larga de la palabra.",
  },
  {
    pregunta: 368,
    nombre: "Una regla de plata que se olvida en otra función",
    porque: "La multa se ajustaba dos veces en el estado de cuenta (robot, vuelta 57, 4/12/2026).",
    buscar: /baseTotal: resumen\.total,\s+eventDate: presupuesto\.eventoFecha/g,
    comoSeArregla: "Usar la misma función que excluye las multas.",
  },
  {
    pregunta: 369,
    nombre: "Cuotas contadas por estado",
    porque: "Lo pagado en parte no se contaba (robot, vuelta 57, 4/12/2026).",
    buscar: /cuotas\.filter\(c => c\.estado === 'pagado'\)\.reduce\(\(acc, c\) => acc \+ c\.monto, 0\)/g,
    comoSeArregla: "Sumar montoPagado.",
  },
  {
    pregunta: 370,
    nombre: "Un tope que comparte el salón",
    porque: "La barra cortaba a todos en el wifi del salón (robot, vuelta 57, 4/12/2026).",
    buscar: /scope: 'bar-media-upload',\s+identity: fiestaId,/g,
    comoSeArregla: "Contar por invitado y poner un techo de la fiesta sin la dirección.",
  },
  {
    pregunta: 371,
    nombre: "Una carpeta privada fuera de la lista",
    porque: "Los contratos laborales caían en el caso general (robot, vuelta 57, 4/12/2026).",
    buscar: /const SUELDOS_PREFIXES = \[\s+'backups\/',\s+'sueldos\/',\s+'recibos-sueldo\/',\s+\];/g,
    comoSeArregla: "Sumar la carpeta a la lista que le corresponde.",
  },
  {
    pregunta: 372,
    nombre: "Un valor por defecto que pisa lo elegido",
    porque: "El celíaco se borraba al editar (robot, vuelta 58, 4/12/2026).",
    buscar: /isCeliac: invitadoActualizado\.dietaryRestriction !== undefined/g,
    comoSeArregla: "Que mande lo que eligió la persona.",
  },
  {
    pregunta: 373,
    nombre: "Una acción de fiesta con sólo sesión",
    porque: "La configuración de fiestas ajenas (robot, vuelta 58, 4/12/2026).",
    buscar: /export async function updateConfiguracion\(fiestaId: string, config: ConfigEventoDataStorage\) \{\s+await requireAppSession\(\);\s+return/g,
    comoSeArregla: "Pedir que sea del equipo de esa fiesta.",
  },
  {
    pregunta: 374,
    nombre: "Un correo de ingreso que edita cualquiera",
    porque: "Un operador se ponía el correo de otro (robot, vuelta 58, 4/12/2026).",
    buscar: /empleadoToSave\.googleWorkspaceEmail = String\(empleadoData\.get\('googleWorkspaceEmail'\) \?\? ''\);/g,
    comoSeArregla: "Pedir ADMINISTRACION y que el correo sea único.",
  },
  {
    pregunta: 375,
    nombre: "Una cola que descarta por el texto del error",
    porque: "El pedido sin señal se tiraba (robot, vuelta 58, 4/12/2026).",
    buscar: /!\/red\|conexi\|timeout\|fetch\|internet\|demasiados intentos\|l\[ií\]mite\/i\.test\(errText\)/g,
    comoSeArregla: "Descartar sólo con una marca de rechazo definitivo.",
  },
  {
    pregunta: 376,
    nombre: "Al equipo, la fiesta cruda",
    porque: "La secretaria recibía sueldos y costos (robot, vuelta 59, 4/12/2026).",
    buscar: /return \(await quienEsElEquipo\(\)\)\((elegida|fiesta)\) \? \1 : paraAfuera\(\1\);/g,
    comoSeArregla: "Recortar por perfil también al equipo.",
  },
  {
    pregunta: 377,
    nombre: "Un catch que deja sin novedades",
    porque: "El vigilante de publicidad sin leer Meta (robot, vuelta 59, 4/12/2026).",
    buscar: /hallazgos\.push\(`Error al consultar métricas de Meta: /g,
    comoSeArregla: "Marcar el registro como error.",
  },
  {
    pregunta: 378,
    nombre: "Meses sumados sin fijar el día",
    porque: "Dentro de dos meses daba mal el 31 (robot, vuelta 59, 4/12/2026).",
    buscar: /const d = new Date\(\);\s+d\.setMonth\(d\.getMonth\(\) \+ 2\);/g,
    comoSeArregla: "Fijar el día en 1 antes de sumar.",
  },
  {
    pregunta: 379,
    nombre: "Un plazo que corta al empezar el día",
    porque: "El invitado no podía cancelar el día del texto (robot, vuelta 59, 4/12/2026).",
    buscar: /cancellationDeadline\?\.setDate\(cancellationDeadline\.getDate\(\) - 7\);/g,
    comoSeArregla: "Cortar al final del día en Uruguay.",
  },
  {
    pregunta: 380,
    nombre: "Un recibo de sueldo en archivos públicos",
    porque: "El recibo firmado quedaba público (robot, vuelta 60, 4/12/2026).",
    buscar: /formData\.append\('fiestaId', `personal-recibos\//g,
    comoSeArregla: "Subirlo privado con permiso de sueldos.",
  },
  {
    pregunta: 381,
    nombre: "Un botón para todos y una acción para algunos",
    porque: "Ejecutar ahora en tareas sin camino (robot, vuelta 60, 4/12/2026).",
    buscar: /return \{ success: false, error: 'Tarea no reconocida\.' \};/g,
    comoSeArregla: "Mostrar el botón sólo donde hay camino.",
  },
  {
    pregunta: 382,
    nombre: "Un todo al día que no mira errores",
    porque: "Poner al día con tareas fallidas (robot, vuelta 60, 4/12/2026).",
    buscar: /text: 'Todas las tareas automáticas desatendidas están al día\.'/g,
    comoSeArregla: "Mostrar los errores.",
  },
  {
    pregunta: 383,
    nombre: "Un registro entero guardado por un campo",
    porque: "El stock volvía atrás desde un menú (robot, vuelta 61, 4/12/2026).",
    buscar: /const updatedInsumo = \{ \.\.\.catalogItem, valorUnitarioEstimado:/g,
    comoSeArregla: "Mandar sólo el campo que cambió.",
  },
  {
    pregunta: 384,
    nombre: "Una lista reemplazada entera",
    porque: "Los platos se borraban entre dos (robot, vuelta 61, 4/12/2026).",
    buscar: /siguiente\.items = cleanItems;/g,
    comoSeArregla: "Mezclar por elemento con la lista que se leyó.",
  },
  {
    pregunta: 385,
    nombre: "Un camino que saltea el permiso",
    porque: "Publicar ahora sin el permiso de la foto (robot, vuelta 61, 4/12/2026).",
    buscar: /const permiso = await requirePermiso\(PERMISOS\.CRM\);\s+if \(!permiso\.ok\) return \{ success: false, error: permiso\.error \};\s+const result = await publishPostInternal\(postId\);/g,
    comoSeArregla: "Mirar el mismo permiso en los dos caminos.",
  },
  {
    pregunta: 386,
    nombre: "Datos de caras que viajan al navegador",
    porque: "Los vectores de las caras salían con el enlace del muro (robot, vuelta 62, 4/12/2026).",
    buscar: /fiesta\.carasIndexadas\?\.length \? fiesta\.carasIndexadas : undefined/g,
    comoSeArregla: "Comparar en el servidor y mandar sólo el resultado.",
  },
  {
    pregunta: 387,
    nombre: "El mismo conteo con dos reglas",
    porque: "Cuántos somos no contaba los mozos que sí pone la lista de la fiesta (robot, vuelta 63, 4/12/2026).",
    buscar: /cocina\.chef \+ cocina\.ayudantes \+ utilerosPorInvitados\(invitados\) \+ barmanPorInvitados\(invitados\)\.cantidad;/g,
    comoSeArregla: "Usar las mismas funciones que arman la lista.",
  },
  {
    pregunta: 388,
    nombre: "Un número inventado cuando falta el dato",
    porque: "El asistente guardaba 100 invitados si el prospecto no lo dijo (robot, vuelta 63, 4/12/2026).",
    buscar: /invitados:\s*Number\([\w.]+\)\s*\|\|\s*\d{2,}/g,
    comoSeArregla: "Dejar el campo vacío y preguntar.",
  },
  {
    pregunta: 389,
    nombre: "Una fecha con hora leída por sus primeros diez caracteres",
    porque: "La fecha de firma del contrato salía corrida un día después de las 21:00 (robot, vuelta 63, 4/12/2026).",
    buscar: /parseDateUruguay\(vars\.fechaFirma\)/g,
    comoSeArregla: "Pasar la hora a Uruguay antes de tomar el día.",
  },
  {
    pregunta: 390,
    nombre: "Una lectura que filtra por un permiso general",
    porque: "El operador leía los chats del asistente contable y del comercial (robot, vuelta 63, 4/12/2026).",
    buscar: /await requirePermisoAlguno\(\.\.\.PERMISOS_MULTIAGENTE\);\s+return listMultiAgentChatSessions\(input\);/g,
    comoSeArregla: "Filtrar por el permiso del dueño del dato.",
  },
  {
    pregunta: 391,
    nombre: "Un aviso con el enlace que manda el que llama",
    porque: "Cualquiera del equipo le mandaba al dueño un aviso con un enlace de afuera (robot, vuelta 63, 4/12/2026).",
    buscar: /href:\s*input\.href\s*\|\|/g,
    comoSeArregla: "Aceptar sólo enlaces internos.",
  },
  {
    pregunta: 392,
    nombre: "Guardar la lista entera con la copia de la pantalla",
    porque: "Guardar la música borraba las canciones que el cliente agregó desde el portal (robot, vuelta 63, 4/12/2026).",
    buscar: /listaMusicaPortal:\s*\{\s*\.\.\.listaMusica,/g,
    comoSeArregla: "Juntar con lo que ya está guardado.",
  },
  {
    pregunta: 202,
    nombre: 'El control que deja pasar si tarda',
    porque: 'El filtro de contactos personales contestaba "no bloquear" cuando tardaba y el número personal entraba al CRM (auditoría externa 21/11/2026).',
    buscar: /\.catch\(\s*\(\)\s*=>\s*\(\{\s*bloquear\s*:\s*false/g,
    comoSeArregla: 'Si el control no contesta, no se deja pasar: se anota para revisar.',
  },
  {
    pregunta: 203,
    nombre: 'La búsqueda con un nombre que puede venir vacío',
    porque: 'Un nombre vacío coincide con todos y se elige el primero: el presupuesto o la factura de otro cliente (auditoría externa 21/11/2026, IA-01).',
    buscar: /\.includes\(\(\s*[\w.?]+\s*\|\|\s*''\s*\)(?:\.toLowerCase\(\))?\)/g,
    comoSeArregla: 'Exigir el nombre y una sola coincidencia (unoSoloPorNombre en assistant.ts, elegirPresupuestoPedido en encargado.ts).',
  },
  {
    pregunta: 187,
    nombre: 'La ganancia calculada sin el personal asignado',
    porque: 'Un sueldo cargado a mano en una fiesta sin presupuesto no entraba en la ganancia: la cuenta no recibía fiesta.personalAsignado (auditoría 18/11/2026, C18-01).',
    buscar: /calcularGananciaDeEvento\(\s*[^,()]+,\s*[^,()]+(?:,\s*[^,()]+)?\s*\)/g,
    comoSeArregla: 'Pasar fiesta.personalAsignado (y los puestos, si están) como cuarto y quinto dato.',
  },
];

/**
 * Preguntas del método que no tienen una forma buscable con una expresión: cada una nombra el
 * control que la cubre. Si no se puede nombrar ninguno, la pregunta no está terminada.
 */
const PREGUNTAS_QUE_NO_SE_PUEDEN_ESCANEAR = {
  165: 'Personas con fracción: comprobar de la orden 316 (Math.floor en el simulador) y prueba del servidor.',
  166: 'Importes en cero en algo pagado: src/__tests__/la-contabilidad-no-acepta-montos-falsos.test.ts.',
  167: 'Rechazar un cobro confirmado: src/__tests__/la-plata-no-se-pierde-entre-servidores.test.ts.',
  168: 'Contadores de alertas: prueba de la orden 317 (el-centro-de-alertas-cuenta-lo-del-panel).',
  169: 'Guardado antes de guardar: comprobar de la orden 317 (Sin guardar todavía en MenuForm).',
  170: 'Tablero sin definición: src/__tests__/la-contabilidad-no-acepta-montos-falsos.test.ts y orden 317 bloque 2.',
  171: 'Margen de un peso: src/__tests__/la-contabilidad-no-acepta-montos-falsos.test.ts (cobro de $1.201 sobre $1.200).',
  172: 'Pagada con cero cobrado: src/__tests__/la-contabilidad-no-acepta-montos-falsos.test.ts.',
  173: 'Precio de venta como costo: src/__tests__/la-contabilidad-no-acepta-montos-falsos.test.ts (ganancia de la fiesta).',
  174: 'Hora sacada de la fecha: prueba de la orden 318 (la-hora-del-evento-no-se-inventa).',
  175: 'Modificar que arranca vacío: prueba de la orden 318 (modificar-confirmacion-trae-lo-respondido).',
  176: 'Estado vs regla: src/__tests__/el-asistente-dice-si-escribe.test.ts.',
  177: 'Promesa de sumar solo: src/__tests__/la-contabilidad-no-acepta-montos-falsos.test.ts (menú en la lista de compras).',
  178: 'Totales con archivados: src/__tests__/la-contabilidad-no-acepta-montos-falsos.test.ts (propuestas activas).',
  179: 'Guardado que no queda: pruebas de la orden 319 (editar-empleado-se-guarda, el-salon-nuevo-se-crea).',
  182: 'Total y detalle: src/__tests__/el-plan-y-el-contrato-dicen-lo-mismo.test.ts (cobrosDelRecibo).',
  184: 'Marcadores por pantalla: src/__tests__/el-plan-y-el-contrato-dicen-lo-mismo.test.ts (anexo sin huecos).',
  185: 'Arreglo que no corre en el caso: src/__tests__/compras-con-menu-y-sin-presupuesto.test.ts (caso sin presupuesto).',
  197: 'Pantalla borrada que usaba un cliente: src/__tests__/una-redireccion-no-tapa-una-pantalla.test.ts y la prueba de direcciones viejas de la orden 322.',
  193: 'Cálculo con negativos: comprobar de YA-RESUELTO (consumoValido en el afinador de tragos).',
  194: 'Alta contra edición: comprobar de YA-RESUELTO (step any en el alta y la edición del insumo).',
  198: 'Auditor que pasa como administrador: src/__tests__/auditoria-externa-21-11-quien-toca-que.test.ts.',
  200: 'Sumas de plata con fiestas de muestra: src/__tests__/auditoria-21-11-plata.test.ts (orden 333, bloque 1).',
  201: 'Sin conexión o enviado ante un no del servidor: src/__tests__/auditoria-21-11-entrar-y-portal.test.ts (orden 333).',
  204: 'Pregunta tomada como orden: la prueba que pide la orden 333, bloque 9 (src/__tests__/auditoria-21-11-ia.test.ts).',
  210: 'Comportamiento que no es un texto fijo; lo cubren las pruebas que pide la orden 336 (Una lectura que falla, ¿puede terminar b).',
  213: 'Comportamiento que no es un texto fijo; lo cubren las pruebas que pide la orden 336 (Lo que gasta IA paga, ¿pasa por el tope ).',
  219: 'Agregar antes de confirmar es un comportamiento: lo cubre tests/e2e de la orden 338 (carta de tragos, cancelar no deja nada).',
  225: 'Lo guardado para volver que nadie lee cruza archivos: lo cubre tests/e2e/la-presentacion-led-no-pierde-la-propuesta.spec.ts (orden 338).',
  230: 'Un estado que nunca se cierra con el tiempo es un comportamiento: lo cubre tests/e2e/la-cuarta-auditoria-del-25-11.spec.ts (cita de ayer, orden 355).',
  234: 'Que un permiso se mire al ejecutar y no sólo al programar es un comportamiento: lo cubre src/__tests__/redes-mira-el-permiso-al-publicar.test.ts (orden 361).',
  236: 'Que la rama "ya existía" haga lo mismo que la rama "lo creé" es un comportamiento: lo cubre src/__tests__/el-reintento-del-contrato-engancha-la-sena.test.ts (orden 363).',
  237: 'Que la misma plata se lea de un solo libro en todas las pantallas es un comportamiento: lo cubre src/__tests__/una-cuota-cobrada-se-ve-en-todos-lados.test.ts (orden 364).',
  240: 'Que dos fallas distintas no compartan el mismo aviso es un comportamiento: lo cubre tests/e2e/la-impresion-fallida-no-dice-foto-perdida.spec.ts (orden 366).',
  242: 'Que una tarea que junta varias no se marque corrida si una de adentro falló es un comportamiento: lo cubre src/__tests__/una-tarea-con-un-agente-caido-no-figura-corrida.test.ts (orden 367).',
  245: 'Que algo calculado una vez se recalcule cuando cambia lo que lo origina es un comportamiento: lo cubre src/__tests__/el-personal-sigue-a-los-invitados.test.ts (orden 370).',
  246: 'Que lo escrito en un lugar privado no termine en una lista pública es un comportamiento: lo cubre src/__tests__/la-consulta-del-cliente-no-va-al-chat.test.ts (orden 370).',
  247: 'Que un envío con respuesta "no sé si llegó" se anote como enviado es un comportamiento: lo cubre src/__tests__/las-fotos-por-whatsapp-no-se-repiten.test.ts (orden 371).',
  259: 'Que una alerta no cuente fiestas de prueba o pasadas es un comportamiento: lo cubre src/__tests__/las-alertas-no-cuentan-pruebas-ni-pasadas.test.ts (orden 383).',
  265: 'Que un interruptor llegue a todos los canales es un comportamiento: lo cubre src/__tests__/el-bot-respeta-mostrar-precios.test.ts (orden 385).',
  266: 'Que un panel mande sólo lo que cambió es un comportamiento: lo cubre src/__tests__/guardar-entretenimiento-no-pisa.test.ts (orden 385).',
  267: 'Que un costo se recalcule en el servidor es un comportamiento: lo cubre src/__tests__/el-costo-de-la-decoracion-sale-del-catalogo.test.ts (orden 386).',
  269: 'Que el escalón de redondeo esté en la unidad de la suma es una cuenta: lo cubre src/__tests__/la-docena-se-redondea-en-docenas.test.ts (orden 387).',
  270: 'Que un guardado público no pise lo que el formulario no mostró es un comportamiento: lo cubre src/__tests__/confirmar-no-borra-el-celiaco.test.ts (orden 387).',
  271: 'Que una lectura fallida no se guarde encima es un comportamiento: lo cubre src/__tests__/las-plantillas-no-se-pisan.test.ts (orden 388).',
  274: 'Que una respuesta pública sin filtro no devuelva los datos de todos es un comportamiento: lo cubre src/__tests__/la-cola-de-impresion-sin-nombres.test.ts (orden 389).',
  276: 'Que una fecha de calendario no se corra dos veces es una cuenta: lo cubre src/__tests__/la-cuota-vence-el-dia-que-vence.test.ts (orden 390).',
  277: 'Que lo que escribe el cliente lo lea alguien cruza archivos: lo cubre la orden 390 (notas del cliente en portal-cliente.tsx) y su barrido.',
  279: 'Que el mismo dato use un solo archivo cruza archivos: lo cubre src/__tests__/las-publicaciones-viven-en-un-archivo.test.ts (orden 391).',
  280: 'Que se mande sólo lo que la persona escribió es un comportamiento: lo cubre src/__tests__/el-cierre-manda-solo-lo-contado.test.ts (orden 392).',
  281: 'Que el texto se compare sin acentos depende de la palabra: lo cubre src/__tests__/la-planilla-entiende-el-celiaco-con-tilde.test.ts (orden 393) y el barrido de la orden.',
  282: 'Que el servidor sepa hacer lo que ofrece cada botón es un comportamiento: lo cubre src/__tests__/todas-las-tareas-se-pueden-correr.test.ts (orden 394).',
  283: 'Que un dato de salud no salga para afuera es un comportamiento: lo cubre src/__tests__/la-salud-de-los-invitados-no-sale.test.ts (orden 394).',
  257: 'Que se miren las dos versiones de una receta es un comportamiento: lo cubre src/__tests__/el-cierre-cuenta-lo-sin-alcohol.test.ts (orden 376).',
  252: 'Que la cifra de la pantalla y la del servidor coincidan es una cuenta: lo cubre src/__tests__/el-extra-del-portal-cuesta-lo-mismo.test.ts (orden 375).',
  253: 'Que la corrida vea lo que ella misma preparó es un comportamiento: lo cubre src/__tests__/un-recordatorio-por-cliente-por-corrida.test.ts (orden 375).',
  254: 'Que un control sin su dato deje marca es un comportamiento: lo cubre src/__tests__/la-llegada-sin-ubicacion-queda-sin-verificar.test.ts (orden 375).',
  251: 'Que al juntar renglones el resultado no dependa del orden es un comportamiento: lo cubre src/__tests__/la-lista-de-compras-entiende-la-docena.test.ts (orden 374).',
  248: 'Que un archivo se entregue según el tipo de documento y el permiso es un comportamiento: lo cubre src/__tests__/los-documentos-de-plata-no-los-baja-el-operador.test.ts (orden 372).',
  227: 'Comparar dos fórmulas sobre los datos es una medición, no un texto: lo cubre src/__tests__/el-costo-del-plato-no-sale-mil-veces-mas-caro.test.ts.',
  226: 'Lo de prueba en lo público es un dato, no un texto: lo cubre src/__tests__/auditoria-338-plata-y-lo-publico.test.ts (orden 338).',
  215: 'Lectura recortada que después pide lo recortado: es el camino de los datos, no un texto; lo cubre la prueba los-accesos-de-afuera-llegan de la orden 337.',
  207: 'Mirar que escribe: src/__tests__/mirar-no-escribe.test.ts (lectura de fiestas y reparación de presupuestos); el resto lo barre la orden 335.',
  208: 'Un botón que no llega a su función es un comportamiento en pantalla: lo cubren las pruebas de clic de la orden 335.',
  209: 'Cuenta regresiva sin la hora: la prueba con reloj fijo de la orden 335 (la-cuenta-regresiva-usa-la-hora).',
  206: 'Redirección que lleva a otra redirección: src/__tests__/una-redireccion-no-lleva-a-otra-redireccion.test.ts (mira todo next.config.js).',
  205: 'Error de lectura mostrado como normalidad: la prueba que pide la orden 333, bloque 9 (auditoria-21-11-ia.test.ts).',
  195: 'Datos como conceptos: src/__tests__/cierre-de-ronda-18-11.test.ts (Adultos y Niños no son artículos).',
  190: 'Período al revés: src/__tests__/un-solo-numero-de-plata.test.ts (inicio posterior al fin).',
  188: 'Suspendidas como activas: comprobar de la orden 320 (suspendid en recursos-multi-evento).',
  189: 'Listo con un paso fallado: orden 320 bloque 6 (resumen del modo automático del editor).',
  163: 'Cuotas con otra base que el precio: e2e el-simulador-no-muestra-el-ajuste (orden 316 bloque 1).',
  164: 'Cola local contada como envío: prueba del buzón de la orden 316 bloque 2.',
  160: 'Botones sin cartel de éxito o error: pruebas de navegador de la orden 315 (foto, buzón, RSVP).',
  161: 'Capa que se queda con el clic: regla del recorrido de la orden 313.',
  162: 'Enlace de prueba a un dato que no existe: comprobar de la orden 315 (sin inv_1 en la consola).',
  157: 'Símbolos rotos: check:acentos con el patrón nuevo (orden 312 bloque 1).',
  158: 'Cabeceras que no apilan: pruebas de navegador a 320/390/820 (orden 312 bloque 4).',
  159: 'Reloj que no corre: prueba con reloj falso del simulador (orden 312 bloque 5).',
  153: 'Datos personales en el repositorio: prueba el-repositorio-no-lleva-datos-personales (orden 311).',
  154: 'Cantidades negativas: prueba de navegador del presupuesto manual (orden 311 bloque 2).',
  155: 'Horas sin zona: comprobar de la orden 311 (America/Montevideo en Mi Día).',
  156: 'Acceso que abre otra pantalla: comprobar de la orden 311 (budget-display).',
  148: 'Conteos anunciados: orden 310 bloque 4, prueba del catálogo que cuenta la lista real.',
  149: 'La DEMO fuera de alertas: comprobar de la orden 310 (esFiestaDemo en cada acción).',
  150: 'Mismo dato, misma función: orden 310 bloque 2.',
  151: 'Horario de la fiesta: comprobar de la orden 310 (horaFin en google-calendar-sync).',
  152: 'Listas que bajan de golpe: orden 310 bloque 1, conteo contra respaldos.',
  146: 'Botones que borran a la vista: prueba lo-que-borra-no-se-ve-para-el-auditor (orden 308).',
  147: 'Portal con la sesión del equipo: prueba el-contrato-abre-con-la-sesion-del-equipo (orden 308).',
  145: 'Reemplazos de servicios pagos: pruebas test_fotos_edita_cada_foto y test_fotos_cara_principal (orden 307).',
  143: 'Etiquetas de plata que dicen otra cosa: prueba la-contabilidad-dice-lo-que-cuenta (orden 301).',
  144: 'Cobros con la fecha real: tests/firebase/poner-al-dia-guarda-la-fecha-real.test.ts (orden 301) y poner-al-dia-no-marca-cobros-solo.',
  137: 'Lo que se limpia en una pantalla y no en las otras: prueba cada-fiesta-se-cuenta-una-vez (orden 305), con la lectura central en getFiestas.',
  139: 'Pantallas del portal sin sesión: prueba el-portal-y-los-recuerdos-piden-al-cliente (orden 303), que recorre decoración, moodboard, mesas y recuerdos.',
  140: 'Promesas de la IA: prueba sofia-no-improvisa-paquetes-ni-fechas (orden 304).',
  141: 'Ejemplos que no dan resultado: prueba el-buscador-encuentra-lo-que-sugiere (orden 306).',
  142: 'Demostraciones contadas como reales: prueba cada-fiesta-se-cuenta-una-vez (orden 305, bloque 2).',
  117: 'Las fechas que salen a Google Calendar o a un .ics: prueba de la orden 285 (calendar-links con ctz).',
  118: 'Botones que arman enlaces con un dato guardado: el recorrido de pantallas abre cada destino.',
  119: 'Pantallas de estado que dicen "listo": prueba el-control-del-respaldo-mira-si-anda (orden 286).',
  120: 'Tareas que fallan seguido sin avisar: prueba el-respaldo-que-falla-avisa (orden 286) y tareas-no-marcan-exito-al-fallar.',
  122: 'Estados "subido" sin comprobar del otro lado: prueba test_wfolio_no_dice_subido_sin_ver (orden 288).',
  123: 'Forma esperada contra forma guardada: src/__tests__/el-respaldo-espera-la-forma-que-se-guarda.test.ts.',
  125: 'IA que cae al respaldo sin avisar: prueba la-ia-que-cae-al-respaldo-avisa (orden 291), con la anotación de raíz en genkit.',
  126: 'Lo que incluye un paquete sale de los datos: prueba sofia-no-inventa-los-paquetes (orden 291).',
  130: 'Destinos que no existen: src/__tests__/ningun-enlace-lleva-a-una-pagina-que-no-existe.test.ts revisa todos en cada publicación.',
  131: 'Gasto de IA sin freno antes: prueba el-asistente-frena-antes-de-gastar (orden 294).',
  132: 'Fechas pasadas desde afuera: prueba de public-simulator-persistence (servidor) y el-simulador-no-ofrece-dias-pasados (orden 295).',
  129: 'Pruebas contra la base de verdad: lo exige src/__tests__/lo-que-guarda-se-prueba-contra-la-base.test.ts con docs/ida-y-vuelta-pendientes.json.',
  133: 'Lo accesorio no tumba la respuesta: src/__tests__/el-auditor-prueba-la-ia-sin-guardar.test.ts (registrarConsumoIA no lanza nunca).',
  134: 'Lo generado al compilar llega al paquete publicado: scripts/copiar-pwa-al-standalone.mjs frena la compilación, con src/__tests__/el-modo-sin-conexion-llega-a-la-version-publicada.test.ts.',
  136: 'Testimonios y demostraciones reales: src/__tests__/la-web-no-inventa-testimonios.test.ts (orden 297).',
  127: 'Bajas que no llegan a la base: raíz en firebase-sync, pruebas borrar-el-ultimo-queda-borrado y sacar-un-dato-lo-saca-de-la-base (orden 292).',
};


const soloLoQueCambio = process.argv.includes('--lo-que-cambio');

function loQueCambio() {
  const base = spawnSync('git merge-base HEAD origin/main', { shell: true, encoding: 'utf8' }).stdout.trim();
  if (!base) return null;
  const salida = spawnSync(`git diff --name-only ${base} HEAD; git diff --name-only HEAD; git ls-files --others --exclude-standard`, { shell: true, encoding: 'utf8' }).stdout || '';
  return new Set(salida.split('\n').map((l) => l.trim()).filter(Boolean));
}

const cambiados = soloLoQueCambio ? loQueCambio() : null;
const hallazgos = [];

for (const carpeta of CARPETAS) {
  for (const archivo of archivos(join(RAIZ, carpeta))) {
    const texto = readFileSync(join(RAIZ, archivo), 'utf8');
    for (const forma of FORMAS) {
      forma.buscar.lastIndex = 0;
      let encontrado;
      while ((encontrado = forma.buscar.exec(texto)) !== null) {
        const linea = texto.slice(0, encontrado.index).split('\n').length;
        // LA PUERTA DE ESCAPE, Y PIDE UN MOTIVO ESCRITO.
        // A veces esta bien ignorar una falla —que no suene la musica de fondo no rompe nada—.
        // Pero "esta bien" hay que poder decirlo con palabras: si no se escribe el motivo, el
        // control lo cuenta. Eso es lo que separa una decision de un descuido.
        const renglones = texto.split('\n');
        const contexto = renglones.slice(Math.max(0, linea - 4), linea).join('\n');
        if (/no pasa nada si falla:/i.test(contexto)) continue;
        hallazgos.push({ archivo, linea, forma, esNuevo: cambiados ? cambiados.has(archivo) : false });
      }
    }
  }
}

const aMirar = soloLoQueCambio ? hallazgos.filter((h) => h.esNuevo) : hallazgos;

if (aMirar.length === 0) {
  console.log(`Las formas que mienten: ninguna${soloLoQueCambio ? ' en lo que cambió' : ''}.`);
  process.exit(0);
}

console.log(`\nLAS FORMAS QUE MIENTEN — ${aMirar.length} lugar(es)${soloLoQueCambio ? ' en lo que cambió' : ''}:\n`);
console.log('  Si en algun caso esta bien ignorar la falla, se escribe el motivo en un comentario');
console.log('  que empiece con "no pasa nada si falla:" y este control lo deja pasar.\n');
for (const forma of FORMAS) {
  const suyos = aMirar.filter((h) => h.forma === forma);
  if (suyos.length === 0) continue;
  console.log(`  ${forma.nombre} — ${suyos.length}`);
  console.log(`    ${forma.porque}`);
  console.log(`    Se arregla asi: ${forma.comoSeArregla}`);
  for (const h of suyos.slice(0, 12)) console.log(`      ${h.archivo}:${h.linea}`);
  if (suyos.length > 12) console.log(`      ...y ${suyos.length - 12} mas`);
  console.log('');
}

process.exit(soloLoQueCambio ? 1 : 0);

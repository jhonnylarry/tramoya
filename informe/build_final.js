// Informe final de Tramoya: Examen Final Transversal y Evaluación Parcial N°3 (mismo contenido, distinta portada).
// Uso: node build_final.js EFT | EP3   (genera el .docx; luego LibreOffice a PDF y python3 pages_final.py para el índice)
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, BorderStyle, ShadingType, VerticalAlign, Header, Footer, PageNumber,
  TabStopType, LeaderType, ImageRun,
} = require("docx");

const MODO = (process.argv[2] || "EFT").toUpperCase();
const ES_EFT = MODO === "EFT";
const NOMBRE = ES_EFT ? "ET_ISY1102_002D_Jonathan_Larraguibel" : "EP3_ISY1102_002D_Jonathan_Larraguibel";
const R = path.join(__dirname, "..");
const EV = path.join(R, "evidencia") + "/";
const FONT = "Arial";
const BODY = 22;                       // Arial 11
const TITLE = ES_EFT ? 28 : 24;        // EFT: títulos Arial 14; formato EP: Arial 12
const SUB = ES_EFT ? 24 : 22;
const TBL = 18;
const PAGES_F = path.join(__dirname, `pages_${MODO}.json`);
const PAGES = fs.existsSync(PAGES_F) ? JSON.parse(fs.readFileSync(PAGES_F)) : {};

// ---------- texto ----------
const run = (t, o = {}) => new TextRun({ text: t, font: FONT, size: BODY, ...o });
const p = (t, o = {}) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED, spacing: { line: 360, lineRule: "auto", after: 120 },
  children: Array.isArray(t) ? t : [run(t, o)],
});
const bl = (t) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED, spacing: { line: 360, lineRule: "auto", after: 60 }, bullet: { level: 0 },
  children: Array.isArray(t) ? t : [run(t)],
});
const bb = (k, t) => bl([run(k, { bold: true }), run(t)]);
const h1 = (t, brk = true) => new Paragraph({
  heading: HeadingLevel.HEADING_1, pageBreakBefore: brk, spacing: { before: 240, after: 160, line: 360 }, keepNext: true,
  children: [new TextRun({ text: t, font: FONT, size: TITLE, bold: true, color: "000000" })],
});
const h2 = (t) => new Paragraph({
  heading: HeadingLevel.HEADING_2, spacing: { before: 220, after: 100, line: 360 }, keepNext: true,
  children: [new TextRun({ text: t, font: FONT, size: SUB, bold: true, color: "000000" })],
});
const h3 = (t) => new Paragraph({
  spacing: { before: 140, after: 80, line: 360 }, keepNext: true,
  children: [new TextRun({ text: t, font: FONT, size: BODY, bold: true, italics: true })],
});
const code = (txt, size = 15) => txt.split("\n").map((l) => new Paragraph({
  spacing: { line: 220, after: 0 }, shading: { type: ShadingType.CLEAR, fill: "F2F2F2" },
  children: [new TextRun({ text: l === "" ? " " : l, font: "Courier New", size })],
}));
const note = (t) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED, spacing: { line: 300, after: 120 },
  children: [new TextRun({ text: t, font: FONT, size: 19, italics: true, color: "444444" })],
});
const sp = () => new Paragraph({ spacing: { after: 120 }, children: [] });

// ---------- tablas ----------
const B = { style: BorderStyle.SINGLE, size: 4, color: "808080" };
const borders = { top: B, bottom: B, left: B, right: B, insideHorizontal: B, insideVertical: B };
const COLORS = { "CRÍTICO": "C00000", GRAVE: "FFC000", MODERADO: "FFFF66", LEVE: "FFFFFF" };
const ESTADOS = { Cerrado: "C6EFCE", Conforme: "C6EFCE", "En observación": "FFEB9C", Parcial: "FFEB9C", "No verificado": "F2F2F2", Aprobado: "C6EFCE" };
function cell(t, w, o = {}) {
  const { bold = false, fill = null, color = null, align = AlignmentType.LEFT, span = 1, size = TBL } = o;
  return new TableCell({
    width: { size: w, type: WidthType.DXA }, columnSpan: span, verticalAlign: VerticalAlign.CENTER,
    shading: fill ? { type: ShadingType.CLEAR, fill } : undefined,
    margins: { top: 50, bottom: 50, left: 80, right: 80 },
    children: String(t).split("\n").map((l) => new Paragraph({
      alignment: align, spacing: { line: 240 },
      children: [new TextRun({ text: l, font: FONT, size, bold, color: color || undefined })],
    })),
  });
}
function table(headers, rows, widths, o = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const head = new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, widths[i], { bold: true, fill: "1F3864", color: "FFFFFF" })) });
  const body = rows.map((r) => new TableRow({
    cantSplit: true,
    children: r.map((v, i) => {
      if (o.sevCol === i && COLORS[v]) return cell(v, widths[i], { bold: true, fill: COLORS[v], color: v === "CRÍTICO" ? "FFFFFF" : "000000" });
      if (o.estCol === i) { const k = Object.keys(ESTADOS).find((e) => String(v).startsWith(e)); if (k) return cell(v, widths[i], { fill: ESTADOS[k] }); }
      return cell(v, widths[i], { bold: o.boldFirst && i === 0 });
    }),
  }));
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, borders, rows: [head, ...body] });
}
// imagen con tamaño proporcional leído del encabezado PNG
let nFig = 0;
function img(rel, ancho, leyenda) {
  const data = fs.readFileSync(EV + rel);
  const w = data.readUInt32BE(16), h = data.readUInt32BE(20);
  nFig += 1;
  const titulo = `Figura ${nFig}. ${leyenda}`;
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 80, after: 40 }, children: [new ImageRun({ type: "png", data, transformation: { width: ancho, height: Math.round(ancho * h / w) }, altText: { title: leyenda, description: leyenda, name: path.basename(rel) } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: titulo, font: FONT, size: 18, italics: true })] }),
  ];
}
const leer = (f) => fs.readFileSync(EV + f, "utf8").replace(/\u001b\[[0-9;]*m/g, "").replace(/\/Users\/[^ "]*?\/(src|test|coverage|e2e|scripts|sonar-project)/g, "$1").trimEnd();

// ---------- ficha de caso ----------
function ficha(c) {
  const W = [1300, 4300, 1700, 1700];
  const hd = (t, w) => cell(t, w, { bold: true, fill: "1F3864", color: "FFFFFF" });
  const rows = [
    new TableRow({ children: [hd("ID", W[0]), hd("NOMBRE", W[1]), hd("REQUERIMIENTO", W[2]), hd("TIPO / HERRAMIENTA", W[3])] }),
    new TableRow({ children: [cell(c.id, W[0], { bold: true }), cell(c.nombre, W[1]), cell(c.req, W[2]), cell(c.tipo, W[3])] }),
  ];
  const campo = (k, v) => {
    rows.push(new TableRow({ cantSplit: true, children: [cell(k, 9000, { bold: true, fill: "D9E2F3", span: 4 })] }));
    rows.push(new TableRow({ cantSplit: true, children: [cell(v, 9000, { span: 4 })] }));
  };
  campo("JUSTIFICACIÓN DE NEGOCIO", c.negocio); campo("PRECONDICIONES", c.pre); campo("PASOS", c.pasos);
  campo("DATOS DE PRUEBA", c.datos); campo("RESULTADO ESPERADO / CRITERIO DE ACEPTACIÓN", c.esperado); campo("RESULTADO OBTENIDO", c.obtenido);
  return [new Table({ width: { size: 9000, type: WidthType.DXA }, columnWidths: W, borders, rows }), sp()];
}

// ---------- datos de SonarQube (CI) ----------
function sonar() {
  const f = EV + "sonarqube/medidas.json";
  if (!fs.existsSync(f)) return null;
  const m = Object.fromEntries(JSON.parse(fs.readFileSync(f)).component.measures.map((x) => [x.metric, x.value]));
  const letra = (v) => "ABCDE"[Math.round(Number(v)) - 1];
  let puerta = "sin dato", version = "";
  try { puerta = JSON.parse(fs.readFileSync(EV + "sonarqube/puerta.json")).projectStatus.status; } catch { /* sin archivo */ }
  try { version = fs.readFileSync(EV + "sonarqube/version.txt", "utf8").trim(); } catch { /* sin archivo */ }
  let issues = [];
  try { issues = JSON.parse(fs.readFileSync(EV + "sonarqube/issues.json")).issues.filter((i) => i.status === "OPEN"); } catch { /* sin archivo */ }
  return { seg: letra(m.security_rating), fia: letra(m.reliability_rating), man: letra(m.sqale_rating), vul: m.vulnerabilities, bugs: m.bugs, smells: m.code_smells, hot: m.security_hotspots, cov: m.coverage, dup: m.duplicated_lines_density, ncloc: m.ncloc, puerta, version, issues };
}
const SQ = sonar();
const sqTxt = SQ ? `seguridad ${SQ.seg}, fiabilidad ${SQ.fia}, mantenibilidad ${SQ.man}, ${SQ.vul} vulnerabilidades, ${SQ.bugs} bugs, ${SQ.hot} hotspots, cobertura ${String(SQ.cov).replace(".", ",")} %, puerta de calidad ${SQ.puerta}` : "resultado pendiente";

// ================= PORTADA =================
const portada = [
  new Paragraph({ spacing: { before: 400, after: 0 }, children: [new TextRun({ text: "DuocUC", font: FONT, size: 40, bold: true, color: "F2A900" }), new TextRun({ text: "   |   Escuela de Informática y Telecomunicaciones", font: FONT, size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 1800, after: 160 }, children: [new TextRun({ text: ES_EFT ? "EXAMEN FINAL TRANSVERSAL" : "EVALUACIÓN PARCIAL N°3", font: FONT, size: 36, bold: true, color: "1F3864" })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: "Informe de seguridad y calidad en el desarrollo de software", font: FONT, size: 30, bold: true })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 2000 }, children: [new TextRun({ text: "Tramoya: plataforma de gestión de eventos para productoras. Verificación final, automatización DevSecOps y plan de mantenimiento", font: FONT, size: 24 })] }),
  new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: "Asignatura: ISY1102 - Seguridad y calidad en el desarrollo de software", font: FONT, size: 22, bold: true })] }),
  new Paragraph({ spacing: { after: 60 }, children: [run("Nombre completo: Jonathan Larraguibel")] }),
  new Paragraph({ spacing: { after: 60 }, children: [run("Carrera: Ingeniería en Informática")] }),
  new Paragraph({ spacing: { after: 60 }, children: [run("Sección: 002D")] }),
  new Paragraph({ spacing: { after: 60 }, children: [run("Docente: Erwin Enrique Aguilera Segura")] }),
  new Paragraph({ spacing: { after: 60 }, children: [run("Fecha: 01-12-2026")] }),
];

// ================= ÍNDICE =================
const IDX = [
  ["1", "1. Introducción y contexto"], ["1.1", "1.1 Contexto del software evaluado"], ["1.2", "1.2 Propósito y estructura del informe"], ["1.3", "1.3 Origen del código y alcance"], ["1.4", "1.4 Puntos de evaluaciones anteriores y ajustes"],
  ["2", "2. Clasificación de requerimientos"], ["2.1", "2.1 Requerimientos por tipo y característica de calidad"], ["2.2", "2.2 Requerimientos de seguridad, normativos y legales"],
  ["3", "3. Ajustes del plan de pruebas"], ["3.1", "3.1 Reajuste de la estrategia"], ["3.2", "3.2 Enfoques de seguridad aplicados"], ["3.3", "3.3 Herramientas: configuración y justificación"], ["3.4", "3.4 Reajuste de pruebas y criterios de aceptación"],
  ["4", "4. Diseño de casos de prueba"], ["4.1", "4.1 Catálogo y cobertura"], ["4.2", "4.2 Casos detallados"], ["4.3", "4.3 Trazabilidad con el ERS"],
  ["5", "5. Ejecución"], ["5.1", "5.1 Entorno de ejecución"], ["5.2", "5.2 Automatización: pipeline DevSecOps"], ["5.3", "5.3 Ejecución por herramienta"],
  ["6", "6. Resultados, evidencias y capturas"], ["6.1", "6.1 Resumen de resultados"], ["6.2", "6.2 Incidentes y su clasificación"], ["6.3", "6.3 Mitigaciones aplicadas"], ["6.4", "6.4 Certificación final"],
  ["7", "7. Propuesta de mejora"], ["7.1", "7.1 Mejoras pendientes priorizadas"], ["7.2", "7.2 Plan de mantenimiento"], ["7.3", "7.3 Propuestas para preservar la calidad y el cumplimiento legal"],
  ["8", "8. Conclusiones"], ["9", "9. Anexos"],
];
const idxLine = (k, t) => new Paragraph({
  spacing: { line: 300, after: 20 }, indent: { left: k.includes(".") ? 360 : 0 },
  tabStops: [{ type: TabStopType.RIGHT, position: 9000, leader: LeaderType.DOT }],
  children: [new TextRun({ text: t, font: FONT, size: BODY, bold: !k.includes(".") }), new TextRun({ text: `\t${PAGES[k] || ""}`, font: FONT, size: BODY })],
});
const indice = [h1("ÍNDICE"), ...IDX.map(([k, t]) => idxLine(k, t))];

// ================= 1. INTRODUCCIÓN =================
const s1 = [
  h1("1. Introducción y contexto"),
  h2("1.1 Contexto del software evaluado"),
  p("Tramoya es una plataforma web para productoras de eventos pequeñas (ferias, conciertos, matrimonios y eventos corporativos). Permite registrar a los clientes organizadores con su RUT, crear los eventos que contratan con fecha, recinto, aforo y monto en pesos, adjuntar la cotización y el contrato en PDF, confirmar el evento, compartir la cotización con el cliente mediante un enlace temporal y auditar las acciones críticas. Cada productora trabaja aislada de las demás, con dos roles: administrador (acceso completo) y coordinador (solo consulta)."),
  p("El producto maneja datos personales de terceros (nombre, RUT, correo y teléfono de los clientes) e información comercial sensible (montos y contratos firmados). Por eso un defecto de seguridad no es solo un problema técnico: expone a la productora a reclamos de sus clientes y a las obligaciones de la Ley 19.628 y de la Ley 21.719, cuya vigencia plena comienza en diciembre de 2026. Un defecto funcional también tiene costo directo: un recinto reservado dos veces el mismo día o un evento confirmado sin contrato firmado son pérdidas concretas para el negocio."),
  p("Stack: API REST en Node.js con Express 4.22.3, base de datos SQLite embebida (node:sqlite), autenticación JWT HS256, contraseñas con bcrypt, subida de archivos con multer, cifrado AES-256-GCM de documentos y frontend React 19 con Vite. Se despliega en un contenedor Docker con usuario sin privilegios. El código, las pruebas y la evidencia están en https://github.com/jhonnylarry/tramoya."),
  h2("1.2 Propósito y estructura del informe"),
  p("Este informe cierra el ciclo de pruebas de Tramoya. En la iteración anterior (Evaluación Parcial 3 y defensa de la Evaluación Parcial 4) se ejecutó el plan de pruebas y se emitió un dictamen de NO CERTIFICADO, con un incidente crítico y cinco graves abiertos. En esta iteración se corrigieron los incidentes, se agregaron casos de regresión para cada corrección, se incorporaron las herramientas exigidas para la evaluación final (Selenium, JMeter, OWASP ZAP, Lighthouse, GTmetrix y SonarQube) y se automatizaron los controles de calidad y seguridad en un pipeline DevSecOps de GitHub Actions que corre en cada cambio."),
  p("Se busca demostrar con evidencia ejecutable, guardada en la carpeta evidencia del repositorio, tres cosas: que las correcciones cerraron los riesgos detectados sin romper lo que ya funcionaba; que la calidad y la seguridad quedan protegidas en el tiempo gracias a controles automáticos con umbrales que bloquean la integración; y que existe un plan de mantenimiento que preserva la calidad y el cumplimiento legal después de la entrega."),
  p("Estructura: la sección 2 clasifica los requerimientos; la 3 explica los ajustes al plan, los enfoques de seguridad y las herramientas; la 4 presenta el diseño de casos y la trazabilidad; la 5 la ejecución y la automatización; la 6 los resultados, los incidentes, sus mitigaciones y el dictamen; la 7 la propuesta de mejora y el plan de mantenimiento; la 8 las conclusiones, y la 9 los anexos con las salidas de cada herramienta."),
  h2("1.3 Origen del código y alcance"),
  p("Tramoya se construyó sobre un código base propio del autor, desarrollado en la primera parte del curso para otro caso (Atlas, ERS A) y re-enfocado al dominio de eventos con requisitos propios (docs/ERS_Tramoya.md). El docente indicó que desde la EP2 el proyecto debía ser propio, ejecutable y con el código accesible, y aclaró para el examen que se puede usar el proyecto trabajado durante el semestre."),
  p("Limitaciones que acotan los resultados: (a) el producto y las pruebas son del mismo autor, sin revisión independiente; (b) se usa SQLite en lugar de PostgreSQL, por lo que los tiempos de carga son referenciales; (c) no hubo pruebas con usuarios reales ni con personas mayores; (d) no existe ambiente de producción, por lo que la disponibilidad mensual no se puede medir; (e) todos los datos son sintéticos; (f) las pruebas de seguridad se ejecutaron solo sobre el producto propio, en el equipo del estudiante o en las máquinas efímeras de GitHub Actions, en cumplimiento de la Ley 21.459."),
  h2("1.4 Puntos de evaluaciones anteriores y ajustes"),
  p("No se recibió retroalimentación escrita del docente sobre la EP3 ni sobre la EP4. Los ajustes se basan en la retroalimentación de la EP1 (84/100), en las indicaciones del docente para el examen y en los hallazgos propios de la iteración anterior. La tabla resume cada punto y dónde se aborda."),
  table(["Punto de partida", "Ajuste aplicado en esta entrega", "Sección"], [
    ["EP1: ejemplos poco concretos en calidad y seguridad", "Cada incidente se describe con su reproducción, su efecto en el negocio y su caso de regresión (por ejemplo, un correo de 95.003 caracteres bloqueaba el servidor 8,3 s; ahora se rechaza al instante, CP-40).", "4.2, 6.2"],
    ["EP1: profundidad en pruebas no funcionales", "Se agregan DAST con ZAP, rendimiento externo con GTmetrix, escaneo de imagen con Trivy y de secretos con gitleaks; cada uno con configuración, ejecución, resultado y análisis.", "3.3, 5.3"],
    ["EP1: vínculo entre plan, requisitos y normas", "Trazabilidad de los 45 requisitos a los 74 casos y de cada control automático a la norma que lo fundamenta (diagrama DevSecOps).", "2.2, 4.3, 5.2"],
    ["EP3: dictamen NO CERTIFICADO (1 crítico, 5 graves)", "Se corrigen 13 incidentes, cada uno con caso de regresión, y se repite toda la suite en los tres motores de navegador.", "6.2, 6.3"],
    ["EP3: SonarQube y Docker ejecutados a mano", "SonarQube, Docker, ZAP y los demás controles corren automáticamente en cada push en GitHub Actions.", "5.2"],
    ["Examen: herramientas exigidas (Selenium, JMeter, ZAP, Lighthouse, GTmetrix, SonarQube)", "Las seis se ejecutaron sobre Tramoya con evidencia antes y después de las correcciones.", "5.3, 9"],
    ["Examen: análisis de incidentes funcionales, no funcionales, normativos y legales", "Clasificación de los 16 incidentes en las cuatro categorías, con su norma asociada y estado final.", "6.2"],
  ], [2700, 5300, 1000]),
  sp(),
];

// ================= 2. CLASIFICACIÓN =================
const s2 = [
  h1("2. Clasificación de requerimientos"),
  h2("2.1 Requerimientos por tipo y característica de calidad"),
  p("El ERS de Tramoya define 45 requerimientos: 17 funcionales (RF), 20 no funcionales (NFR) y 8 reglas de negocio (RB). Cada uno tiene criterio de aceptación verificable y una justificación de negocio. Se clasifican según la característica de ISO/IEC 25010 que protegen y según la técnica con que se verifican, lo que define qué herramienta corresponde a cada uno."),
  table(["Grupo", "Cant.", "Característica ISO/IEC 25010", "Ejemplo y su riesgo de negocio", "Verificación"], [
    ["RF-1 a RF-3: acceso, registro, productora y equipo", "7", "Adecuación funcional, seguridad", "RF-3.2: el coordinador solo consulta; si pudiera editar, un error de terreno cambia montos de contratos.", "Jest + Supertest, Selenium"],
    ["RF-4: clientes organizadores", "3", "Adecuación funcional", "RF-4.3: RUT con dígito verificador; un RUT inválido impide facturar.", "Jest, Selenium (SEL-03)"],
    ["RF-5: eventos, documentos y enlace", "5", "Adecuación funcional", "RF-5.4: estados del evento; un evento mal clasificado no se prepara a tiempo.", "Jest, Selenium (SEL-05, SEL-06)"],
    ["RF-6: auditoría", "1", "Seguridad (responsabilidad)", "Sin auditoría no se puede investigar una brecha.", "Jest (CP-25 a CP-27)"],
    ["NFR-SEG-1 a SEG-9: seguridad", "9", "Seguridad", "NFR-SEG-9: si el secreto del JWT es conocido, cualquiera fabrica un token de administrador.", "Jest, ZAP, SonarQube, npm audit, Trivy, gitleaks"],
    ["NFR-PERF-1 a PERF-3: rendimiento", "3", "Eficiencia de desempeño", "NFR-PERF-3: en temporada alta todo el equipo consulta a la vez.", "JMeter, Lighthouse, GTmetrix"],
    ["NFR-USAB-1 a USAB-4: usabilidad", "4", "Usabilidad", "Parte de la administración son personas mayores que usan el sistema ocasionalmente.", "axe-core, Selenium, Lighthouse"],
    ["NFR-COMPAT-1 y 2: compatibilidad", "2", "Compatibilidad", "Muchos coordinadores usan iPhone (Safari).", "Playwright en tres motores"],
    ["NFR-DIS-1 y 2: disponibilidad", "2", "Fiabilidad", "Una caída la semana de un evento detiene la operación.", "Monitoreo (requiere producción)"],
    ["RB-1 a RB-8: reglas de negocio", "8", "Adecuación funcional, seguridad", "RB-6: dos eventos confirmados en el mismo recinto y fecha es una doble reserva.", "Jest, Selenium"],
  ], [2000, 600, 1500, 3200, 1700]),
  sp(),
  p("Por prioridad, los requerimientos de seguridad y las reglas RB-2 (aislamiento entre productoras), RB-6 y RB-7 son críticos: su falla produce pérdida económica o exposición de datos de terceros. Los de rendimiento y compatibilidad son altos porque afectan a todos los usuarios. Los de usabilidad son medios en impacto inmediato, pero obligatorios por la Ley 20.422 y por el perfil de usuarios."),
  h2("2.2 Requerimientos de seguridad, normativos y legales"),
  p("Los requerimientos de seguridad se derivan de normas técnicas y legales. La tabla muestra qué exige cada norma, qué requerimiento de Tramoya la recoge y con qué se verifica."),
  table(["Norma", "Qué exige en este contexto", "Requerimientos", "Verificación en Tramoya"], [
    ["Ley 19.628, protección de la vida privada", "Tratar datos personales para su finalidad y cuidarlos con diligencia (art. 11).", "NFR-SEG-3, SEG-8, RF-4", "Cifrado de documentos (CP-43), aislamiento por productora (CP-12)."],
    ["Ley 21.719, protección de datos personales (vigencia plena dic. 2026)", "Derechos de acceso, rectificación, supresión, oposición y portabilidad; deber de seguridad; reporte de brechas a la Agencia; sanciones por infracción.", "NFR-SEG-6, SEG-8, RF-4.2", "Supresión por anonimización auditada (CP-45); auditoría sin credenciales (CP-27); bloqueo de fuerza bruta (CP-41)."],
    ["Ley 21.663, marco de ciberseguridad", "Gestión de riesgos e incidentes. Una productora pequeña no es operador esencial; se usa como buena práctica.", "NFR-SEG-6, SEG-7", "Clasificación de incidentes, pipeline con puertas, plan de mantenimiento correctivo."],
    ["Ley 21.459, delitos informáticos", "El acceso no autorizado es delito; las pruebas deben estar autorizadas.", "Todo el plan", "ZAP, JMeter y GTmetrix solo contra el producto propio, en local, en CI o con túnel temporal."],
    ["Ley 19.799, documento electrónico", "Integridad de los contratos digitales.", "RF-5.2, RF-5.3, RB-7", "El PDF se cifra con autenticación (GCM): una alteración impide descifrarlo (CP-43)."],
    ["Ley 20.422, igualdad de oportunidades", "Accesibilidad de los servicios para personas con discapacidad.", "NFR-USAB-1 a USAB-3", "axe-core en tres motores y en Selenium; Lighthouse accesibilidad 100."],
    ["ISO/IEC 27001:2022, Anexo A", "Controles: A.5.15 acceso, A.8.5 autenticación segura, A.8.8 vulnerabilidades técnicas, A.8.24 criptografía, A.8.25 a A.8.29 desarrollo y pruebas seguras, A.8.13 respaldo.", "NFR-SEG-1 a SEG-9", "Cada control automático del pipeline se asocia a un control del Anexo A (sección 5.2)."],
    ["OWASP Top 10 2021", "Riesgos web más frecuentes (A01 control de acceso, A02 criptografía, A05 configuración, A06 componentes, A07 autenticación).", "NFR-SEG-1 a SEG-9", "Cada incidente de seguridad se clasifica por categoría OWASP (6.2)."],
    ["WCAG 2.1 AA", "Contraste, teclado, etiquetas, objetivos táctiles.", "NFR-USAB-1 a USAB-3", "axe-core, prueba de teclado (SEL-07), controles de 44 px."],
    ["ISO/IEC 25010 e ISO/IEC/IEEE 29119", "Modelo de calidad y proceso y documentación de pruebas.", "Todos", "Estructura de este informe, catálogo, fichas, reporte de ejecución y certificación."],
  ], [2000, 2700, 1500, 2800]),
  sp(),
];

// ================= 3. AJUSTES DEL PLAN =================
const s3 = [
  h1("3. Ajustes del plan de pruebas"),
  h2("3.1 Reajuste de la estrategia"),
  p("La estrategia de la iteración anterior era ejecutar las herramientas a mano en el equipo del autor y reportar. Eso permitió encontrar los defectos, pero tiene dos debilidades: la verificación depende de que alguien se acuerde de repetirla y una corrección puede romper otra cosa sin que nadie lo note. La estrategia se ajustó en cuatro puntos:"),
  bb("Basada en riesgo y orientada a la corrección. ", "Primero se corrigió el incidente crítico (INC-02) y la expresión regular explotable (INC-16), luego los graves y al final moderados y leves. Cada corrección se acompaña de un caso de regresión que reproduce el defecto original (CP-38 a CP-47), de modo que si el defecto vuelve, la prueba falla."),
  bb("Seguridad desplazada a la izquierda (shift-left). ", "Los controles de seguridad se ejecutan en cada push y pull request, no al final: análisis estático, dependencias, secretos, contenedor y análisis dinámico. Un defecto se detecta minutos después de escribirse, cuando corregirlo es más barato."),
  bb("Defensa en profundidad de la verificación. ", "Cada riesgo se mira desde más de un ángulo: la cabecera CORS la verifican Jest (CP-39), ZAP y SonarQube; la accesibilidad la verifican axe-core en Playwright, axe-core en Selenium y Lighthouse. Una herramienta cubre los puntos ciegos de otra."),
  bb("Antes y después medibles. ", "La evidencia de la primera iteración se guardó en evidencia/iteracion1 y se repitió cada medición con la misma configuración, para que las mejoras sean comparables y no una impresión."),
  h2("3.2 Enfoques de seguridad aplicados"),
  p("Se aplicaron cinco enfoques complementarios. La tabla indica qué encuentra cada uno, con qué herramienta se aplicó en Tramoya y un ejemplo real de lo que encontró. Se incluyen también los enfoques evaluados y no aplicados, con su razón."),
  table(["Enfoque", "Qué encuentra", "Herramienta en Tramoya", "Ejemplo real en este proyecto"], [
    ["SAST (análisis estático)", "Defectos en el código fuente sin ejecutarlo: patrones inseguros, bugs, deuda técnica.", "SonarQube Community, ESLint con eslint-plugin-security, njsscan", "SonarQube (S8786) marcó la expresión regular del correo; se confirmó que un correo de 95.003 caracteres bloqueaba el servidor 8,3 s (INC-16)."],
    ["DAST (análisis dinámico)", "Fallas visibles desde fuera con la aplicación corriendo: cabeceras, configuración, inyección.", "OWASP ZAP 2.17.0 con sesión iniciada (spider, AJAX spider y escaneo activo)", "ZAP detectó CSP ausente, anti-clickjacking ausente, CORS mal configurado y X-Powered-By (INC-09)."],
    ["SCA (composición de software)", "Dependencias con vulnerabilidades conocidas (CVE).", "npm audit, Trivy fs", "Express 4.19.2 arrastraba 9 vulnerabilidades, 4 altas (INC-01)."],
    ["Escaneo de contenedor", "Vulnerabilidades del sistema base y de herramientas incluidas en la imagen.", "Trivy image", "La imagen base traía npm con 1 vulnerabilidad crítica y 10 altas y OpenSSL con 2 altas; se eliminaron (6.3)."],
    ["Detección de secretos", "Claves o tokens subidos al repositorio en cualquier commit.", "gitleaks 8.30.1 sobre todo el historial", "Sin secretos reales; 14 identificadores de SonarQube en la evidencia y 6 usos de una variable de entorno se revisaron como falsos positivos."],
    ["Pruebas de seguridad dirigidas (negativas)", "Abuso de reglas propias: acceso entre productoras, fuerza bruta, tokens revocados, enlaces vencidos.", "Jest + Supertest", "Treinta intentos de clave incorrecta no bloqueaban la cuenta (INC-05); ahora se bloquea al quinto (CP-41)."],
    ["IAST y RASP (no aplicados)", "Instrumentan la aplicación en ejecución.", "—", "Requieren agentes comerciales; el costo no se justifica para una productora pequeña. Se cubre con DAST más pruebas negativas."],
    ["Pentest manual (no aplicado)", "Encadenamiento creativo de fallas por una persona experta.", "—", "Requiere un tercero independiente; se recomienda antes de producción (7.1)."],
  ], [1500, 2200, 2100, 3200]),
  sp(),
  h2("3.3 Herramientas: configuración y justificación"),
  p("Las seis herramientas exigidas para el examen se integraron con las que ya existían. La tabla resume versión, configuración y por qué cada una es la adecuada. La ejecución y el análisis de cada una están en la sección 5.3."),
  table(["Herramienta", "Configuración usada", "Justificación"], [
    ["Selenium WebDriver 4 + axe-core (Chrome 158 sin interfaz)", "e2e/selenium.js: 8 casos de negocio (16 verificaciones) con localizadores por etiqueta accesible; axe-core con reglas WCAG 2.1 A y AA.", "Herramienta exigida para pruebas funcionales de interfaz. Automatiza los flujos que usa la productora y valida accesibilidad en las mismas pantallas."],
    ["Apache JMeter 5.6.3", "jmeter/plan_tramoya.jmx en modo no gráfico: 10 y 200 usuarios, rampa 5 s, 30 s, dos consultas autenticadas con JWT; reporte HTML.", "Exigida para rendimiento. Mide promedio, percentiles y error contra los umbrales NFR-PERF-1 y PERF-3."],
    ["OWASP ZAP 2.17.0", "Automation Framework (zap/base.yaml y completo.yaml), contexto con token JWT inyectado por replacer, exclusión de la ruta de logout, reportes HTML y JSON.", "Exigida para DAST. Con sesión iniciada recorre las rutas protegidas, no solo la página de acceso."],
    ["Lighthouse 13.5.0", "e2e/lighthouse.mjs: móvil y escritorio, tres corridas, servidor con compresión.", "Exigida. Mide rendimiento de carga (NFR-PERF-2), accesibilidad, buenas prácticas y SEO."],
    ["GTmetrix (plan gratuito)", "Prueba desde Seattle (Chrome 154, Lighthouse 12.6.1) contra un túnel temporal de Cloudflare hacia el servidor local con datos sintéticos; túnel cerrado al terminar.", "Exigida. Mide desde Internet, fuera del equipo del autor, con red y ubicación reales."],
    ["SonarQube Community", "sonar-project.properties: src, frontend/src y scripts, cobertura lcov de Jest; en CI corre como contenedor de servicio con token efímero y puerta de calidad.", "Exigida para análisis estático. Califica seguridad, fiabilidad y mantenibilidad y detecta hotspots."],
    ["Jest 30 + Supertest", "49 pruebas de la API (CP-01 a CP-47 y dos de respaldo), cobertura de código.", "Pruebas unitarias y de integración dentro del código; la regresión completa toma menos de 20 s."],
    ["Playwright + axe-core", "18 verificaciones por motor en Chromium, Firefox y WebKit; matriz de tres trabajos en CI.", "Único modo práctico de probar Safari (WebKit) sin un Mac por usuario."],
    ["npm audit, Trivy 0.76.2, gitleaks 8.30.1", "SCA del proyecto, escaneo de la imagen Docker y del historial de git.", "Cubren dependencias, contenedor y secretos, que SonarQube no revisa."],
    ["GitHub Actions", ".github/workflows/calidad.yml: 7 trabajos (9 ejecuciones con la matriz) en cada push y pull request.", "Orquesta todo lo anterior sin intervención manual y conserva la evidencia como artefactos."],
  ], [2200, 3600, 3200]),
  sp(),
  h2("3.4 Reajuste de pruebas y criterios de aceptación"),
  p("Respecto del plan anterior (53 casos) se agregaron 21 casos, para un total de 74: diez casos de regresión de seguridad (CP-38 a CP-47, uno por cada corrección), ocho casos de Selenium (SEL-01 a SEL-08), dos escaneos ZAP (ZAP-01 base y ZAP-02 completo) y una prueba externa de rendimiento con GTmetrix (GT-01). Los casos que antes fallaban (NF-01 a NF-06, NF-09, NF-15) se conservan y se repiten con el mismo criterio para comprobar el cierre."),
  p("Criterios de aceptación del ciclo (se mantienen los de la EP3 y se agregan los de los controles automáticos):"),
  bl("Funcional: 100 % de las pruebas automatizadas aprobadas en Jest, Selenium y los tres motores de Playwright."),
  bl("Seguridad: 0 incidentes críticos o graves abiertos; ZAP sin alertas de riesgo alto ni medio; npm audit y Trivy sin vulnerabilidades altas o críticas; gitleaks sin secretos; puerta de calidad de SonarQube aprobada."),
  bl("Rendimiento: promedio menor a 300 ms y error menor a 1 % con 10 y 200 usuarios (JMeter); LCP móvil menor a 2 s (Lighthouse); grado A o B en GTmetrix."),
  bl("Accesibilidad: 0 violaciones WCAG 2.1 A y AA (axe-core) y accesibilidad 100 en Lighthouse; recorrido completo con teclado en los tres motores."),
  bl("Cobertura de código: al menos 80 % de líneas en la API."),
  bl("Criterio de salida: todos los trabajos del pipeline en verde sobre el último commit."),
];

// ================= 4. DISEÑO DE CASOS =================
const catNuevos = [
  ["CP-38", "La aplicación no arranca sin secreto propio y rechaza tokens firmados con el antiguo valor por defecto", "NFR-SEG-9", "INC-02"],
  ["CP-39", "Cabeceras de seguridad presentes, sin X-Powered-By ni CORS para orígenes ajenos", "NFR-SEG-1, SEG-5", "INC-09"],
  ["CP-40", "Correo de 95.003 caracteres rechazado al instante; correos normales aceptados", "NFR-SEG-5", "INC-16"],
  ["CP-41", "Bloqueo de 15 minutos tras 5 intentos fallidos, incluso con la clave correcta", "NFR-SEG-5", "INC-05"],
  ["CP-42", "Un token revocado sigue revocado después de reiniciar el servidor", "RF-1.2", "INC-10"],
  ["CP-43", "Documento cifrado en disco y descargado intacto", "NFR-SEG-3", "INC-04"],
  ["CP-44", "Enlace de cotización vence a los 7 días, se puede revocar y cada descarga se audita", "RB-8", "INC-08"],
  ["CP-45", "Supresión de datos personales del titular, auditada", "NFR-SEG-8", "INC-06"],
  ["CP-46", "Mensajes de error de la API en español correcto", "NFR-USAB-3", "INC-12"],
  ["CP-47", "Archivo sobre 8 MB rechazado con 413 y no guardado", "NFR-SEG-5", "SonarQube S5693"],
  ["SEL-01", "Política de contraseña visible; registro e inicio de sesión", "RF-1.1, RF-2.1", "—"],
  ["SEL-02", "Crear productora deja al usuario como administrador", "RF-2.2, RF-2.3", "—"],
  ["SEL-03", "RUT inválido rechazado con mensaje claro; RUT válido aceptado", "RF-4.3", "—"],
  ["SEL-04", "Nombre con <script> rechazado con mensaje amigable", "NFR-SEG-5", "—"],
  ["SEL-05", "Evento nuevo queda Cotizado", "RF-5.1, RF-5.4", "—"],
  ["SEL-06", "RB-7: no se confirma sin contrato; con contrato queda Próximo", "RB-7, RF-5.4", "—"],
  ["SEL-07", "Primer Tab al enlace «Saltar al contenido» y login solo con teclado", "NFR-USAB-2", "INC-15"],
  ["SEL-08", "Sin desborde horizontal en 375, 768 y 1440 px", "NFR-COMPAT-2", "—"],
  ["ZAP-01", "Escaneo base (pasivo) con sesión iniciada", "NFR-SEG-1, SEG-5", "INC-09"],
  ["ZAP-02", "Escaneo completo (activo) con sesión iniciada", "NFR-SEG-4, SEG-5", "INC-09"],
  ["GT-01", "Rendimiento de la página principal medido desde Internet", "NFR-PERF-2", "—"],
];
const fichas = [
  { id: "CP-41", nombre: "Bloqueo temporal tras intentos fallidos de inicio de sesión", req: "NFR-SEG-5", tipo: "Seguridad / Jest + Supertest",
    negocio: "Un atacante que adivina la clave de un administrador accede a los contratos, montos y RUT de todos los clientes de la productora. Sin límite de intentos, una lista de contraseñas comunes basta.",
    pre: "Usuario registrado con clave válida. Reloj del servidor inyectado (parámetro ahora) para simular el paso del tiempo sin esperar 15 minutos reales.",
    pasos: "1. Enviar 5 inicios de sesión con clave incorrecta.\n2. Enviar el inicio de sesión con la clave correcta.\n3. Avanzar el reloj 15 minutos y repetir el paso 2.\n4. Consultar la auditoría.",
    datos: "Usuario de prueba sintético; clave incorrecta «Incorrecta123!»; clave correcta generada en la prueba.",
    esperado: "Paso 2 responde 429 con cabecera Retry-After aunque la clave sea correcta. Paso 3 responde 200. La auditoría registra bloqueo_login.",
    obtenido: "Aprobado. 429 con Retry-After en el paso 2, 200 tras 15 minutos simulados, evento bloqueo_login registrado. En la iteración anterior 30 intentos fallidos no tenían efecto (INC-05)." },
  { id: "CP-44", nombre: "Vencimiento, revocación y auditoría del enlace de cotización", req: "RB-8, RF-5.5", tipo: "Regla de negocio / Jest",
    negocio: "La cotización contiene montos y condiciones comerciales. Un enlace permanente reenviado por el cliente expone esa información a la competencia indefinidamente.",
    pre: "Productora con cliente, evento y cotización PDF adjunta; enlace generado.",
    pasos: "1. Descargar por el enlace el día 0.\n2. Avanzar el reloj 8 días y descargar.\n3. Generar un segundo enlace y revocarlo con DELETE /api/enlaces/:token.\n4. Descargar por el enlace revocado.\n5. Revisar la auditoría.",
    datos: "PDF sintético mínimo; reloj inyectado.",
    esperado: "Paso 1: 200 con el PDF. Paso 2: 410 (vencido). Paso 4: 410 (revocado). Auditoría con descargar_enlace y la revocación.",
    obtenido: "Aprobado. Antes, el enlace seguía respondiendo 200 a los 8 días y no existía revocación (INC-08)." },
  { id: "CP-45", nombre: "Supresión de datos personales a solicitud del titular", req: "NFR-SEG-8, RF-4.2", tipo: "Normativo (Ley 21.719) / Jest",
    negocio: "Con la Ley 21.719 vigente, un cliente puede exigir la supresión de sus datos; no poder cumplirla expone a la productora a sanciones de la Agencia de Protección de Datos Personales.",
    pre: "Cliente con nombre, RUT, correo y teléfono; administrador autenticado.",
    pasos: "1. DELETE /api/clientes/:id?confirmar=true&suprimir=true.\n2. Leer el registro en la base.\n3. Revisar la auditoría.",
    datos: "Cliente sintético con RUT válido.",
    esperado: "El registro queda anonimizado (RUT «SUPRIMIDO», sin correo ni teléfono); se conserva el evento para la contabilidad; la auditoría registra la supresión sin datos personales.",
    obtenido: "Aprobado. Antes solo existía eliminación lógica y el RUT permanecía (INC-06)." },
  { id: "SEL-06", nombre: "Confirmación de evento exige contrato (RB-7) en la interfaz", req: "RB-7, RF-5.4", tipo: "Funcional E2E / Selenium WebDriver",
    negocio: "Confirmar un evento sin contrato firmado compromete recinto, proveedores y personal sin respaldo legal del cobro.",
    pre: "Servidor limpio con frontend compilado; Chrome sin interfaz; usuario, productora y cliente creados por los casos SEL-01 a SEL-03.",
    pasos: "1. Crear un evento a 20 días.\n2. Pulsar Confirmar sin contrato.\n3. Adjuntar contrato PDF.\n4. Pulsar Confirmar.\n5. Ejecutar axe-core sobre la pantalla.",
    datos: "Evento «Feria de prueba», recinto «Centro Cultural», aforo 300, monto 1.500.000; PDF sintético.",
    esperado: "Paso 2 muestra «Para confirmar el evento primero adjunte el contrato en PDF» y el estado sigue Cotizado. Paso 4 deja el estado Próximo. 0 violaciones WCAG.",
    obtenido: "Aprobado (SEL-06a, SEL-06b y SEL-AXE eventos). Captura en evidencia/capturas/selenium/03_eventos.png." },
  { id: "ZAP-02", nombre: "Escaneo dinámico completo con sesión iniciada", req: "NFR-SEG-1, SEG-4, SEG-5", tipo: "DAST / OWASP ZAP 2.17.0",
    negocio: "Las fallas de configuración (cabeceras, CORS) permiten clickjacking o lectura de datos desde sitios de terceros, sin tocar el código de negocio.",
    pre: "Servidor limpio con secretos aleatorios en el puerto 3100; usuario y datos creados por zap/preparar.js; token JWT inyectado por el replacer de ZAP.",
    pasos: "1. ./zap/ejecutar.sh completo.\n2. Spider y AJAX spider sobre el frontend y la API.\n3. Escaneo pasivo y activo.\n4. Reporte HTML y JSON.",
    datos: "Datos sintéticos; ruta /api/auth/logout excluida para no invalidar la sesión durante el escaneo.",
    esperado: "0 alertas de riesgo alto y medio.",
    obtenido: "Aprobado. Antes: 4 medias y 2 bajas en 55 s. Después: solo informativas (comentario sospechoso en el JavaScript minificado de React, aplicación moderna y fuzzer de User-Agent) en 15 s." },
  { id: "NF-08", nombre: "200 usuarios concurrentes", req: "NFR-PERF-3", tipo: "Carga / JMeter 5.6.3",
    negocio: "En fiestas patrias y fin de año todo el equipo y los coordinadores en terreno consultan al mismo tiempo; si el sistema se cae, no se puede verificar un evento en curso.",
    pre: "Servidor limpio; datos creados por jmeter/preparar.js; JWT válido.",
    pasos: "1. ./jmeter/ejecutar.sh (modo no gráfico).\n2. 200 hilos, rampa de 5 s, 30 s de duración.\n3. GET listado de clientes y GET eventos de un cliente.\n4. Generar reporte HTML.",
    datos: "Productora con clientes y eventos sintéticos.",
    esperado: "Promedio menor a 300 ms y error menor a 1 %.",
    obtenido: "Aprobado. 232.127 muestras, 0 % de error, promedio 23,71 ms, p99 53 ms, máximo 90 ms (antes 29,32 ms y máximo 312 ms)." },
];
const s4 = [
  h1("4. Diseño de casos de prueba"),
  h2("4.1 Catálogo y cobertura"),
  p("El catálogo tiene 74 casos: 47 casos de la API (CP-01 a CP-47), 16 no funcionales (NF-01 a NF-16), 8 de Selenium (SEL-01 a SEL-08), 2 de ZAP y 1 de GTmetrix. Además, Playwright ejecuta 18 verificaciones por motor que implementan NF-12 y NF-13. El catálogo completo de la iteración anterior se mantiene en el Anexo B; la tabla muestra los 21 casos agregados en esta iteración."),
  table(["ID", "Caso", "Requerimiento", "Incidente que verifica"], catNuevos, [900, 5300, 1700, 1100]),
  sp(),
  p("Cobertura de diseño: los 45 requerimientos tienen al menos un caso (100 %). Cobertura de ejecución: 73 de 74 casos ejecutados (98,6 %); NF-14 (disponibilidad mensual) no se puede ejecutar sin ambiente de producción. Cobertura de código de la API: 94,86 % de líneas y 76,53 % de ramas (Jest)."),
  h2("4.2 Casos detallados"),
  p("Se detallan seis casos representativos: tres de regresión de seguridad y normativa, uno de interfaz con Selenium, uno de DAST con ZAP y uno de carga con JMeter."),
  ...fichas.flatMap(ficha),
];

const traza = [
  ["RF-1.1 a RF-1.2", "Acceso y cierre de sesión", "CP-01 a CP-03, CP-42, SEL-01", "Conforme"],
  ["RF-2.1 a RF-2.3", "Registro y productora", "CP-05 a CP-07, SEL-01, SEL-02", "Conforme"],
  ["RF-3.1 a RF-3.3", "Equipo y roles", "CP-09 a CP-11, CP-36", "Conforme"],
  ["RF-4.1 a RF-4.3", "Clientes con RUT", "CP-13 a CP-17, CP-30 a CP-32, SEL-03, SEL-04", "Conforme"],
  ["RF-5.1 a RF-5.5", "Eventos, documentos y enlace", "CP-18 a CP-23, CP-28, CP-29, CP-34, CP-37, SEL-05, SEL-06", "Conforme"],
  ["RF-6.1", "Auditoría", "CP-25", "Conforme"],
  ["NFR-SEG-1", "TLS, cabeceras y CORS", "NF-01, CP-39, ZAP-01, ZAP-02", "Conforme (TLS verificado con certificado de prueba)"],
  ["NFR-SEG-2", "Hash bcrypt", "CP-05", "Conforme"],
  ["NFR-SEG-3", "Cifrado en reposo", "NF-02, CP-43", "Conforme"],
  ["NFR-SEG-4", "Control de acceso en backend", "CP-10, CP-12, CP-24, CP-26, CP-36, ZAP-02", "Conforme"],
  ["NFR-SEG-5", "Entrada, intentos y dependencias", "CP-14, CP-16, CP-17, CP-40, CP-41, CP-47, NF-03, NF-05, NF-06", "Conforme"],
  ["NFR-SEG-6", "Registros sin credenciales", "CP-27", "Conforme"],
  ["NFR-SEG-7", "Respaldo y recuperación", "NF-10", "Conforme"],
  ["NFR-SEG-8", "Datos personales", "NF-09, CP-45", "Conforme"],
  ["NFR-SEG-9", "Sesión JWT", "CP-04, NF-04, CP-38", "Conforme"],
  ["NFR-PERF-1 a PERF-3", "Tiempos y concurrencia", "NF-07, NF-08, NF-11, CP-29, GT-01", "Conforme (INC-07 en observación)"],
  ["NFR-USAB-1", "Legibilidad para personas mayores", "NF-12", "Parcial (sin pruebas con usuarios)"],
  ["NFR-USAB-2 a USAB-4", "Teclado, mensajes, flujo", "NF-12, CP-28, CP-46, SEL-07", "Conforme"],
  ["NFR-COMPAT-1 y 2", "Navegadores y responsivo", "NF-13, SEL-08", "Conforme"],
  ["NFR-DIS-1 y 2", "Disponibilidad y mantenimiento", "NF-14", "No verificado (requiere producción)"],
  ["RB-1 a RB-7", "Reglas de negocio", "CP-08, CP-12, CP-18, CP-10, CP-13, CP-35, CP-34, SEL-06", "Conforme"],
  ["RB-8", "Monto entero; enlace vence a 7 días", "CP-33, NF-15, CP-44", "Conforme"],
];
s4.push(
  h2("4.3 Trazabilidad con el ERS"),
  p("La matriz agrupa los requerimientos por familia. Resultado: 42 de 45 requerimientos conformes (93,3 %), 1 parcial (NFR-USAB-1) y 2 no verificados (NFR-DIS-1 y DIS-2). En la iteración anterior eran 32 de 45 (71,1 %)."),
  table(["Requerimientos", "Descripción", "Casos", "Estado"], traza, [1700, 2200, 3300, 1800], { estCol: 3 }),
  sp(),
);

// ================= 5. EJECUCIÓN =================
const pipeline = fs.existsSync(EV + "pipeline_resumen.txt") ? leer("pipeline_resumen.txt") : "";
const s5 = [
  h1("5. Ejecución"),
  h2("5.1 Entorno de ejecución"),
  table(["Elemento", "Detalle"], [
    ["Equipo local", "macOS 15 (Darwin 24.5), Node.js 26.10 para la API y las pruebas, Java para JMeter, ZAP 2.17.0 para macOS."],
    ["Integración continua", "GitHub Actions, ubuntu-latest, Node.js 22; SonarQube Community como contenedor de servicio; máquina limpia por trabajo."],
    ["Navegadores", "Chrome 158 (Selenium), Chromium 156, Firefox 157 y WebKit 27.2 (Playwright), Chrome 154 en GTmetrix."],
    ["Datos", "Sintéticos, generados por cada script; secretos JWT_SECRET y DOCS_KEY aleatorios en cada ejecución (openssl rand -hex 32)."],
    ["Fecha de ejecución", "01-12-2026 (segunda iteración). La primera iteración (25-11-2026 y anteriores) se conserva en evidencia/iteracion1."],
  ], [2200, 6800], { boldFirst: true }),
  sp(),
  h2("5.2 Automatización: pipeline DevSecOps"),
  p("El pipeline .github/workflows/calidad.yml se ejecuta en cada push y pull request a la rama principal. Cada trabajo aplica un control con un umbral; si el umbral no se cumple, el trabajo falla y el cambio no debe integrarse. El diagrama muestra los controles, sus umbrales y la norma que fundamenta cada uno."),
  ...img("diagramas/devsecops.png", 600, "Pipeline DevSecOps de Tramoya: controles automatizados, umbrales y fundamento normativo (docs/diagramas/devsecops.html)."),
  table(["Trabajo", "Control", "Umbral que bloquea", "Norma"], [
    ["Lint y pruebas unitarias", "ESLint con reglas de seguridad y Jest con cobertura", "Cualquier prueba fallida", "ISO 29119, ISO 27001 A.8.29"],
    ["Dependencias", "npm audit y Trivy fs", "Vulnerabilidad alta o crítica", "OWASP A06, ISO 27001 A.8.8"],
    ["Secretos", "gitleaks sobre todo el historial", "Cualquier secreto no revisado", "ISO 27001 A.8.24, Ley 21.719 deber de seguridad"],
    ["Análisis estático", "SonarQube Community con cobertura", "Puerta de calidad distinta de OK", "ISO 25010 mantenibilidad y fiabilidad, A.8.28"],
    ["E2E y accesibilidad (×3)", "Playwright + axe-core en Chromium, Firefox, WebKit", "Una verificación fallida o una violación WCAG", "WCAG 2.1 AA, Ley 20.422"],
    ["Imagen Docker", "docker build, arranque sin root, Trivy image", "Vulnerabilidad crítica o alta corregible; contenedor como root", "ISO 27001 A.8.9, CIS Docker"],
    ["Análisis dinámico", "ZAP con sesión iniciada", "Alerta de riesgo alto", "OWASP A01, A05; ISO 27001 A.8.29"],
  ], [1800, 2700, 2300, 2200]),
  sp(),
  p("Eficiencia de la automatización: los nueve trabajos corren en paralelo en dos etapas y la última ejecución completa tomó 7 min 22 s sin intervención humana; los trabajos más largos son SonarQube (6 min 52 s, incluye levantar el servidor de análisis) y ZAP (3 min 2 s), mientras que pruebas, dependencias y secretos responden en menos de 30 s. Ejecutar lo mismo a mano requiere levantar el servidor varias veces, iniciar Docker, abrir ZAP y SonarQube y copiar cada salida, lo que en la iteración anterior tomó una tarde completa y dependía de la memoria del autor. Además, el pipeline ya demostró su valor: en su primera ejecución bloqueó una imagen Docker con una vulnerabilidad crítica en npm que la verificación local no había detectado, y en otra ejecución gitleaks detuvo el cambio hasta revisar un posible secreto."),
  ...(pipeline ? [h3("Ejecución del pipeline sobre el último commit"), ...code(pipeline, 14), sp()] : []),
  ...(fs.existsSync(EV + "capturas/informe/github_actions.png") ? img("capturas/informe/github_actions.png", 600, "Ejecución del pipeline en GitHub Actions con todos los trabajos en verde.") : []),
  h2("5.3 Ejecución por herramienta"),
  p("Para cada herramienta exigida se presenta la configuración, la ejecución, el resultado y el análisis. Las capturas y salidas completas están en la sección 6 y en el Anexo A."),
  h3("Selenium WebDriver"),
  bb("Configuración: ", "e2e/selenium.js con selenium-webdriver y @axe-core/webdriverjs, Chrome sin interfaz, servidor limpio en el puerto 3100. Los campos se ubican por su etiqueta visible (atributo for), igual que un lector de pantalla, lo que además valida que las etiquetas existan."),
  bb("Ejecución: ", "node e2e/selenium.js. Recorre registro, productora, cliente con RUT inválido y válido, intento de XSS, evento, confirmación con y sin contrato, teclado y tres tamaños de pantalla."),
  bb("Resultado: ", "16 de 16 verificaciones aprobadas en 5,4 s; 0 violaciones WCAG en clientes y eventos (figura 7)."),
  bb("Análisis: ", "Durante la construcción se encontró que el método clear() de WebDriver no dispara el evento de React, por lo que la contraseña quedaba duplicada; se resolvió con el setter nativo más un evento input. Es un aprendizaje sobre la herramienta, no un defecto del producto. Selenium y Playwright coinciden en sus resultados, lo que da confianza en ambos."),
  h3("Apache JMeter"),
  bb("Configuración: ", "plan jmeter/plan_tramoya.jmx, modo no gráfico, rampa de 5 s y 30 s por escenario, dos consultas autenticadas; reporte HTML con APDEX (umbral de tolerancia 500 ms)."),
  bb("Ejecución: ", "./jmeter/ejecutar.sh con 10 y 200 usuarios sobre un servidor limpio con secretos aleatorios."),
  bb("Resultado: ", "10 usuarios: 248.669 muestras, 0 % de error, promedio 1,10 ms, p99 3 ms. 200 usuarios: 232.127 muestras, 0 % de error, promedio 23,71 ms, p99 53 ms, máximo 90 ms, 7.739 solicitudes por segundo, APDEX 1,000 (figura 5)."),
  bb("Análisis: ", "Cumple NFR-PERF-1 y PERF-3 con amplio margen. Las correcciones de seguridad (helmet, revocación persistente, cifrado) no empeoraron el rendimiento: el promedio con 200 usuarios bajó de 29,32 a 23,71 ms y el máximo de 312 a 90 ms. INC-07 (timeouts en otro entorno) sigue sin reproducirse; se mantiene en observación porque SQLite en local no representa PostgreSQL en producción."),
  h3("OWASP ZAP"),
  bb("Configuración: ", "Automation Framework con dos planes: base (spider y escaneo pasivo) y completo (además AJAX spider y escaneo activo). zap/preparar.js crea un usuario y datos y entrega el token, que ZAP inyecta en cada solicitud; la ruta de logout se excluye para no cerrar la sesión a mitad del escaneo."),
  bb("Ejecución: ", "./zap/ejecutar.sh base y ./zap/ejecutar.sh completo en local; en CI, el trabajo de análisis dinámico ejecuta el plan completo en la máquina efímera."),
  bb("Resultado: ", "Iteración 1: 4 alertas medias (CSP ausente, directiva CSP sin respaldo, CORS mal configurado, anti-clickjacking ausente) y 2 bajas (X-Powered-By, X-Content-Type-Options). Iteración 2: 0 altas, 0 medias, 0 bajas; solo 3 informativas (figuras 3 y 4)."),
  bb("Análisis: ", "Las alertas iniciales correspondían a INC-09 y se cerraron con helmet, CSP estricta y CORS con lista de orígenes. Al corregir apareció una regresión: la directiva upgrade-insecure-requests de helmet dejaba la página en blanco en WebKit sobre HTTP; se desactivó y quedó documentada. Las informativas no son defectos: el comentario sospechoso está dentro del JavaScript minificado de React. ZAP también confirmó que las rutas de API inexistentes devolvían el 404 por defecto de Express sin las cabeceras de seguridad; se agregó un 404 en JSON."),
  h3("Lighthouse"),
  bb("Configuración: ", "e2e/lighthouse.mjs con Lighthouse 13.5.0 en Chrome sin interfaz, perfiles móvil (red y CPU limitadas) y escritorio, tres corridas por perfil, reportes JSON y HTML."),
  bb("Ejecución: ", "node e2e/lighthouse.mjs sobre el servidor con compresión."),
  bb("Resultado: ", "Móvil y escritorio 100/100/100/100 en las tres corridas; LCP móvil mediana 1.359 ms (umbral 2.000 ms); TBT 0 ms; CLS 0 (figura 6)."),
  bb("Análisis: ", "En una corrida previa el robots.txt con Disallow bajaba SEO a 63 y un pico aislado de CPU llevó rendimiento a 81; se corrigió el robots.txt y se repitió tres veces para descartar el pico. Se reporta la mediana, no la mejor corrida."),
  h3("GTmetrix"),
  bb("Configuración: ", "Cuenta gratuita, ubicación por defecto (Seattle, Chrome 154, Lighthouse 12.6.1, 1366x768). Tramoya se expuso con un túnel temporal de Cloudflare hacia el servidor local con datos sintéticos; el túnel se cerró al terminar."),
  bb("Ejecución: ", "Análisis de la página de inicio desde el panel de GTmetrix; se descargó el reporte PDF y el HAR."),
  bb("Resultado: ", "Grado A, Performance 97 %, Structure 100 %, LCP 1,0 s, TBT 0 ms, CLS 0, TTFB 274 ms, 64,1 KB en 4 solicitudes (figura 8)."),
  bb("Análisis: ", "Confirma desde otro continente lo que Lighthouse mide en local. El TTFB incluye el recorrido por el túnel, por lo que en producción debería ser menor. Las observaciones son de impacto bajo: 36 KB de JavaScript sin usar y dos cadenas de solicitudes críticas; se incorporan como mejora perfectiva (7.1)."),
  h3("SonarQube"),
  bb("Configuración: ", "SonarQube Community con sonar-project.properties sobre src, frontend/src y scripts, con la cobertura lcov de Jest. En CI corre como contenedor de servicio: el trabajo cambia la clave del administrador por una aleatoria, genera un token efímero enmascarado, ejecuta sonar-scanner y descarga medidas, incidencias, hotspots y la puerta de calidad."),
  bb("Ejecución: ", "Trabajo «Análisis estático (SonarQube Community)» en cada push; resultados en evidencia/sonarqube."),
  bb("Resultado: ", `Iteración 1 (Docker local): seguridad C, fiabilidad C, mantenibilidad A, 3 vulnerabilidades, 9 bugs, cobertura 68,9 %. Iteración 2 (CI${SQ && SQ.version ? ", versión " + SQ.version : ""}): ${sqTxt}.`),
  bb("Análisis: ", "La iteración 1 detectó la expresión regular vulnerable (INC-16), CORS abierto (INC-09) y promesas sin manejo de error en el frontend (INC-11). En la iteración 2 quedaba un único hallazgo, S5693: el tope de subida de 10 MB, que se procesa en memoria para cifrar el archivo; se redujo a 8 MB con respuesta 413 y caso CP-47, y la calificación de seguridad pasó de C a A (figura 10). La cobertura de SonarQube es menor que la de Jest porque también cuenta el frontend, que se prueba con Selenium y Playwright y no genera lcov; por eso se excluyó el frontend del cálculo de cobertura y se mantiene en el análisis de calidad."),
  h3("Otros controles"),
  bb("Jest: ", "49 de 49 pruebas aprobadas en 7,9 s; 94,86 % de líneas."),
  bb("Playwright: ", "18 de 18 en Chromium, Firefox y WebKit (antes WebKit 16 de 18 por INC-15)."),
  bb("npm audit: ", "0 vulnerabilidades (antes 9). Trivy fs: 0 altas tras la actualización (antes 16, 6 altas). Trivy image: 0 tras endurecer la imagen."),
  bb("gitleaks: ", "0 secretos tras revisar y documentar los falsos positivos en .gitleaks.toml."),
  bb("HTTPS (INC-03): ", "con certificado autofirmado de prueba el servidor negocia TLS 1.3, envía Strict-Transport-Security y rechaza HTTP plano en el puerto TLS (evidencia/https_inc03.txt)."),
];

// ================= 6. RESULTADOS =================
const incidentes = [
  ["INC-02", "No funcional (seguridad)", "Secreto JWT con valor por defecto: cualquiera podía firmar un token de administrador.", "CRÍTICO", "A02, A07", "Cerrado (CP-38)"],
  ["INC-01", "No funcional (seguridad)", "Express 4.19.2 con 9 vulnerabilidades conocidas, 4 altas.", "GRAVE", "A06", "Cerrado (npm audit 0)"],
  ["INC-03", "No funcional (seguridad)", "Servidor solo en HTTP, sin HSTS.", "GRAVE", "A02, A05", "Cerrado en laboratorio (TLS 1.3 + HSTS)"],
  ["INC-04", "Legal (Ley 19.628 art. 11, Ley 21.719 deber de seguridad)", "Contratos y cotizaciones sin cifrar en disco.", "GRAVE", "A02", "Cerrado (CP-43)"],
  ["INC-05", "No funcional (seguridad)", "Sin límite de intentos de inicio de sesión.", "GRAVE", "A07", "Cerrado (CP-41)"],
  ["INC-16", "No funcional (seguridad, disponibilidad)", "Expresión regular del correo explotable: 8,3 s de bloqueo con una solicitud sin autenticación.", "GRAVE", "A04, CWE-1333", "Cerrado (CP-40)"],
  ["INC-14", "Funcional", "La interfaz no creaba clientes con campos opcionales vacíos.", "GRAVE", "—", "Cerrado (CP-30)"],
  ["INC-06", "Legal (Ley 21.719 derecho de supresión)", "Solo eliminación lógica; el RUT permanecía.", "MODERADO", "—", "Cerrado (CP-45)"],
  ["INC-08", "Funcional (RB-8)", "Enlace de cotización sin vencimiento ni revocación.", "MODERADO", "A01, A04", "Cerrado (CP-44)"],
  ["INC-09", "Normativo (OWASP A05, ISO 27001 A.8.9)", "Sin CSP ni anti-clickjacking, CORS abierto, X-Powered-By.", "MODERADO", "A05", "Cerrado (CP-39, ZAP)"],
  ["INC-10", "No funcional (seguridad)", "Revocación de tokens en memoria; se perdía al reiniciar.", "MODERADO", "A07", "Cerrado (CP-42)"],
  ["INC-07", "No funcional (rendimiento)", "Timeouts con 200 conexiones en otro entorno; no reproducido.", "MODERADO", "—", "En observación"],
  ["INC-13", "No funcional (rendimiento)", "LCP de 2,08 s sin compresión.", "MODERADO", "—", "Cerrado (LCP 1,36 s)"],
  ["INC-11", "No funcional (fiabilidad, mantenibilidad)", "Promesas sin manejo de error en el frontend; sesión inválida no se limpiaba.", "LEVE", "—", "Cerrado"],
  ["INC-12", "Normativo (ISO 25010 usabilidad)", "Mensajes de error sin tildes ni eñes.", "LEVE", "—", "Cerrado (CP-46)"],
  ["INC-15", "Normativo (WCAG 2.4.1)", "En Safari el primer Tab no llegaba al enlace «Saltar al contenido».", "LEVE", "WCAG", "Cerrado (WebKit 18/18, SEL-07)"],
];
const mitig = [
  ["INC-02", "Se eliminó el valor por defecto; crearApp aborta si el secreto falta o tiene menos de 32 caracteres; jwt.verify acepta solo HS256.", "src/app.js"],
  ["INC-01", "Express 4.22.3 y dependencias actualizadas; npm audit en el pipeline bloquea nuevas vulnerabilidades altas.", "package.json, calidad.yml"],
  ["INC-03", "Si TLS_CERT y TLS_KEY están definidos el servidor atiende en HTTPS; helmet agrega HSTS. En producción el TLS puede terminar en un proxy inverso.", "src/server.js"],
  ["INC-04", "AES-256-GCM con IV aleatorio por archivo y etiqueta de autenticación; clave DOCS_KEY fuera del repositorio.", "src/cifrado.js"],
  ["INC-05", "Tabla intentos: 5 fallos bloquean 15 minutos; respuesta 429 con Retry-After; evento bloqueo_login auditado.", "src/app.js, src/db.js"],
  ["INC-16", "Se valida el largo (≤ 120) antes de la expresión regular y se reemplazó por una sin retroceso catastrófico.", "src/validacion.js"],
  ["INC-06", "DELETE con suprimir=true anonimiza el cliente (RUT «SUPRIMIDO», sin contacto) y conserva el evento para contabilidad.", "src/app.js"],
  ["INC-08", "Columnas creado y revocado; 410 después de 7 días o tras revocar; DELETE /api/enlaces/:token; auditoría de cada descarga.", "src/app.js, src/db.js"],
  ["INC-09", "helmet con CSP estricta (style-src y font-src self), sin X-Powered-By, CORS con lista de orígenes, 404 JSON para /api.", "src/app.js, src/server.js"],
  ["INC-10", "Tabla revocados con jti y expiración: la revocación sobrevive a reinicios y sirve con varias instancias que compartan la base.", "src/app.js, src/db.js"],
  ["INC-11", "Promesas con await o void; try/catch en la carga de la productora que limpia el token si la sesión es inválida.", "frontend/src/App.jsx"],
  ["INC-12", "Mensajes de la API con ortografía correcta; el frontend los muestra tal cual.", "src/app.js, App.jsx"],
  ["INC-15", "El enlace «Saltar al contenido» con tabIndex 0 entra al orden de tabulación de Safari.", "frontend/src/App.jsx"],
  ["S5693", "Tope de subida de 8 MB (antes 10 MB) con respuesta 413: el archivo se procesa en memoria para cifrarlo y un tope alto multiplica el consumo de RAM con subidas simultáneas.", "src/app.js"],
  ["Imagen", "Se eliminan npm y npx de la etapa final, se actualizan paquetes del sistema y se agrega HEALTHCHECK.", "Dockerfile"],
];
const s6 = [
  h1("6. Resultados, evidencias y capturas"),
  h2("6.1 Resumen de resultados"),
  table(["Herramienta / indicador", "Iteración 1 (antes)", "Iteración 2 (después)", "Umbral", "Estado"], [
    ["Jest (API)", "39/39, 93,3 % líneas", "49/49, 94,86 % líneas", "100 %, ≥ 80 %", "Aprobado"],
    ["Selenium WebDriver", "—", "16/16, 0 violaciones WCAG", "100 %", "Aprobado"],
    ["Playwright (3 motores)", "WebKit 16/18", "18/18 en los tres", "100 %", "Aprobado"],
    ["OWASP ZAP completo", "4 medias, 2 bajas", "0 altas, medias o bajas", "0 altas", "Aprobado"],
    ["JMeter 200 usuarios", "29,32 ms, máx. 312 ms, 0 %", "23,71 ms, máx. 90 ms, 0 %", "< 300 ms, < 1 %", "Aprobado"],
    ["Lighthouse móvil", "LCP 1.396 ms, SEO 91", "100/100/100/100, LCP 1.359 ms", "LCP < 2 s", "Aprobado"],
    ["GTmetrix", "—", "Grado A, 97 %, LCP 1,0 s", "A o B", "Aprobado"],
    ["SonarQube", "Seg. C, fiab. C, mant. A", SQ ? `Seg. ${SQ.seg}, fiab. ${SQ.fia}, mant. ${SQ.man}, puerta ${SQ.puerta}` : "Pendiente", "Puerta OK", SQ && SQ.puerta === "OK" ? "Aprobado" : "Ver 6.4"],
    ["npm audit", "9 (4 altas)", "0", "0 altas", "Aprobado"],
    ["Trivy imagen", "1 crítica, 12 altas", "0", "0 críticas", "Aprobado"],
    ["gitleaks", "14 falsos positivos", "0", "0", "Aprobado"],
    ["Requerimientos conformes", "32/45 (71,1 %)", "42/45 (93,3 %)", "—", "—"],
  ], [2000, 1900, 2300, 1400, 1400], { estCol: 4 }),
  sp(),
  p("Capturas de las herramientas exigidas, con su resultado antes y después cuando corresponde:"),
  ...img("capturas/informe/zap_antes.png", 520, "ZAP, iteración 1 (25-11-2026): 4 alertas medias y 2 bajas."),
  ...img("capturas/informe/zap_despues.png", 520, "ZAP, iteración 2 (01-12-2026): sin alertas altas, medias ni bajas."),
  ...img("capturas/informe/jmeter_200_dashboard.png", 520, "Reporte HTML de JMeter con 200 usuarios: 0 % de error, promedio 23,71 ms, APDEX 1,000."),
  ...img("capturas/informe/lighthouse_movil.png", 520, "Lighthouse 13.5.0, perfil móvil: 100 en las cuatro categorías, LCP 1,4 s."),
  ...img("capturas/informe/term_selenium.png", 560, "Salida de Selenium WebDriver: 16 de 16 verificaciones aprobadas."),
  ...img("gtmetrix/gtmetrix_pagina-1.png", 440, "Reporte de GTmetrix: grado A, Performance 97 %, Structure 100 %."),
  ...img("capturas/selenium/03_eventos.png", 440, "Pantalla de eventos capturada por Selenium tras confirmar un evento con contrato (estado Próximo)."),
  ...(fs.existsSync(EV + "capturas/informe/sonarqube_ci.png") ? img("capturas/informe/sonarqube_ci.png", 560, "Resultado de SonarQube en la iteración 2 (CI).") : []),
  ...img("capturas/07_sonarqube_resumen.png", 420, "SonarQube, iteración 1: seguridad C, fiabilidad C, mantenibilidad A."),
  h2("6.2 Incidentes y su clasificación"),
  p("Los 16 incidentes registrados se clasifican en funcionales (el sistema no hace lo que el requerimiento dice), no funcionales (seguridad, rendimiento, fiabilidad), normativos (incumplen un estándar técnico como OWASP, WCAG o ISO) y legales (incumplen una obligación de ley). La criticidad usa la escala del plan: CRÍTICO, GRAVE, MODERADO y LEVE."),
  table(["ID", "Clasificación", "Descripción", "Criticidad", "OWASP", "Estado"], incidentes, [800, 1800, 3000, 1100, 1000, 1300], { sevCol: 3, estCol: 5 }),
  sp(),
  p("Resumen: 4 funcionales o de regla de negocio (INC-08, INC-14 y, por su efecto, INC-06 sobre RF-4.2), 9 no funcionales, 3 normativos y 2 legales (INC-04 e INC-06, que además son de seguridad). Quedan 15 cerrados y 1 en observación (INC-07, moderado, no reproducido)."),
  h2("6.3 Mitigaciones aplicadas"),
  table(["Incidente", "Mitigación", "Archivo"], mitig, [1000, 6000, 2000]),
  sp(),
  p("Cada mitigación tiene un caso de regresión automatizado que corre en cada push. Las correcciones se publicaron como commits incrementales en el repositorio (por ejemplo «fix: incidentes de seguridad», «fix: imagen endurecida», «fix: INC-11»), de modo que el historial muestra qué cambió y por qué."),
  h2("6.4 Certificación final"),
  table(["Campo", "Valor"], [
    ["Producto", "Tramoya 1.1 (API Express + frontend React), imagen Docker endurecida"],
    ["Especificación", "docs/ERS_Tramoya.md, 45 requerimientos"],
    ["Fecha y responsable", "01-12-2026, Jonathan Larraguibel (autor del producto y de las pruebas)"],
    ["Requerimientos conformes", "42 de 45 (93,3 %); 1 parcial (NFR-USAB-1) y 2 no verificados (NFR-DIS-1, DIS-2)"],
    ["Incidentes", "15 cerrados, 1 moderado en observación (INC-07); 0 críticos o graves abiertos"],
    ["Pipeline", "Todos los trabajos en verde sobre el último commit"],
  ], [2600, 6400], { boldFirst: true }),
  sp(),
  table(["Característica ISO/IEC 25010", "Resultado", "Fundamento"], [
    ["Adecuación funcional", "Conforme", "17 de 17 RF y 8 de 8 RB conformes."],
    ["Eficiencia de desempeño", "Conforme", "JMeter 23,71 ms con 200 usuarios; LCP 1,36 s; GTmetrix grado A."],
    ["Compatibilidad", "Conforme", "18/18 en Chromium, Firefox y WebKit; responsivo en tres tamaños."],
    ["Usabilidad", "Conforme con observaciones", "0 violaciones WCAG, Lighthouse 100; faltan pruebas con personas mayores."],
    ["Fiabilidad", "Conforme con observaciones", "Respaldo probado; disponibilidad no medible sin producción."],
    ["Seguridad", SQ && SQ.puerta === "OK" ? "Conforme" : "Conforme con observaciones", `ZAP sin alertas, 0 vulnerabilidades en dependencias e imagen, 0 secretos; SonarQube: ${sqTxt}.`],
    ["Mantenibilidad", "Conforme", "SonarQube mantenibilidad A; 0 % de duplicación."],
  ], [2400, 2000, 4600], { boldFirst: true }),
  sp(),
  p([run("Dictamen: APTO PARA PILOTO CONTROLADO. ", { bold: true }), run("Tramoya cumple el criterio de salida del plan: no hay incidentes críticos ni graves abiertos y todos los controles automáticos pasan. No se certifica todavía para producción general porque faltan tres verificaciones que no se pueden hacer en laboratorio: pruebas con usuarios reales (incluidas personas mayores), medición de disponibilidad y una prueba de carga con PostgreSQL en la infraestructura definitiva que cierre INC-07. El piloto con una productora real permite obtenerlas con riesgo acotado.")]),
  p("Limitaciones del dictamen: producto y pruebas del mismo autor, sin revisión independiente; SQLite; certificado TLS de prueba; datos sintéticos. El dictamen describe el estado del producto el 01-12-2026, commit publicado en la rama main."),
];

// ================= 7. PROPUESTA DE MEJORA =================
const s7 = [
  h1("7. Propuesta de mejora"),
  h2("7.1 Mejoras pendientes priorizadas"),
  table(["N°", "Mejora", "Tipo", "Prioridad"], [
    ["1", "Prueba de carga con JMeter sobre PostgreSQL en la infraestructura definitiva para cerrar INC-07.", "Rendimiento", "Alta"],
    ["2", "Pruebas de usabilidad con al menos cinco usuarios, incluidas personas mayores (NFR-USAB-1).", "Usabilidad", "Alta"],
    ["3", "Monitoreo de disponibilidad con alertas y medición mensual del 99,5 % (NFR-DIS-1).", "Fiabilidad", "Alta"],
    ["4", "Pentest independiente antes de producción y certificado TLS emitido por una autoridad reconocida con redirección de HTTP a HTTPS.", "Seguridad", "Alta"],
    ["5", "Interfaz para supresión de datos y revocación de enlaces (hoy solo por API).", "Funcional, legal", "Media"],
    ["6", "Gestión de secretos en un almacén (por ejemplo, secretos del proveedor de nube) con rotación automática.", "Seguridad", "Media"],
    ["7", "Reducir 36 KB de JavaScript sin usar y las cadenas críticas (GTmetrix).", "Rendimiento", "Baja"],
    ["8", "Ejecutar Selenium, JMeter y Lighthouse también en el pipeline, en un trabajo nocturno.", "Automatización", "Baja"],
  ], [500, 5500, 1700, 1300]),
  sp(),
  h2("7.2 Plan de mantenimiento"),
  p("El plan define cuatro tipos de mantenimiento con su disparador y sus controles. Todo cambio, sea del tipo que sea, recorre el mismo ciclo: registrar, analizar impacto (incluido el impacto en datos personales), implementar con su prueba de regresión, pasar el pipeline, liberar y documentar."),
  ...img("diagramas/mantenimiento.png", 600, "Plan de mantenimiento: tipos, disparadores, controles y ciclo de cambio (docs/diagramas/mantenimiento.html)."),
  table(["Tipo", "Disparador", "Actividades y frecuencia", "Control que preserva calidad y cumplimiento"], [
    ["Correctivo", "Incidente reportado, alerta del pipeline o del monitoreo", "Crítico: corrección en 24 h; grave: en la semana; moderado y leve: en la siguiente versión.", "Caso de regresión obligatorio; si hay datos personales involucrados, evaluar brecha y notificar según la Ley 21.719."],
    ["Preventivo", "Calendario", "Semanal: dependencias (npm audit, Trivy). Mensual: restauración de respaldo (RPO 24 h, RTO 4 h). Trimestral: rotación de JWT_SECRET. Anual: rotación de DOCS_KEY con re-cifrado.", "ISO 27001 A.8.8, A.8.13 y A.8.24; evidencia guardada por ejecución."],
    ["Adaptativo", "Cambio externo: ley, plataforma, navegador, proveedor", "Migración a PostgreSQL; nuevas versiones LTS de Node.js; ajustes por reglamentos de la Agencia de Protección de Datos.", "Repetir la suite completa en tres motores y la carga con JMeter."],
    ["Perfectivo", "Retroalimentación de usuarios y métricas", "Usabilidad para personas mayores; rendimiento del frontend; interfaz de supresión.", "Lighthouse y axe-core como umbral; pruebas con usuarios."],
  ], [1300, 1900, 3200, 2600]),
  sp(),
  p("Indicadores del plan: porcentaje de pipelines en verde, tiempo medio de corrección por criticidad, vulnerabilidades abiertas por antigüedad, cobertura de código, resultado de la restauración mensual y solicitudes de titulares atendidas dentro de plazo."),
  h2("7.3 Propuestas para preservar la calidad y el cumplimiento legal"),
  bb("Puerta de calidad obligatoria. ", "Proteger la rama main en GitHub para que ningún cambio se integre sin el pipeline en verde y sin revisión de un segundo desarrollador cuando el equipo crezca."),
  bb("Preparación para la Ley 21.719. ", "Mantener un registro de las actividades de tratamiento (qué datos se guardan, para qué y por cuánto tiempo), definir el plazo de retención de clientes inactivos, documentar el procedimiento de respuesta a solicitudes de acceso, rectificación y supresión, y un protocolo de gestión de brechas con responsables y plazos para notificar a la Agencia y a los titulares."),
  bb("Privacidad desde el diseño. ", "Toda funcionalidad nueva que trate datos personales pasa por un análisis de impacto en el paso 2 del ciclo de mantenimiento; los datos de prueba siguen siendo sintéticos."),
  bb("Seguridad como requisito, no como revisión final. ", "Mantener las herramientas de SAST, DAST, SCA y secretos en el pipeline y revisar trimestralmente sus reglas y umbrales."),
  bb("Accesibilidad sostenida. ", "axe-core y Lighthouse como umbral de bloqueo para que ninguna pantalla nueva incumpla WCAG 2.1 AA (Ley 20.422)."),
  bb("Contratos con proveedores. ", "Si se usa un proveedor de nube, exigir por contrato medidas de seguridad y ubicación de los datos acordes a la ley, porque la productora sigue siendo responsable del tratamiento."),
];

// ================= 8. CONCLUSIONES =================
const s8 = [
  h1("8. Conclusiones"),
  p("El ciclo de pruebas cumplió su propósito: los defectos que impedían certificar Tramoya se encontraron, se corrigieron y quedaron cubiertos por pruebas que se ejecutan solas en cada cambio. El producto pasó de 32 a 42 requerimientos conformes de 45 y de 13 incidentes abiertos (1 crítico y 5 graves) a uno solo, moderado y en observación."),
  p("Sobre las herramientas, la principal conclusión es que ninguna basta sola. Los casos funcionales aprobaban mientras el sistema tenía un secreto por defecto, una expresión regular capaz de bloquear el servidor y cabeceras de seguridad ausentes; esos defectos los encontraron el análisis estático, el análisis dinámico y las pruebas negativas. A su vez, ZAP y SonarQube no saben que un enlace de cotización debe vencer a los siete días: eso solo lo verifica una prueba escrita desde la regla de negocio. Selenium y Playwright, por su parte, confirmaron que las correcciones de seguridad no rompieron la experiencia del usuario, y JMeter que no empeoraron el rendimiento."),
  p("Sobre la automatización, el pipeline mostró su valor desde la primera ejecución al bloquear una imagen con una vulnerabilidad crítica que la verificación manual no había detectado. Automatizar no reemplaza el criterio: los falsos positivos de gitleaks y de ESLint se revisaron uno por uno antes de aceptarlos, y esa revisión quedó documentada."),
  p("Sobre la normativa, la Ley 21.719 cambia el estándar para una productora pequeña: ya no basta con no filtrar datos, hay que poder demostrar que se protegen y atender los derechos de los titulares. Por eso la supresión de datos, el cifrado de contratos y la auditoría se trataron como requerimientos y no como mejoras opcionales."),
  p("Queda pendiente lo que el laboratorio no puede dar: usuarios reales, producción y una revisión independiente. El dictamen de piloto controlado refleja ese límite con honestidad, y el plan de mantenimiento define cómo seguir protegiendo la calidad, la seguridad y el cumplimiento legal después de esta entrega."),
];

// ================= 9. ANEXOS =================
const s9 = [
  h1("9. Anexos"),
  h2("Anexo A. Salidas de las herramientas"),
  note("Salidas reales copiadas de los archivos de la carpeta evidencia del repositorio (01-12-2026)."),
  h3("A.1 Jest: pruebas y cobertura"),
  ...code(leer("jest_cobertura.txt"), 13), sp(),
  h3("A.2 Selenium WebDriver"),
  ...code(leer("selenium_salida.txt"), 12), sp(),
  h3("A.3 Playwright en tres motores"),
  ...code(leer("e2e_resumen_motores.txt"), 13), sp(),
  h3("A.4 JMeter"),
  ...code(leer("jmeter_resumen.txt"), 12), sp(),
  h3("A.5 Lighthouse"),
  ...code(leer("lighthouse_resumen.txt"), 12), sp(),
  ...img("capturas/informe/lighthouse_escritorio.png", 440, "Lighthouse, perfil escritorio: 100 en las cuatro categorías, LCP 0,3 s."),
  h3("A.6 GTmetrix"),
  ...code(leer("gtmetrix/gtmetrix_resumen.txt"), 12), sp(),
  h3("A.7 OWASP ZAP"),
  ...code(["Iteración 1 (escaneo completo, 55 s):", ...JSON.parse(fs.readFileSync(EV + "iteracion1/zap/zap_completo.json")).site.flatMap((s) => s.alerts.map((a) => `  ${a.riskdesc.padEnd(24)} ${a.alert} (${a.instances.length})`)), "", "Iteración 2 (escaneo completo, 15 s):", ...JSON.parse(fs.readFileSync(EV + "zap/zap_completo.json")).site.flatMap((s) => s.alerts.map((a) => `  ${a.riskdesc.padEnd(24)} ${a.alert} (${a.instances.length})`))].join("\n"), 12), sp(),
  h3("A.8 SonarQube"),
  ...code(SQ ? [`SonarQube ${SQ.version} (CI) - puerta de calidad: ${SQ.puerta}`, `Seguridad ${SQ.seg} | Fiabilidad ${SQ.fia} | Mantenibilidad ${SQ.man}`, `Vulnerabilidades ${SQ.vul} | Bugs ${SQ.bugs} | Code smells ${SQ.smells} | Hotspots ${SQ.hot}`, `Cobertura ${SQ.cov} % | Duplicación ${SQ.dup} % | Líneas de código ${SQ.ncloc}`, `Incidencias abiertas: ${SQ.issues.length}`, ...SQ.issues.slice(0, 15).map((i) => `  - ${i.component.split(":").pop()}:${i.line || ""} [${i.severity}] ${i.rule} ${i.message.slice(0, 80)}`)].join("\n") : "Resultado de CI pendiente", 12), sp(),
  note("Iteración 1 (Docker local): " + leer("sonarqube_resumen.txt").split("\n").slice(1, 15).map((l) => l.trim()).join("; ")),
  h3("A.9 npm audit, Trivy y gitleaks"),
  ...code(leer("npm_audit_resumen.txt") + "\n\nTrivy imagen: " + (leer("trivy_imagen.txt").match(/tramoya:\S+ \(alpine [^)]+\)\s+│\s+\w+\s+│\s+(\d+)/) ? "sistema base alpine 0 vulnerabilidades; dependencias de Node.js 0" : "ver evidencia/trivy_imagen.txt") + "\ngitleaks git: 0 secretos tras excepciones revisadas (.gitleaks.toml)", 12), sp(),
  h3("A.10 HTTPS (INC-03)"),
  ...code(leer("https_inc03.txt"), 11), sp(),
  h2("Anexo B. Catálogo de casos de la iteración anterior"),
  p("CP-01 a CP-37: casos funcionales, de reglas de negocio y de seguridad de la API (inicio de sesión, roles, aislamiento entre productoras, clientes con RUT, eventos, documentos, enlace, auditoría). NF-01 a NF-16: TLS y cabeceras, cifrado, fuerza bruta, secreto JWT, dependencias, análisis estático, rendimiento con 10 y 200 usuarios, datos personales, respaldo, carga de página, usabilidad, compatibilidad, disponibilidad, enlace de cotización y Docker. El detalle de cada uno está en test/tramoya.test.js, en el informe de la Evaluación Parcial 3 y en docs/ERS_Tramoya.md."),
  h2("Anexo C. Repositorio y comandos para reproducir"),
  p("Repositorio: https://github.com/jhonnylarry/tramoya. Pipeline: pestaña Actions, flujo calidad-y-seguridad."),
  ...code([
    "npm install && (cd frontend && npm install && npm run build)",
    "npx jest --coverage",
    "PORT=3100 JWT_SECRET=$(openssl rand -hex 32) DOCS_KEY=$(openssl rand -hex 32) node src/server.js &",
    "node e2e/selenium.js",
    "BASE=http://localhost:3100 MOTOR=webkit node e2e/e2e.js",
    "node e2e/lighthouse.mjs",
    "./jmeter/ejecutar.sh",
    "./zap/ejecutar.sh base ; ./zap/ejecutar.sh completo",
    "./docker_verificar.sh",
  ].join("\n"), 13), sp(),
];

// ---------- documento ----------
const header = new Header({ children: [new Paragraph({
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "BFBFBF", space: 4 } },
  children: [new TextRun({ text: `DuocUC   |   INFORME DE SEGURIDAD Y CALIDAD DE SOFTWARE   |   ${ES_EFT ? "EXAMEN FINAL TRANSVERSAL" : "EVALUACIÓN PARCIAL N°3"}`, font: FONT, size: 16, bold: true })],
})] });
const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18 })] })] });
const pagina = { size: { width: 12240, height: 15840 }, margin: { top: 1417, bottom: 1417, left: 1701, right: 1701 } }; // carta, márgenes normales (2,5 / 3 cm)

const doc = new Document({
  creator: "Jonathan Larraguibel", title: `Informe de seguridad y calidad - ${ES_EFT ? "Examen Final Transversal" : "Evaluación Parcial N°3"}`,
  styles: { default: { document: { run: { font: FONT, size: BODY } } } },
  sections: [
    { properties: { page: pagina }, children: portada },
    { properties: { page: pagina }, headers: { default: header }, footers: { default: footer },
      children: [...indice, ...s1, ...s2, ...s3, ...s4, ...s5, ...s6, ...s7, ...s8, ...s9] },
  ],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(path.join(__dirname, NOMBRE + ".docx"), b); console.log("ok", NOMBRE, "figuras", nFig); });

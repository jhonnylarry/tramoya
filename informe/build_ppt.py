# Presentación final de Tramoya (EFT y EP3, mismo contenido, distinta portada). Uso: python3 build_ppt.py EFT|EP3
import sys, os, json
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from PIL import Image

MODO = (sys.argv[1] if len(sys.argv) > 1 else "EFT").upper()
EFT = MODO == "EFT"
AQUI = os.path.dirname(os.path.abspath(__file__))
EV = os.path.join(AQUI, "..", "evidencia")
NOMBRE = ("ET" if EFT else "EP3") + "_ISY1102_002D_Jonathan_Larraguibel"
AZUL, ORO, GRIS, NEGRO, BLANCO = RGBColor(0x1F, 0x38, 0x64), RGBColor(0xF2, 0xA9, 0x00), RGBColor(0x59, 0x59, 0x59), RGBColor(0x1B, 0x1B, 0x1B), RGBColor(0xFF, 0xFF, 0xFF)
VERDE, AMAR, ROJO, NARANJA = RGBColor(0xC6, 0xEF, 0xCE), RGBColor(0xFF, 0xEB, 0x9C), RGBColor(0xC0, 0x00, 0x00), RGBColor(0xFF, 0xC0, 0x00)
F = "Arial"

sq = {}
try:
    m = {x["metric"]: x["value"] for x in json.load(open(os.path.join(EV, "sonarqube/medidas.json")))["component"]["measures"]}
    L = lambda v: "ABCDE"[round(float(v)) - 1]
    sq = dict(seg=L(m["security_rating"]), fia=L(m["reliability_rating"]), man=L(m["sqale_rating"]), cov=m["coverage"].replace(".", ","),
              puerta=json.load(open(os.path.join(EV, "sonarqube/puerta.json")))["projectStatus"]["status"])
except Exception:
    pass
SQ_TXT = f"Seg. {sq['seg']} · Fiab. {sq['fia']} · Mant. {sq['man']} · puerta {sq['puerta']}" if sq else "pendiente"

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
W, H = prs.slide_width, prs.slide_height
VACIA = prs.slide_layouts[6]
n_slide = [0]


def caja(s, x, y, w, h, texto="", tam=16, color=NEGRO, negrita=False, alin=PP_ALIGN.LEFT, fondo=None, borde=None, anc=MSO_ANCHOR.TOP):
    sh = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, h)
    if fondo is None:
        sh.fill.background()
    else:
        sh.fill.solid(); sh.fill.fore_color.rgb = fondo
    if borde is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = borde; sh.line.width = Pt(1.25)
    sh.shadow.inherit = False
    tf = sh.text_frame; tf.word_wrap = True; tf.vertical_anchor = anc
    tf.margin_left = tf.margin_right = Inches(0.12); tf.margin_top = tf.margin_bottom = Inches(0.06)
    lineas = texto if isinstance(texto, list) else [texto]
    for i, l in enumerate(lineas):
        par = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        par.alignment = alin
        if isinstance(l, tuple):
            for frag, neg in l:
                r = par.add_run(); r.text = frag; r.font.size = Pt(tam); r.font.name = F; r.font.bold = neg; r.font.color.rgb = color
        else:
            r = par.add_run(); r.text = l; r.font.size = Pt(tam); r.font.name = F; r.font.bold = negrita; r.font.color.rgb = color
        par.space_after = Pt(4)
    return sh


def vinetas(s, x, y, w, h, items, tam=16):
    sh = caja(s, x, y, w, h)
    tf = sh.text_frame
    for i, it in enumerate(items):
        par = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        par.space_after = Pt(7)
        if isinstance(it, tuple):
            r = par.add_run(); r.text = "▪ " + it[0]; r.font.bold = True; r.font.size = Pt(tam); r.font.name = F; r.font.color.rgb = AZUL
            r = par.add_run(); r.text = it[1]; r.font.size = Pt(tam); r.font.name = F; r.font.color.rgb = NEGRO
        else:
            r = par.add_run(); r.text = "▪ " + it; r.font.size = Pt(tam); r.font.name = F; r.font.color.rgb = NEGRO
    return sh


def diapo(titulo, seccion=""):
    s = prs.slides.add_slide(VACIA)
    n_slide[0] += 1
    caja(s, 0, 0, W, Inches(0.12), fondo=AZUL)
    caja(s, Inches(0.5), Inches(0.3), Inches(11.5), Inches(0.8), titulo, 28, AZUL, True)
    if seccion:
        caja(s, Inches(0.5), Inches(0.98), Inches(10), Inches(0.4), seccion, 13, GRIS)
    caja(s, Inches(0.5), Inches(7.05), Inches(9), Inches(0.35), f"Tramoya · ISY1102 · {'Examen Final Transversal' if EFT else 'Evaluación Parcial N°3'} · Jonathan Larraguibel", 10, GRIS)
    caja(s, Inches(12.2), Inches(7.05), Inches(0.7), Inches(0.35), str(n_slide[0]), 10, GRIS, alin=PP_ALIGN.RIGHT)
    return s


def imagen(s, rel, x, y, w=None, h=None):
    ruta = os.path.join(EV, rel)
    iw, ih = Image.open(ruta).size
    if w is not None and h is not None:
        if iw / ih > w / h:
            h2 = int(w * ih / iw); y = y + (h - h2) // 2; h = h2
        else:
            w2 = int(h * iw / ih); x = x + (w - w2) // 2; w = w2
    pic = s.shapes.add_picture(ruta, x, y, w, h)
    pic.line.color.rgb = RGBColor(0xBF, 0xBF, 0xBF)
    return pic


def tabla(s, x, y, w, filas, anchos, tam=12, alto=0.36, colores=None):
    t = s.shapes.add_table(len(filas), len(filas[0]), x, y, w, Inches(alto * len(filas))).table
    for j, a in enumerate(anchos):
        t.columns[j].width = Inches(a)
    for i, fila in enumerate(filas):
        for j, v in enumerate(fila):
            c = t.cell(i, j); c.text = ""
            c.margin_left = c.margin_right = Inches(0.06); c.margin_top = c.margin_bottom = Inches(0.03)
            par = c.text_frame.paragraphs[0]; r = par.add_run(); r.text = str(v)
            r.font.size = Pt(tam); r.font.name = F; r.font.bold = i == 0
            r.font.color.rgb = BLANCO if i == 0 else NEGRO
            c.fill.solid()
            c.fill.fore_color.rgb = AZUL if i == 0 else (colores(i, j, v) if colores and colores(i, j, v) else (RGBColor(0xF2, 0xF2, 0xF2) if i % 2 == 0 else BLANCO))
    return t


# 1. Portada
s = prs.slides.add_slide(VACIA); n_slide[0] += 1
caja(s, 0, 0, W, H, fondo=AZUL)
caja(s, Inches(0.7), Inches(0.5), Inches(8), Inches(0.6), [(("DuocUC", True), ("   |   Escuela de Informática y Telecomunicaciones", False))], 20, BLANCO)
caja(s, Inches(0.7), Inches(1.9), Inches(12), Inches(0.7), "EXAMEN FINAL TRANSVERSAL" if EFT else "EVALUACIÓN PARCIAL N°3", 24, ORO, True)
caja(s, Inches(0.7), Inches(2.6), Inches(12), Inches(1.2), "Tramoya: verificación final de calidad, seguridad y cumplimiento normativo", 38, BLANCO, True)
caja(s, Inches(0.7), Inches(4.0), Inches(12), Inches(0.6), "Ajustes al plan, automatización DevSecOps, incidentes y plan de mantenimiento", 20, BLANCO)
caja(s, Inches(0.7), Inches(5.2), Inches(12), Inches(1.8), [
    "ISY1102 - Seguridad y calidad en el desarrollo de software · Sección 002D",
    "Jonathan Larraguibel · Ingeniería en Informática",
    "Docente: Erwin Enrique Aguilera Segura · 01-12-2026"], 16, BLANCO)

# 2. Introducción
s = diapo("Introducción: qué es Tramoya y qué se verificó", "Introducción")
vinetas(s, Inches(0.5), Inches(1.5), Inches(6.6), Inches(5.3), [
    ("Producto: ", "plataforma web para productoras de eventos pequeñas: clientes con RUT, eventos, cotización y contrato PDF, enlace temporal y auditoría."),
    ("Por qué importa: ", "maneja datos personales de terceros y contratos con montos. Una falla expone a la productora a reclamos y a la Ley 21.719 (vigencia plena en diciembre de 2026)."),
    ("Punto de partida: ", "la iteración anterior terminó NO CERTIFICADA: 1 incidente crítico y 5 graves abiertos."),
    ("Objetivo de esta entrega: ", "corregir, demostrar el cierre con pruebas de regresión y automatizar los controles para que la calidad se mantenga."),
], 17)
caja(s, Inches(7.5), Inches(1.6), Inches(5.3), Inches(5.0), "", fondo=RGBColor(0xF3, 0xF7, 0xFC), borde=AZUL)
caja(s, Inches(7.7), Inches(1.75), Inches(5), Inches(0.5), "Stack y alcance", 18, AZUL, True)
caja(s, Inches(7.7), Inches(2.3), Inches(4.9), Inches(4.2), [
    "Express 4.22 + SQLite · React 19 · JWT · bcrypt · AES-256-GCM · Docker",
    "45 requerimientos: 17 RF, 20 NFR, 8 RB",
    "74 casos de prueba diseñados, 73 ejecutados",
    "Herramientas exigidas: Selenium, JMeter, OWASP ZAP, Lighthouse, GTmetrix, SonarQube",
    "Datos sintéticos; pruebas solo sobre el producto propio (Ley 21.459)",
    "Código y evidencia: github.com/jhonnylarry/tramoya"], 15)

# 3. Reajustes de estrategia
s = diapo("Reajustes de estrategia", "De verificar a mano a controles automáticos con umbral")
cols = [("Basada en riesgo", "Primero el crítico (secreto JWT) y la expresión regular que bloqueaba el servidor; luego graves, moderados y leves. Cada corrección trae su prueba de regresión."),
        ("Seguridad a la izquierda", "SAST, SCA, secretos, contenedor y DAST corren en cada push: el defecto aparece minutos después de escribirse."),
        ("Defensa en profundidad", "Cada riesgo se mira con más de una herramienta: CORS con Jest, ZAP y SonarQube; accesibilidad con axe en Playwright, axe en Selenium y Lighthouse."),
        ("Antes y después medibles", "La evidencia de la iteración 1 se conserva y cada medición se repite con la misma configuración.")]
for i, (t, d) in enumerate(cols):
    x = Inches(0.5 + i * 3.15)
    caja(s, x, Inches(1.6), Inches(3.0), Inches(0.7), t, 17, BLANCO, True, PP_ALIGN.CENTER, AZUL, anc=MSO_ANCHOR.MIDDLE)
    caja(s, x, Inches(2.3), Inches(3.0), Inches(2.6), d, 14, NEGRO, fondo=RGBColor(0xF3, 0xF7, 0xFC), borde=AZUL)
tabla(s, Inches(0.5), Inches(5.15), Inches(12.3), [
    ["Enfoque", "SAST", "DAST", "SCA", "Contenedor", "Secretos", "Pruebas negativas"],
    ["Herramienta", "SonarQube, ESLint", "OWASP ZAP", "npm audit, Trivy", "Trivy image", "gitleaks", "Jest + Supertest"],
    ["Hallazgo real", "Regex explotable (INC-16)", "CSP y CORS (INC-09)", "Express vulnerable (INC-01)", "npm crítico en imagen", "Sin secretos reales", "Sin límite de intentos (INC-05)"],
], [1.5, 1.8, 1.7, 1.9, 1.7, 1.6, 2.1], 12)

# 4. Pipeline
s = diapo("Automatización: pipeline DevSecOps en GitHub Actions", "Reajuste de estrategia · cada control tiene un umbral que bloquea y una norma que lo fundamenta")
imagen(s, "diagramas/devsecops.png", Inches(0.4), Inches(1.45), Inches(12.5), Inches(4.6))
caja(s, Inches(0.5), Inches(6.2), Inches(12.3), Inches(0.8), [(("Resultado: ", True), ("9 trabajos en verde en el último commit. En su primera ejecución el pipeline bloqueó una imagen Docker con una vulnerabilidad crítica que la revisión local no detectó.", False))], 15, NEGRO, fondo=RGBColor(0xFF, 0xF5, 0xEC), borde=ORO)

# 5. Reajustes de pruebas
s = diapo("Reajustes de pruebas", "21 casos nuevos: de 53 a 74")
tabla(s, Inches(0.5), Inches(1.6), Inches(6.4), [
    ["Casos nuevos", "Qué verifican"],
    ["CP-38 a CP-47 (10)", "Una regresión por cada corrección de seguridad, normativa o usabilidad"],
    ["SEL-01 a SEL-08 (8)", "Flujos de negocio en Chrome con Selenium + axe-core"],
    ["ZAP-01 y ZAP-02 (2)", "DAST base y completo con sesión iniciada"],
    ["GT-01 (1)", "Rendimiento de la página medido desde Internet"],
], [2.2, 4.2], 13, 0.55)
vinetas(s, Inches(7.2), Inches(1.6), Inches(5.7), Inches(5.2), [
    ("Criterio de salida: ", "0 críticos o graves abiertos y todos los trabajos del pipeline en verde."),
    ("Seguridad: ", "ZAP sin alertas altas ni medias; 0 vulnerabilidades altas en dependencias e imagen; 0 secretos; puerta de SonarQube OK."),
    ("Rendimiento: ", "< 300 ms y < 1 % de error con 200 usuarios; LCP móvil < 2 s; GTmetrix A o B."),
    ("Accesibilidad: ", "0 violaciones WCAG 2.1 AA y recorrido completo con teclado en tres motores."),
    ("Cobertura: ", "45/45 requerimientos con caso; 73/74 casos ejecutados (NF-14 exige producción)."),
], 15)

# 6. Resultados herramientas
s = diapo("Herramientas exigidas: antes y después", "Ejecución y resultados")
filas = [["Herramienta", "Iteración 1", "Iteración 2", "Estado"],
         ["Selenium WebDriver", "—", "16/16 · 0 violaciones WCAG", "Aprobado"],
         ["JMeter (200 usuarios)", "29,32 ms · máx. 312 ms", "23,71 ms · máx. 90 ms · 0 % error", "Aprobado"],
         ["OWASP ZAP completo", "4 medias · 2 bajas", "0 altas, medias ni bajas", "Aprobado"],
         ["Lighthouse móvil", "LCP 1.396 ms · SEO 91", "100/100/100/100 · LCP 1.359 ms", "Aprobado"],
         ["GTmetrix", "—", "Grado A · 97 % · LCP 1,0 s", "Aprobado"],
         ["SonarQube", "Seg. C · Fiab. C · Mant. A", SQ_TXT, "Aprobado" if sq.get("puerta") == "OK" else "Revisar"],
         ["Jest / Playwright", "39/39 · WebKit 16/18", "49/49 · 18/18 en 3 motores", "Aprobado"],
         ["npm audit / Trivy / gitleaks", "9 vuln. · 1 crítica imagen", "0 · 0 · 0", "Aprobado"]]
tabla(s, Inches(0.5), Inches(1.55), Inches(12.3), filas, [3.0, 3.2, 4.3, 1.8], 14, 0.55,
      colores=lambda i, j, v: (VERDE if v == "Aprobado" else AMAR) if j == 3 else None)

# 7. Evidencia ZAP
s = diapo("Evidencia: OWASP ZAP antes y después", "Resultados, evidencias y capturas")
imagen(s, "capturas/informe/zap_antes.png", Inches(0.5), Inches(1.5), Inches(6.0), Inches(4.4))
imagen(s, "capturas/informe/zap_despues.png", Inches(6.85), Inches(1.5), Inches(6.0), Inches(4.4))
caja(s, Inches(0.5), Inches(6.0), Inches(6.0), Inches(0.9), "25-11-2026: CSP ausente, anti-clickjacking, CORS mal configurado, X-Powered-By (55 s)", 13, NEGRO, alin=PP_ALIGN.CENTER)
caja(s, Inches(6.85), Inches(6.0), Inches(6.0), Inches(0.9), "01-12-2026: solo informativas, ninguna de riesgo (15 s)", 13, NEGRO, alin=PP_ALIGN.CENTER)

# 8. Evidencia rendimiento
s = diapo("Evidencia: rendimiento con JMeter, Lighthouse y GTmetrix", "Resultados, evidencias y capturas")
imagen(s, "capturas/informe/jmeter_200_dashboard.png", Inches(0.4), Inches(1.5), Inches(4.3), Inches(4.5))
imagen(s, "capturas/informe/lighthouse_movil.png", Inches(4.85), Inches(1.5), Inches(4.3), Inches(4.5))
imagen(s, "gtmetrix/gtmetrix_pagina-1.png", Inches(9.3), Inches(1.5), Inches(3.6), Inches(4.5))
for x, w, t in [(0.4, 4.3, "JMeter · 200 usuarios · 23,71 ms · 0 % error · APDEX 1,0"), (4.85, 4.3, "Lighthouse móvil · 100 en las 4 categorías"), (9.3, 3.6, "GTmetrix · grado A · desde Seattle")]:
    caja(s, Inches(x), Inches(6.1), Inches(w), Inches(0.8), t, 13, NEGRO, alin=PP_ALIGN.CENTER)

# 9. Incidentes
s = diapo("Incidentes funcionales, no funcionales, normativos y legales", "16 incidentes registrados · 15 cerrados · 1 en observación")
cuad = [("Funcionales", "Regla o requerimiento incumplido", ["INC-08 Enlace sin vencimiento (RB-8) · MODERADO", "INC-14 Cliente sin campos opcionales · GRAVE", "Cerrados: CP-44 y CP-30"]),
        ("No funcionales", "Seguridad, rendimiento, fiabilidad", ["INC-02 Secreto JWT por defecto · CRÍTICO", "INC-01, 03, 05, 16 · GRAVES", "INC-10, 13 cerrados · INC-07 en observación", "INC-11 Promesas sin manejo · LEVE"]),
        ("Normativos", "Estándares OWASP, WCAG, ISO", ["INC-09 Cabeceras y CORS (OWASP A05) · MODERADO", "INC-15 Teclado en Safari (WCAG 2.4.1) · LEVE", "INC-12 Mensajes sin tildes (ISO 25010) · LEVE"]),
        ("Legales", "Obligaciones de ley", ["INC-04 Contratos sin cifrar (Ley 19.628 art. 11, Ley 21.719) · GRAVE", "INC-06 Sin derecho de supresión (Ley 21.719) · MODERADO", "Cerrados: CP-43 y CP-45"])]
for i, (t, sub, items) in enumerate(cuad):
    x = Inches(0.5 + (i % 2) * 6.25); y = Inches(1.5 + (i // 2) * 2.75)
    caja(s, x, y, Inches(6.05), Inches(0.55), [((t + "  ", True), (sub, False))], 16, BLANCO, fondo=AZUL, anc=MSO_ANCHOR.MIDDLE)
    vinetas(s, x, y + Inches(0.6), Inches(6.05), Inches(2.0), items, 14).fill.solid()
    s.shapes[-1].fill.fore_color.rgb = RGBColor(0xF3, 0xF7, 0xFC)

# 10. Resumen de mejoras
s = diapo("Resumen de mejoras aplicadas", "Cada mitigación tiene su caso de regresión automatizado")
tabla(s, Inches(0.5), Inches(1.5), Inches(12.3), [
    ["Incidente", "Mitigación", "Prueba"],
    ["INC-02 crítico", "Sin secreto por defecto; la app no arranca con menos de 32 caracteres; solo HS256", "CP-38"],
    ["INC-16 grave", "Largo validado antes de la expresión regular; regex sin retroceso", "CP-40"],
    ["INC-05 grave", "5 intentos fallidos → bloqueo de 15 min, 429 y auditoría", "CP-41"],
    ["INC-04 grave", "Documentos cifrados con AES-256-GCM; clave fuera del repositorio", "CP-43"],
    ["INC-01 / imagen", "Express 4.22.3; imagen sin npm, paquetes actualizados, HEALTHCHECK", "npm audit, Trivy"],
    ["INC-03 grave", "HTTPS con TLS 1.3 y HSTS (verificado con certificado de prueba)", "https_inc03"],
    ["INC-08 / INC-06", "Enlace vence a 7 días y se revoca; supresión por anonimización", "CP-44, CP-45"],
    ["INC-09 / 10 / 11 / 12 / 15", "helmet + CSP + CORS; revocación persistente; promesas; tildes; teclado Safari", "CP-39, 42, 46, SEL-07"],
    ["SonarQube S5693", "Tope de subida de 8 MB con respuesta 413", "CP-47"],
], [2.6, 7.6, 2.1], 13, 0.5)

# 11. Mantenimiento
s = diapo("Plan de mantenimiento y cumplimiento legal", "Propuesta de mejora")
imagen(s, "diagramas/mantenimiento.png", Inches(0.4), Inches(1.45), Inches(12.5), Inches(4.0))
vinetas(s, Inches(0.5), Inches(5.55), Inches(12.3), Inches(1.5), [
    ("Pendiente: ", "JMeter sobre PostgreSQL (INC-07), pruebas con personas mayores, monitoreo de disponibilidad y pentest independiente."),
    ("Ley 21.719: ", "registro de tratamientos, plazos de retención, procedimiento para derechos de titulares y protocolo de brechas."),
], 14)

# 12. Conclusión
s = diapo("Conclusión y certificación", "Conclusión")
caja(s, Inches(0.5), Inches(1.5), Inches(12.3), Inches(1.0), [(("Dictamen: APTO PARA PILOTO CONTROLADO.  ", True), ("0 críticos o graves abiertos, 42 de 45 requerimientos conformes (antes 32) y pipeline en verde. Falta lo que el laboratorio no da: usuarios reales, producción y revisión independiente.", False))], 16, NEGRO, fondo=VERDE, borde=RGBColor(0x37, 0x86, 0x3C), anc=MSO_ANCHOR.MIDDLE)
vinetas(s, Inches(0.5), Inches(2.8), Inches(12.3), Inches(4.0), [
    ("Ninguna herramienta basta sola: ", "los casos funcionales aprobaban con un secreto por defecto y una regex explotable; los encontraron SAST, DAST y pruebas negativas. ZAP y SonarQube, en cambio, no saben que un enlace debe vencer a los 7 días."),
    ("Automatizar protege lo logrado: ", "el pipeline detectó en su primera ejecución lo que la revisión manual no vio, y cada corrección queda vigilada por su prueba."),
    ("La automatización no reemplaza el criterio: ", "cada falso positivo de gitleaks y ESLint se revisó y documentó antes de aceptarlo."),
    ("La ley cambia el estándar: ", "con la Ley 21.719 no basta con no filtrar datos; hay que demostrar que se protegen y atender a los titulares."),
], 16)

out = os.path.join(AQUI, NOMBRE + ".pptx")
prs.save(out)
print("ok", out, n_slide[0], "diapositivas")

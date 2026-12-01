// Pruebas de extremo a extremo con Selenium WebDriver + accesibilidad automatica (axe-core)
// Mismo flujo de negocio que e2e.js, ejecutado con Selenium. Uso: BASE=http://localhost:3000 node e2e/selenium.js
const { Builder, By, Key, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const AxeBuilder = require('@axe-core/webdriverjs');
const fs = require('fs');
const path = require('path');
const os = require('os');
const BASE = process.env.BASE || 'http://localhost:3000';
const PW = 'Clave-Segura-2026!';
const CAP = 'evidencia/capturas/selenium';
const res = [];
const reg = (id, ok, det) => { res.push({ id, ok, det }); console.log(`${ok ? 'PASA ' : 'FALLA'} ${id} ${det || ''}`); };

(async () => {
  fs.mkdirSync(CAP, { recursive: true });
  const opciones = new chrome.Options().addArguments('--window-size=1280,800');
  if (process.env.HEADLESS !== '0') opciones.addArguments('--headless=new');
  const driver = await new Builder().forBrowser('chrome').setChromeOptions(opciones).build();
  const inicio = Date.now();
  const caps = await driver.getCapabilities();
  console.log('Navegador:', caps.getBrowserName(), caps.getBrowserVersion());

  // Localizadores por texto visible de la etiqueta, como los lee una persona o un lector de pantalla
  const campo = async (etiqueta) => {
    const label = await driver.wait(until.elementLocated(By.xpath(`//label[normalize-space(.)="${etiqueta}" or normalize-space(text()[1])="${etiqueta}"]`)), 5000);
    return driver.findElement(By.id(await label.getAttribute('for')));
  };
  // Vacia el campo avisando a React (clear() de WebDriver no dispara el evento input) y luego escribe como un usuario
  const vaciar = (e) => driver.executeScript('const e = arguments[0]; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; s.call(e, ""); e.dispatchEvent(new Event("input", { bubbles: true }));', e);
  const escribir = async (etiqueta, valor) => { const c = await campo(etiqueta); await vaciar(c); await c.sendKeys(valor); };
  const boton = (texto) => driver.wait(until.elementLocated(By.xpath(`//button[normalize-space(.)="${texto}" or @aria-label="${texto}"]`)), 5000);
  const titulo = (texto) => driver.wait(until.elementLocated(By.xpath(`//*[self::h1 or self::h2][normalize-space(.)="${texto}"]`)), 5000);
  const texto = (t) => driver.wait(until.elementLocated(By.xpath(`//*[contains(normalize-space(.), "${t}") and not(*[contains(normalize-space(.), "${t}")])]`)), 5000);
  const alerta = async () => (await driver.wait(until.elementLocated(By.css('[role="alert"]')), 5000)).getText();
  const captura = async (nombre) => fs.writeFileSync(`${CAP}/${nombre}.png`, await driver.takeScreenshot(), 'base64');
  const axe = async (nombre) => {
    const r = await new AxeBuilder(driver).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    reg(`SEL-AXE ${nombre}`, r.violations.length === 0, r.violations.map((v) => `${v.id}(${v.impact})`).join('; ') || '0 violaciones WCAG 2.1 A/AA');
  };

  try {
    const usuario = `sel${Date.now().toString().slice(-6)}`;

    // SEL-01 registro con politica de contrasena y luego inicio de sesion (RF-1.1, RF-2.1)
    await driver.get(BASE);
    await (await driver.wait(until.elementLocated(By.xpath('//button[contains(., "No tengo cuenta")]')), 5000)).click();
    await escribir('Usuario', usuario);
    await escribir('Correo electrónico', `${usuario}@pyme.cl`);
    await escribir('Contraseña', 'corta');
    await (await boton('Registrarme')).click();
    const msgPolitica = await alerta();
    reg('SEL-01a politica de contrasena visible al usuario', /12 caracteres/.test(msgPolitica), msgPolitica);
    await escribir('Contraseña', PW);
    await (await boton('Registrarme')).click();
    await escribir('Usuario', usuario);
    await escribir('Contraseña', PW);
    await (await boton('Entrar')).click();
    await titulo('Cree su productora');
    reg('SEL-01b registro e inicio de sesion llevan a crear productora', true);
    await captura('01_crear_productora');

    // SEL-02 crear productora: quien la crea queda como administrador (RF-2.2, RF-2.3)
    await escribir('Nombre de la productora', 'Producciones Selenium');
    await escribir('Dirección', 'Av. Providencia 1234');
    await escribir('Teléfono', '221234567');
    await escribir('Correo de la productora', `contacto${usuario}@prod.cl`);
    await (await boton('Crear productora')).click();
    await titulo('Clientes');
    reg('SEL-02 crear productora deja al usuario como administrador en Clientes', await (await boton('Crear cliente')).isDisplayed());

    // SEL-03 validacion de RUT con digito verificador (RF-4.3)
    await escribir('RUT', '12.345.678-4');
    await escribir('Nombre', 'Feria Raices');
    await escribir('Información de contacto', 'raices@cliente.cl');
    await (await boton('Crear cliente')).click();
    const msgRut = await alerta();
    reg('SEL-03a RUT con digito verificador incorrecto es rechazado con mensaje claro', /dígito verificador/.test(msgRut), msgRut);
    await escribir('RUT', '12.345.678-5');
    await (await boton('Crear cliente')).click();
    await texto('Cliente creado.');
    reg('SEL-03b RUT valido permite crear el cliente', true);
    await axe('clientes');
    await captura('02_clientes');

    // SEL-04 entrada con caracteres no permitidos (RF-4.3, NFR-SEG-5)
    await escribir('RUT', '76.086.428-5');
    await escribir('Nombre', 'Cliente <script>');
    await (await boton('Crear cliente')).click();
    const msgVal = await alerta();
    reg('SEL-04 nombre con "<script>" es rechazado con mensaje amigable', /Revise los datos del cliente/.test(msgVal), msgVal);

    // SEL-05 flujo cliente -> eventos, estado inicial cotizado (RF-5.1, RF-5.4, NFR-USAB-4)
    await (await driver.wait(until.elementLocated(By.xpath('//button[contains(@aria-label, "Ver eventos de Feria Raices") or contains(., "Ver eventos de Feria Raices")]')), 5000)).click();
    await driver.wait(until.elementLocated(By.xpath('//h2[contains(., "Eventos de Feria Raices")]')), 5000);
    const enDias = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    await escribir('Nombre del evento', 'Feria de primavera');
    const fecha = await campo('Fecha del evento');
    await driver.executeScript('const [e, v] = arguments; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; s.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true }));', fecha, enDias(20));
    await escribir('Recinto', 'Parque Bustamante');
    await escribir('Aforo (personas)', '600');
    await escribir('Monto en pesos', '3800000');
    await (await boton('Crear evento')).click();
    await texto('Evento creado como cotizado.');
    const estado1 = await driver.findElement(By.css('.estado')).getText();
    reg('SEL-05 evento nuevo queda en estado Cotizado', estado1 === 'Cotizado', `estado=${estado1}`);

    // SEL-06 RB-7: no se confirma sin contrato; con contrato queda Proximo (<= 30 dias)
    await (await boton('Confirmar Feria de primavera')).click();
    const msgSinContrato = await alerta();
    reg('SEL-06a RB-7 no permite confirmar sin contrato y lo explica', /adjunte el contrato/.test(msgSinContrato), msgSinContrato);
    const pdf = path.join(os.tmpdir(), 'contrato_selenium.pdf');
    fs.writeFileSync(pdf, '%PDF-1.4 prueba');
    await (await campo('Adjuntar contrato (PDF) de Feria de primavera')).sendKeys(pdf);
    await texto('Contrato adjuntado.');
    await (await boton('Confirmar Feria de primavera')).click();
    await texto('Evento confirmado.');
    const estado2 = await driver.findElement(By.css('.estado')).getText();
    reg('SEL-06b con contrato adjunto el evento a 20 dias queda Proximo', estado2 === 'Próximo', `estado=${estado2}`);
    await axe('eventos');
    await captura('03_eventos');

    // SEL-07 navegacion con teclado: enlace para saltar al contenido y login solo con teclado (NFR-USAB-2)
    await driver.get(BASE);
    await titulo('Iniciar sesión');
    await driver.findElement(By.css('body')).sendKeys(Key.TAB);
    const foco = await driver.executeScript('const a = document.activeElement; return `${a.tagName}.${a.className}`;');
    reg('SEL-07a primer Tab enfoca el enlace "Saltar al contenido"', /^A\.saltar/.test(foco), foco);
    await driver.actions().sendKeys(Key.TAB, usuario, Key.TAB, PW, Key.ENTER).perform();
    const okTeclado = await titulo('Clientes').then(() => true, () => false);
    reg('SEL-07b login completo usando solo teclado', okTeclado);

    // SEL-08 diseno responsivo sin desplazamiento horizontal (NFR-COMPAT-2)
    for (const [nombre, w, h] of [['movil', 375, 812], ['tablet', 768, 1024], ['escritorio', 1440, 900]]) {
      await driver.manage().window().setRect({ width: w, height: h });
      await driver.sleep(300);
      const desborda = await driver.executeScript('return document.documentElement.scrollWidth > document.documentElement.clientWidth;');
      reg(`SEL-08 ${nombre} (${w}x${h}) sin desborde horizontal`, !desborda);
      await captura(`04_${nombre}`);
    }
  } catch (e) {
    reg('SEL-ERROR ejecucion interrumpida', false, e.message.split('\n')[0]);
    await captura('error').catch(() => {});
  } finally {
    await driver.quit();
  }
  const seg = ((Date.now() - inicio) / 1000).toFixed(1);
  fs.writeFileSync('evidencia/selenium_resultados.json', JSON.stringify({ navegador: `${caps.getBrowserName()} ${caps.getBrowserVersion()}`, duracion_s: Number(seg), casos: res }, null, 2));
  console.log(`\nTotal: ${res.length} | Pasaron: ${res.filter((r) => r.ok).length} | Fallaron: ${res.filter((r) => !r.ok).length} | Duracion: ${seg} s`);
  if (res.some((r) => !r.ok)) process.exitCode = 1;
})();

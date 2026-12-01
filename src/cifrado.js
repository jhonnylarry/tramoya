// NFR-SEG-3: cifrado en reposo de cotizaciones y contratos con AES-256-GCM.
// Formato del archivo: iv (12 bytes) | etiqueta de autenticacion (16 bytes) | contenido cifrado.
const crypto = require('crypto');

function claveDesde(hex) {
  if (typeof hex !== 'string' || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('DOCS_KEY debe ser una clave de 32 bytes en hexadecimal (64 caracteres): el servidor no arranca sin ella (NFR-SEG-3)');
  }
  return Buffer.from(hex, 'hex');
}

function cifrar(clave, datos) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', clave, iv);
  const cuerpo = Buffer.concat([c.update(datos), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), cuerpo]);
}

// Lanza error si el archivo fue alterado o la clave no corresponde
function descifrar(clave, archivo) {
  const d = crypto.createDecipheriv('aes-256-gcm', clave, archivo.subarray(0, 12));
  d.setAuthTag(archivo.subarray(12, 28));
  return Buffer.concat([d.update(archivo.subarray(28)), d.final()]);
}

module.exports = { claveDesde, cifrar, descifrar };

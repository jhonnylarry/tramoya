// Pruebas de regresion de la segunda iteracion: una por cada incidente corregido (CP-38 a CP-47)
process.env.JWT_SECRET = 'clave-de-pruebas-jest-' + require('crypto').randomBytes(16).toString('hex');
process.env.DOCS_KEY = require('crypto').randomBytes(32).toString('hex');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { crearApp } = require('../src/app');

const PW = 'Clave-Segura-2026!';
const PDF = Buffer.from('%PDF-1.4 cotizacion de prueba');
const DIA = 24 * 60 * 60 * 1000;
let app, db, dir, reloj;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tramoya-it2-'));
  reloj = Date.now();
  ({ app, db } = crearApp({ storageDir: dir, ahora: () => reloj }));
});

const auth = (t) => ({ Authorization: `Bearer ${t}` });
async function registrar(usuario) {
  await request(app).post('/api/auth/register').send({ usuario, password: PW, correo: `${usuario}@mail.cl` });
  return (await request(app).post('/api/auth/login').send({ usuario, password: PW })).body.token;
}
async function eventoConCotizacion() {
  const t = await registrar('ana');
  const pid = (await request(app).post('/api/productoras').set(auth(t)).send({ nombre: 'Producciones Sur', direccion: 'Av. Matta 456', telefono: '221234567', correo: 'contacto@sur.cl' })).body.id;
  const cid = (await request(app).post(`/api/productoras/${pid}/clientes`).set(auth(t)).send({ tipo: 'persona', rut: '12.345.678-5', nombre: 'Ana Perez', contacto: 'ana@cliente.cl' })).body.id;
  const eid = (await request(app).post('/api/eventos').set(auth(t)).send({ cliente_id: cid, titulo: 'Matrimonio', fecha_evento: '2027-02-14', recinto: 'Casona', aforo: 120, monto: 6000000 })).body.id;
  const did = (await request(app).post(`/api/eventos/${eid}/documentos`).set(auth(t)).field('tipo', 'cotizacion').attach('archivo', PDF, 'cotizacion.pdf')).body.id;
  return { t, pid, cid, eid, did };
}

describe('Segunda iteracion: regresion de incidentes corregidos', () => {
  test('CP-38 INC-02 la aplicacion no arranca sin secreto propio y rechaza tokens firmados con el antiguo valor por defecto', async () => {
    expect(() => crearApp({ storageDir: dir, secreto: '' })).toThrow(/JWT_SECRET/);
    expect(() => crearApp({ storageDir: dir, secreto: 'corto' })).toThrow(/32 caracteres/);
    const falso = jwt.sign({ sub: 1, usuario: 'intruso' }, 'tramoya-dev-secret', { expiresIn: '15m', jwtid: 'x' });
    const r = await request(app).get('/api/productoras').set(auth(falso));
    expect(r.status).toBe(401);
  });

  test('CP-39 INC-09 cabeceras de seguridad presentes, sin X-Powered-By y sin CORS para origenes ajenos', async () => {
    const r = await request(app).get('/api/health').set('Origin', 'https://sitio-ajeno.example');
    expect(r.headers['content-security-policy']).toMatch(/default-src 'self'/);
    expect(r.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['strict-transport-security']).toMatch(/max-age=/);
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('CP-40 INC-16 un correo de 95.003 caracteres se rechaza al instante y los correos normales siguen aceptados', async () => {
    const largo = 'a@' + 'a'.repeat(95000) + '.c';
    const t0 = Date.now();
    const r = await request(app).post('/api/auth/register').send({ usuario: 'redos', password: PW, correo: largo });
    const ms = Date.now() - t0;
    console.log('CP-40 tiempo con correo de 95.003 caracteres (ms):', ms);
    expect(r.status).toBe(400);
    expect(ms).toBeLessThan(200);
    for (const [u, c] of [['n1', 'a@b.cl'], ['n2', 'nombre.apellido@empresa.co.cl']]) {
      expect((await request(app).post('/api/auth/register').send({ usuario: u, password: PW, correo: c })).status).toBe(201);
    }
  });

  test('CP-41 INC-05 tras 5 intentos fallidos el usuario queda bloqueado 15 minutos, incluso con la clave correcta', async () => {
    await registrar('bea');
    for (let i = 0; i < 5; i++) {
      expect((await request(app).post('/api/auth/login').send({ usuario: 'bea', password: 'Incorrecta-2026!' })).status).toBe(401);
    }
    const bloqueado = await request(app).post('/api/auth/login').send({ usuario: 'bea', password: PW });
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.headers['retry-after']).toBeDefined();
    expect(db.prepare("SELECT COUNT(*) n FROM auditoria WHERE accion='bloqueo_login'").get().n).toBe(1);
    reloj += 15 * 60 * 1000 + 1000;
    expect((await request(app).post('/api/auth/login').send({ usuario: 'bea', password: PW })).status).toBe(200);
  });

  test('CP-42 INC-10 un token revocado sigue revocado despues de reiniciar el servidor', async () => {
    const archivo = path.join(dir, 'tramoya.db');
    ({ app, db } = crearApp({ dbRuta: archivo, storageDir: dir }));
    const t = await registrar('caro');
    await request(app).post('/api/auth/logout').set(auth(t));
    db.close();
    ({ app, db } = crearApp({ dbRuta: archivo, storageDir: dir }));
    expect((await request(app).get('/api/productoras').set(auth(t))).status).toBe(401);
  });

  test('CP-43 INC-04 el documento queda cifrado en disco y se descarga intacto', async () => {
    const { t, did } = await eventoConCotizacion();
    const { ruta } = db.prepare('SELECT ruta FROM documentos WHERE id=?').get(did);
    const enDisco = fs.readFileSync(path.join(dir, ruta));
    expect(enDisco.includes(Buffer.from('%PDF'))).toBe(false);
    expect(enDisco.includes(Buffer.from('cotizacion de prueba'))).toBe(false);
    const r = await request(app).get(`/api/documentos/${did}`).set(auth(t)).buffer(true).parse((res, cb) => { const p = []; res.on('data', (c) => p.push(c)); res.on('end', () => cb(null, Buffer.concat(p))); });
    expect(r.status).toBe(200);
    expect(Buffer.compare(r.body, PDF)).toBe(0);
  });

  test('CP-44 INC-08 RB-8 el enlace de cotizacion vence a los 7 dias, se puede revocar y cada descarga se audita', async () => {
    const { t, eid } = await eventoConCotizacion();
    const url1 = (await request(app).post(`/api/eventos/${eid}/compartir`).set(auth(t))).body.url;
    expect((await request(app).get(url1)).status).toBe(200);
    expect(db.prepare("SELECT COUNT(*) n FROM auditoria WHERE accion='descargar_enlace'").get().n).toBe(1);
    reloj += 8 * DIA;
    expect((await request(app).get(url1)).status).toBe(410);
    const t2 = (await request(app).post('/api/auth/login').send({ usuario: 'ana', password: PW })).body.token;
    const url2 = (await request(app).post(`/api/eventos/${eid}/compartir`).set(auth(t2))).body.url;
    expect((await request(app).delete(`/api/enlaces/${url2.split('/').pop()}`).set(auth(t2))).status).toBe(200);
    expect((await request(app).get(url2)).status).toBe(410);
  });

  test('CP-45 INC-06 Ley 21.719 la supresion borra los datos personales del titular y queda auditada', async () => {
    const { t, cid } = await eventoConCotizacion();
    const r = await request(app).delete(`/api/clientes/${cid}?confirmar=true&suprimir=true`).set(auth(t));
    expect(r.body.suprimido).toBe(true);
    const c = db.prepare('SELECT * FROM clientes WHERE id=?').get(cid);
    expect(c.rut).toBe('SUPRIMIDO');
    expect(JSON.stringify(c)).not.toMatch(/12345678|Ana Perez|ana@cliente/);
    expect(db.prepare("SELECT COUNT(*) n FROM auditoria WHERE accion='suprimir'").get().n).toBe(1);
  });

  test('CP-46 INC-12 los mensajes de error de la API estan en espanol correcto', async () => {
    const r = await request(app).post('/api/auth/login').send({ usuario: 'nadie', password: 'x' });
    expect(r.body.error).toBe('Credenciales inválidas');
  });

  test('CP-47 S5693 un archivo sobre 8 MB se rechaza con 413 y no queda guardado', async () => {
    const { t, eid } = await eventoConCotizacion();
    const grande = Buffer.concat([Buffer.from('%PDF-1.4 '), Buffer.alloc(8000001, 0x20)]);
    const r = await request(app).post(`/api/eventos/${eid}/documentos`).set(auth(t)).field('tipo', 'contrato').attach('archivo', grande, 'contrato.pdf');
    expect(r.status).toBe(413);
    expect(r.body.error).toBe('El archivo supera el máximo de 8 MB');
    expect(db.prepare("SELECT COUNT(*) n FROM documentos WHERE tipo='contrato'").get().n).toBe(0);
  });
});

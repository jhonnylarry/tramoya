const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { crearDb } = require('./db');
const v = require('./validacion');
const { calcularEstado } = require('./eventos');
const cifrado = require('./cifrado');

const TIPOS_DOC = ['cotizacion', 'contrato'];
const ROLES = ['administrador', 'coordinador'];
const MAX_FALLOS = 5;
const BLOQUEO_MS = 15 * 60 * 1000;
const VIGENCIA_ENLACE_MS = 7 * 24 * 60 * 60 * 1000;

function crearApp({
  dbRuta = ':memory:', storageDir = path.join(__dirname, '..', 'storage'),
  secreto = process.env.JWT_SECRET, claveDocs = process.env.DOCS_KEY,
  origenes = process.env.CORS_ORIGENES, ahora = Date.now,
} = {}) {
  // INC-02: sin valor por defecto; el servidor no arranca sin un secreto propio de al menos 32 caracteres
  if (typeof secreto !== 'string' || secreto.length < 32) {
    throw new Error('JWT_SECRET no definido o con menos de 32 caracteres: el servidor no arranca sin un secreto propio (NFR-SEG-9)');
  }
  const SECRET = secreto;
  const CLAVE_DOCS = cifrado.claveDesde(claveDocs);
  const db = crearDb(dbRuta);
  const app = express();
  // INC-09: cabeceras de seguridad (CSP, anti-clickjacking, nosniff, HSTS), sin X-Powered-By,
  // y CORS solo para los origenes declarados (por defecto ninguno: el frontend se sirve desde el mismo origen)
  // upgrade-insecure-requests se omite: en HTTP de desarrollo Safari intentaba cargar los recursos por HTTPS y la pagina quedaba en blanco
  app.use(helmet({ contentSecurityPolicy: { directives: { 'style-src': ["'self'"], 'font-src': ["'self'"], 'upgrade-insecure-requests': null } } }));
  app.use(cors({ origin: origenes ? origenes.split(',').map((o) => o.trim()) : false }));
  app.use(express.json({ limit: '100kb' }));
  fs.mkdirSync(storageDir, { recursive: true });
  // Tope de 8 MB (SonarQube S5693): el archivo se procesa en memoria para cifrarlo, asi que un tope alto multiplica
  // el consumo de RAM con subidas simultaneas. Un contrato o cotizacion en PDF pesa bastante menos (CP-29 usa 5 MB).
  const MAX_ARCHIVO = 8000000;
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_ARCHIVO, files: 1 } });

  const audit = (productoraId, usuarioId, accion, objeto, objetoId) =>
    db.prepare('INSERT INTO auditoria (productora_id, usuario_id, accion, objeto, objeto_id, fecha) VALUES (?,?,?,?,?,?)')
      .run(productoraId ?? null, usuarioId ?? null, accion, objeto, objetoId ?? null, new Date().toISOString());

  // ---------- middlewares ----------
  function auth(req, res, next) {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'No autenticado' });
    try {
      const p = jwt.verify(token, SECRET, { algorithms: ['HS256'] });
      if (db.prepare('SELECT 1 FROM revocados WHERE jti=?').get(p.jti)) return res.status(401).json({ error: 'Sesión revocada' });
      req.user = p;
      next();
    } catch (e) {
      return res.status(401).json({ error: 'Token inválido o expirado' });
    }
  }

  // RB-2: solo usuarios con relacion en productora_usuarios. Devuelve rol o null
  function rolEn(productoraId, usuarioId) {
    const r = db.prepare('SELECT rol FROM productora_usuarios WHERE productora_id=? AND usuario_id=?').get(productoraId, usuarioId);
    return r ? r.rol : null;
  }
  const exigirMiembro = (req, res, next) => {
    const pid = Number(req.params.productoraId);
    const rol = rolEn(pid, req.user.sub);
    if (!rol) return res.status(403).json({ error: 'Sin acceso a la productora' });
    req.productoraId = pid; req.rol = rol;
    next();
  };
  const exigirAdmin = (req, res, next) => {
    if (req.rol !== 'administrador') return res.status(403).json({ error: 'Solo administradores' });
    next();
  };

  // ---------- RF-1 / RF-2 ----------
  app.post('/api/auth/register', (req, res) => {
    const { usuario, password, correo } = req.body || {};
    if (!v.texto(usuario, 40) || !/^[A-Za-z0-9_.-]+$/.test(usuario)) return res.status(400).json({ error: 'Usuario inválido' });
    if (!v.validarCorreo(correo)) return res.status(400).json({ error: 'Correo inválido' });
    if (!v.validarPassword(password)) return res.status(400).json({ error: 'La contraseña no cumple la política' });
    if (db.prepare('SELECT 1 FROM usuarios WHERE usuario=?').get(usuario)) return res.status(409).json({ error: 'Usuario ya existe' });
    const hash = bcrypt.hashSync(password, 10);
    const r = db.prepare('INSERT INTO usuarios (usuario, correo, password_hash) VALUES (?,?,?)').run(usuario, correo, hash);
    audit(null, r.lastInsertRowid, 'registro', 'usuario', r.lastInsertRowid);
    res.status(201).json({ id: Number(r.lastInsertRowid), usuario });
  });

  // INC-05: tras 5 intentos fallidos del mismo usuario desde la misma IP, bloqueo de 15 minutos
  app.post('/api/auth/login', (req, res) => {
    const { usuario, password } = req.body || {};
    const clave = `${String(usuario).slice(0, 40)}|${req.ip}`;
    const intento = db.prepare('SELECT * FROM intentos WHERE clave=?').get(clave);
    if (intento && intento.bloqueado_hasta > ahora()) {
      res.set('Retry-After', String(Math.ceil((intento.bloqueado_hasta - ahora()) / 1000)));
      return res.status(429).json({ error: 'Cuenta bloqueada temporalmente por intentos fallidos' });
    }
    const u = typeof usuario === 'string' ? db.prepare('SELECT * FROM usuarios WHERE usuario=?').get(usuario) : null;
    if (!u || typeof password !== 'string' || !bcrypt.compareSync(password, u.password_hash)) {
      const fallos = (intento && intento.bloqueado_hasta <= ahora() && intento.bloqueado_hasta > 0 ? 0 : intento ? intento.fallos : 0) + 1;
      const hasta = fallos >= MAX_FALLOS ? ahora() + BLOQUEO_MS : 0;
      db.prepare('INSERT OR REPLACE INTO intentos (clave, fallos, bloqueado_hasta) VALUES (?,?,?)').run(clave, hasta ? 0 : fallos, hasta);
      if (hasta) audit(null, u ? u.id : null, 'bloqueo_login', 'usuario', u ? u.id : null);
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    db.prepare('DELETE FROM intentos WHERE clave=?').run(clave);
    const token = jwt.sign({ sub: u.id, usuario: u.usuario }, SECRET, { expiresIn: '15m', jwtid: crypto.randomUUID() });
    audit(null, u.id, 'login', 'usuario', u.id);
    res.json({ token });
  });

  app.post('/api/auth/logout', auth, (req, res) => {
    // INC-10: la revocacion se guarda en la base y sobrevive a un reinicio
    db.prepare('INSERT OR IGNORE INTO revocados (jti, expira) VALUES (?,?)').run(req.user.jti, req.user.exp);
    audit(null, req.user.sub, 'logout', 'usuario', req.user.sub);
    res.json({ ok: true });
  });

  app.post('/api/productoras', auth, (req, res) => {
    const { nombre, direccion, telefono, correo } = req.body || {};
    if (!v.texto(nombre, 80) || !v.texto(direccion, 120) || !v.texto(telefono, 20) || !v.validarCorreo(correo)) {
      return res.status(400).json({ error: 'Datos de productora inválidos' });
    }
    // RB-1: correo principal unico entre productoras
    if (db.prepare('SELECT 1 FROM productoras WHERE correo=?').get(correo)) return res.status(409).json({ error: 'Correo ya asociado a otra productora' });
    const e = db.prepare('INSERT INTO productoras (nombre, direccion, telefono, correo) VALUES (?,?,?,?)')
      .run(v.sanear(nombre), v.sanear(direccion), telefono, correo);
    // RF-2.3: primer usuario = administrador
    db.prepare('INSERT INTO productora_usuarios (productora_id, usuario_id, rol) VALUES (?,?,?)').run(e.lastInsertRowid, req.user.sub, 'administrador');
    audit(e.lastInsertRowid, req.user.sub, 'crear', 'productora', e.lastInsertRowid);
    res.status(201).json({ id: Number(e.lastInsertRowid), rol: 'administrador' });
  });

  // Productoras a las que pertenece el usuario autenticado (para el frontend)
  app.get('/api/productoras', auth, (req, res) => {
    const filas = db.prepare('SELECT p.id, p.nombre, pu.rol FROM productoras p JOIN productora_usuarios pu ON pu.productora_id=p.id WHERE pu.usuario_id=?').all(req.user.sub);
    res.json({ datos: filas });
  });

  app.get('/api/productoras/:productoraId/usuarios', auth, exigirMiembro, exigirAdmin, (req, res) => {
    const filas = db.prepare('SELECT u.id, u.usuario, pu.rol FROM productora_usuarios pu JOIN usuarios u ON u.id=pu.usuario_id WHERE pu.productora_id=?').all(req.productoraId);
    res.json({ datos: filas });
  });

  // ---------- RF-3 equipo de la productora ----------
  app.post('/api/productoras/:productoraId/usuarios', auth, exigirMiembro, exigirAdmin, (req, res) => {
    const { usuario, rol } = req.body || {};
    if (!ROLES.includes(rol)) return res.status(400).json({ error: 'Rol inválido' });
    const u = db.prepare('SELECT id FROM usuarios WHERE usuario=?').get(String(usuario));
    if (!u) return res.status(404).json({ error: 'Usuario no existe' });
    db.prepare('INSERT OR REPLACE INTO productora_usuarios (productora_id, usuario_id, rol) VALUES (?,?,?)').run(req.productoraId, u.id, rol);
    audit(req.productoraId, req.user.sub, 'crear', 'usuario_productora', u.id);
    res.status(201).json({ usuario_id: u.id, rol });
  });

  app.put('/api/productoras/:productoraId/usuarios/:uid', auth, exigirMiembro, exigirAdmin, (req, res) => {
    const { rol } = req.body || {};
    if (!ROLES.includes(rol)) return res.status(400).json({ error: 'Rol inválido' });
    const r = db.prepare('UPDATE productora_usuarios SET rol=? WHERE productora_id=? AND usuario_id=?').run(rol, req.productoraId, Number(req.params.uid));
    if (!r.changes) return res.status(404).json({ error: 'No encontrado' });
    audit(req.productoraId, req.user.sub, 'editar', 'usuario_productora', Number(req.params.uid));
    res.json({ ok: true });
  });

  app.delete('/api/productoras/:productoraId/usuarios/:uid', auth, exigirMiembro, exigirAdmin, (req, res) => {
    const r = db.prepare('DELETE FROM productora_usuarios WHERE productora_id=? AND usuario_id=?').run(req.productoraId, Number(req.params.uid));
    if (!r.changes) return res.status(404).json({ error: 'No encontrado' });
    audit(req.productoraId, req.user.sub, 'eliminar', 'usuario_productora', Number(req.params.uid));
    res.json({ ok: true });
  });

  // ---------- RF-4 clientes organizadores ----------
  function datosCliente(b) {
    if (!v.validarNombreCliente(b.nombre)) return null;
    if (!['persona', 'empresa'].includes(b.tipo)) return null;
    if (!v.validarRut(b.rut)) return null;
    for (const k of ['descripcion', 'direccion', 'contacto']) {
      if (b[k] !== undefined && b[k] !== '' && !v.texto(String(b[k]), 200)) return null; // campos opcionales pueden venir vacios
    }
    return {
      nombre: b.nombre, tipo: b.tipo, rut: b.rut.replace(/\./g, '').toUpperCase(),
      descripcion: v.sanear(b.descripcion || ''), direccion: v.sanear(b.direccion || ''), contacto: v.sanear(b.contacto || ''),
    };
  }

  app.post('/api/productoras/:productoraId/clientes', auth, exigirMiembro, exigirAdmin, (req, res) => {
    const d = datosCliente(req.body || {});
    if (!d) return res.status(400).json({ error: 'Datos de cliente inválidos' });
    const r = db.prepare('INSERT INTO clientes (productora_id, tipo, rut, nombre, descripcion, direccion, contacto) VALUES (?,?,?,?,?,?,?)')
      .run(req.productoraId, d.tipo, d.rut, d.nombre, d.descripcion, d.direccion, d.contacto);
    audit(req.productoraId, req.user.sub, 'crear', 'cliente', r.lastInsertRowid);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  });

  app.get('/api/productoras/:productoraId/clientes', auth, exigirMiembro, (req, res) => {
    const pagina = Math.max(1, Number.parseInt(req.query.pagina, 10) || 1);
    const tam = Math.min(50, Math.max(1, Number.parseInt(req.query.tam, 10) || 10));
    const filtro = `%${String(req.query.nombre || '')}%`;
    const filas = db.prepare('SELECT id, tipo, rut, nombre, descripcion, direccion, contacto FROM clientes WHERE productora_id=? AND activo=1 AND nombre LIKE ? ORDER BY id LIMIT ? OFFSET ?')
      .all(req.productoraId, filtro, tam, (pagina - 1) * tam);
    res.json({ pagina, tam, datos: filas });
  });

  function clienteDe(id) { return db.prepare('SELECT * FROM clientes WHERE id=? AND activo=1').get(Number(id)); }

  app.put('/api/clientes/:id', auth, (req, res) => {
    const c = clienteDe(req.params.id);
    if (!c) return res.status(404).json({ error: 'No encontrado' });
    if (rolEn(c.productora_id, req.user.sub) !== 'administrador') return res.status(403).json({ error: 'Solo administradores' });
    const d = datosCliente(req.body || {});
    if (!d) return res.status(400).json({ error: 'Datos de cliente inválidos' });
    db.prepare('UPDATE clientes SET tipo=?, rut=?, nombre=?, descripcion=?, direccion=?, contacto=? WHERE id=?').run(d.tipo, d.rut, d.nombre, d.descripcion, d.direccion, d.contacto, c.id);
    audit(c.productora_id, req.user.sub, 'editar', 'cliente', c.id);
    res.json({ ok: true });
  });

  // Eliminacion logica con confirmacion explicita (criterio RF-4.2)
  app.delete('/api/clientes/:id', auth, (req, res) => {
    const c = clienteDe(req.params.id);
    if (!c) return res.status(404).json({ error: 'No encontrado' });
    if (rolEn(c.productora_id, req.user.sub) !== 'administrador') return res.status(403).json({ error: 'Solo administradores' });
    if (req.query.confirmar !== 'true') return res.status(400).json({ error: 'Se requiere confirmación' });
    // INC-06 (Ley 21.719): con suprimir=true se borran los datos personales del titular; los eventos se conservan
    // sin datos identificables por la obligacion tributaria de respaldar lo facturado
    if (req.query.suprimir === 'true') {
      db.prepare("UPDATE clientes SET activo=0, rut='SUPRIMIDO', nombre='Titular suprimido', descripcion='', direccion='', contacto='' WHERE id=?").run(c.id);
      audit(c.productora_id, req.user.sub, 'suprimir', 'cliente', c.id);
      return res.json({ ok: true, suprimido: true });
    }
    db.prepare('UPDATE clientes SET activo=0 WHERE id=?').run(c.id);
    audit(c.productora_id, req.user.sub, 'eliminar', 'cliente', c.id);
    res.json({ ok: true });
  });

  // ---------- RF-5 eventos, cotizacion y contrato ----------
  function eventoConAcceso(id, userId) {
    const k = db.prepare('SELECT ev.*, cl.productora_id FROM eventos ev JOIN clientes cl ON cl.id=ev.cliente_id WHERE ev.id=?').get(Number(id));
    if (!k) return { error: 404 };
    const rol = rolEn(k.productora_id, userId);
    if (!rol) return { error: 403 };
    return { k, rol };
  }

  app.post('/api/eventos', auth, (req, res) => {
    const { cliente_id, titulo, descripcion, fecha_evento, recinto, aforo, monto } = req.body || {};
    const c = clienteDe(cliente_id);
    if (!c) return res.status(404).json({ error: 'Cliente no existe' });
    if (rolEn(c.productora_id, req.user.sub) !== 'administrador') return res.status(403).json({ error: 'Solo administradores' });
    if (!v.texto(titulo, 100) || !v.validarFecha(fecha_evento) || !v.texto(recinto, 120) || !v.validarAforo(aforo)) {
      return res.status(400).json({ error: 'Datos de evento inválidos' });
    }
    if (!v.validarMonto(monto)) return res.status(400).json({ error: 'Monto inválido' });
    const r = db.prepare('INSERT INTO eventos (cliente_id, titulo, descripcion, fecha_evento, recinto, aforo, monto) VALUES (?,?,?,?,?,?,?)')
      .run(c.id, v.sanear(titulo), v.sanear(descripcion || ''), fecha_evento, v.sanear(recinto.trim()), aforo, monto);
    audit(c.productora_id, req.user.sub, 'crear', 'evento', r.lastInsertRowid);
    res.status(201).json({ id: Number(r.lastInsertRowid), estado: 'cotizado' });
  });

  // NFR-USAB-4: primero clientes, luego sus eventos
  app.get('/api/clientes/:id/eventos', auth, (req, res) => {
    const c = clienteDe(req.params.id);
    if (!c) return res.status(404).json({ error: 'No encontrado' });
    if (!rolEn(c.productora_id, req.user.sub)) return res.status(403).json({ error: 'Sin acceso' });
    const docs = db.prepare('SELECT id, tipo FROM documentos WHERE evento_id=?');
    const filas = db.prepare('SELECT * FROM eventos WHERE cliente_id=? ORDER BY fecha_evento').all(c.id)
      .map((k) => {
        const d = Object.fromEntries(docs.all(k.id).map((x) => [x.tipo, x.id]));
        return { ...k, confirmado: !!k.confirmado, estado: calcularEstado(k.fecha_evento, k.confirmado), documentos: d };
      });
    res.json({ datos: filas });
  });

  // RF-5.2: cotizacion y contrato del evento, solo en PDF, uno de cada tipo
  app.post('/api/eventos/:id/documentos', auth, upload.single('archivo'), (req, res) => {
    const { k, rol, error } = eventoConAcceso(req.params.id, req.user.sub);
    if (error) return res.status(error).json({ error: 'Evento no accesible' });
    if (rol !== 'administrador') return res.status(403).json({ error: 'Solo administradores' });
    const tipo = (req.body || {}).tipo;
    if (!TIPOS_DOC.includes(tipo)) return res.status(400).json({ error: 'Tipo de documento inválido' });
    if (!req.file) return res.status(400).json({ error: 'Archivo requerido' });
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (ext !== '.pdf' || req.file.buffer.subarray(0, 4).toString() !== '%PDF') return res.status(400).json({ error: 'Formato no permitido' });
    if (db.prepare('SELECT 1 FROM documentos WHERE evento_id=? AND tipo=?').get(k.id, tipo)) return res.status(409).json({ error: 'El evento ya tiene ese documento' });
    const nombreInterno = `${crypto.randomUUID()}.pdf`;
    // INC-04: el documento se guarda cifrado (AES-256-GCM)
    fs.writeFileSync(path.join(storageDir, nombreInterno), cifrado.cifrar(CLAVE_DOCS, req.file.buffer));
    const r = db.prepare('INSERT INTO documentos (evento_id, tipo, nombre_original, ruta) VALUES (?,?,?,?)').run(k.id, tipo, v.sanear(req.file.originalname), nombreInterno);
    audit(k.productora_id, req.user.sub, 'subir', tipo, r.lastInsertRowid);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  });

  // RF-5.4: confirmar evento (RB-6 recinto libre, RB-7 contrato adjunto)
  app.post('/api/eventos/:id/confirmar', auth, (req, res) => {
    const { k, rol, error } = eventoConAcceso(req.params.id, req.user.sub);
    if (error) return res.status(error).json({ error: 'Evento no accesible' });
    if (rol !== 'administrador') return res.status(403).json({ error: 'Solo administradores' });
    if (k.confirmado) return res.status(409).json({ error: 'El evento ya está confirmado' });
    if (!db.prepare("SELECT 1 FROM documentos WHERE evento_id=? AND tipo='contrato'").get(k.id)) {
      return res.status(409).json({ error: 'El evento no tiene contrato adjunto' });
    }
    const choque = db.prepare(`SELECT ev.id FROM eventos ev JOIN clientes cl ON cl.id=ev.cliente_id
      WHERE cl.productora_id=? AND ev.confirmado=1 AND ev.fecha_evento=? AND lower(ev.recinto)=lower(?) AND ev.id<>?`)
      .get(k.productora_id, k.fecha_evento, k.recinto, k.id);
    if (choque) return res.status(409).json({ error: 'Recinto ocupado en esa fecha' });
    db.prepare('UPDATE eventos SET confirmado=1 WHERE id=?').run(k.id);
    audit(k.productora_id, req.user.sub, 'confirmar', 'evento', k.id);
    res.json({ ok: true, estado: calcularEstado(k.fecha_evento, true) });
  });

  app.get('/api/documentos/:id', auth, (req, res) => {
    const d = db.prepare('SELECT * FROM documentos WHERE id=?').get(Number(req.params.id));
    if (!d) return res.status(404).json({ error: 'No encontrado' });
    const { k, error } = eventoConAcceso(d.evento_id, req.user.sub);
    if (error) return res.status(error).json({ error: 'Sin acceso' });
    audit(k.productora_id, req.user.sub, 'descargar', d.tipo, d.id);
    enviarDocumento(res, d);
  });

  // RF-5.5: enlace de cotizacion para el cliente
  app.post('/api/eventos/:id/compartir', auth, (req, res) => {
    const { k, rol, error } = eventoConAcceso(req.params.id, req.user.sub);
    if (error) return res.status(error).json({ error: 'Evento no accesible' });
    if (rol !== 'administrador') return res.status(403).json({ error: 'Solo administradores' });
    const d = db.prepare("SELECT id FROM documentos WHERE evento_id=? AND tipo='cotizacion'").get(k.id);
    if (!d) return res.status(404).json({ error: 'Evento sin cotización' });
    const token = crypto.randomBytes(16).toString('hex');
    db.prepare('INSERT INTO enlaces (token, documento_id, creado) VALUES (?,?,?)').run(token, d.id, ahora());
    audit(k.productora_id, req.user.sub, 'compartir', 'cotizacion', d.id);
    res.status(201).json({ url: `/api/cotizacion/${token}`, vence: new Date(ahora() + VIGENCIA_ENLACE_MS).toISOString() });
  });

  function enlaceConDocumento(token) {
    return db.prepare(`SELECT en.*, d.evento_id, d.tipo, d.ruta, d.nombre_original, cl.productora_id FROM enlaces en
      JOIN documentos d ON d.id=en.documento_id JOIN eventos ev ON ev.id=d.evento_id JOIN clientes cl ON cl.id=ev.cliente_id
      WHERE en.token=?`).get(String(token));
  }

  // INC-08 (RB-8): el enlace vence a los 7 dias, se puede revocar y cada descarga queda en auditoria
  app.get('/api/cotizacion/:token', (req, res) => {
    const e = enlaceConDocumento(req.params.token);
    if (!e) return res.status(404).json({ error: 'Enlace inválido' });
    if (e.revocado || ahora() - e.creado > VIGENCIA_ENLACE_MS) return res.status(410).json({ error: 'Enlace vencido o revocado' });
    audit(e.productora_id, null, 'descargar_enlace', 'cotizacion', e.documento_id);
    enviarDocumento(res, e);
  });

  app.delete('/api/enlaces/:token', auth, (req, res) => {
    const e = enlaceConDocumento(req.params.token);
    if (!e) return res.status(404).json({ error: 'Enlace inválido' });
    if (rolEn(e.productora_id, req.user.sub) !== 'administrador') return res.status(403).json({ error: 'Solo administradores' });
    db.prepare('UPDATE enlaces SET revocado=1 WHERE token=?').run(e.token);
    audit(e.productora_id, req.user.sub, 'revocar', 'enlace', e.documento_id);
    res.json({ ok: true });
  });

  function enviarDocumento(res, d) {
    const contenido = cifrado.descifrar(CLAVE_DOCS, fs.readFileSync(path.join(storageDir, path.basename(d.ruta))));
    res.attachment(d.nombre_original || `${d.tipo}.pdf`);
    res.type('application/pdf').send(contenido);
  }

  // ---------- RF-6 auditoria ----------
  app.get('/api/productoras/:productoraId/auditoria', auth, exigirMiembro, exigirAdmin, (req, res) => {
    const filas = db.prepare('SELECT * FROM auditoria WHERE productora_id=? ORDER BY id DESC LIMIT 200').all(req.productoraId);
    res.json({ datos: filas });
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'El archivo supera el máximo de 8 MB' });
    if (err instanceof multer.MulterError) return res.status(400).json({ error: 'Archivo inválido' });
    res.status(500).json({ error: 'Error interno' });
  });

  return { app, db };
}

module.exports = { crearApp };

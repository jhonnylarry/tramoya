const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const express = require('express');
const compression = require('compression');
const { crearApp } = require('./app');
const { app } = crearApp({ dbRuta: process.env.DB_PATH || ':memory:' });
const dist = path.join(__dirname, '..', 'frontend', 'dist');
app.use(compression());
app.use(express.static(dist));
app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
// Rutas de API inexistentes: 404 en JSON con las mismas cabeceras de seguridad
app.use('/api', (req, res) => res.status(404).json({ error: 'No encontrado' }));
const port = process.env.PORT || 3000;
// INC-03 (NFR-SEG-1): con TLS_CERT y TLS_KEY definidos el servidor atiende en HTTPS (helmet agrega HSTS);
// en produccion el TLS tambien puede terminar en un proxy inverso delante de la aplicacion
if (process.env.TLS_CERT && process.env.TLS_KEY) {
  https.createServer({ cert: fs.readFileSync(process.env.TLS_CERT), key: fs.readFileSync(process.env.TLS_KEY) }, app)
    .listen(port, () => console.log(`Tramoya escuchando en HTTPS ${port}`));
} else {
  http.createServer(app).listen(port, () => console.log(`Tramoya escuchando en HTTP ${port} (sin TLS: solo para desarrollo)`));
}

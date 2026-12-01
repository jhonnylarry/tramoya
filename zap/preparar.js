// Prepara datos para ZAP: usuario, productora, cliente, evento con cotizacion y enlace compartido.
// Imprime variables de entorno que usa el plan de automatizacion (zap/completo.yaml).
const base = process.argv[2] || 'http://127.0.0.1:3100';
const PW = 'Clave-Segura-2026!';
const j = async (p, body, tok) => (await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify(body) })).json();
(async () => {
  await j('/api/auth/register', { usuario: 'zap', password: PW, correo: 'zap@x.cl' });
  const { token } = await j('/api/auth/login', { usuario: 'zap', password: PW });
  const p = await j('/api/productoras', { nombre: 'Producciones Escaneo', direccion: 'Calle 1', telefono: '221234567', correo: 'zap@prod.cl' }, token);
  const c = await j(`/api/productoras/${p.id}/clientes`, { tipo: 'empresa', rut: '76.086.428-5', nombre: 'Cliente Escaneo' }, token);
  const e = await j('/api/eventos', { cliente_id: c.id, titulo: 'Feria', fecha_evento: '2027-03-01', recinto: 'Estacion Mapocho', aforo: 1500, monto: 9000000 }, token);
  const fd = new FormData();
  fd.append('tipo', 'cotizacion');
  fd.append('archivo', new Blob(['%PDF-1.4\n%prueba\n'], { type: 'application/pdf' }), 'cotizacion.pdf');
  const d = await (await fetch(`${base}/api/eventos/${e.id}/documentos`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: fd })).json();
  const s = await j(`/api/eventos/${e.id}/compartir`, {}, token);
  const enlace = s.url.split('/').pop();
  console.log([`ZAP_TOKEN=${token}`, `ZAP_PID=${p.id}`, `ZAP_CID=${c.id}`, `ZAP_EID=${e.id}`, `ZAP_DID=${d.id}`, `ZAP_ENLACE=${enlace}`].map((v) => `export ${v}`).join('\n'));
})();

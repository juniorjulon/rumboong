// Crea copias livianas de las fotos que usa index.html (equipo y actividades) y cambia
// sus rutas en index.html para que la web cargue las copias. Los originales no se tocan.
//
// Uso, desde la carpeta del repositorio:
//   node herramientas/optimizar-fotos.mjs             crea las copias y actualiza index.html
//   node herramientas/optimizar-fotos.mjs --revisar   solo muestra lo que haría
//
// Necesita Node 22 o más nuevo y Google Chrome (o Microsoft Edge) instalado. Si el navegador
// está en otra carpeta, indica su ruta con la variable CHROME. Reglas y pasos: guia-contenido.md,
// sección "7. fotos livianas".
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(REPO, 'index.html');
const REVISAR = process.argv.includes('--revisar');

// Reglas (las mismas que ya usa la web)
const EQUIPO = { carpeta: 'assets/team/web', ladoCorto: 330, calidad: 0.85, sinCopia: { lado: 400, kb: 60 } };
const ACTIVIDADES = { carpeta: 'assets/actividades/web', ladoLargo: 1600, calidad: 0.82, sinCopia: { lado: 1600, kb: 300 } };

/* Medidas de un JPG o PNG sin abrirlo en el navegador */
function medidas(archivo) {
  const b = fs.readFileSync(archivo);
  if (b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1], largo = b.readUInt16BE(i + 2);
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + largo;
  }
  return null;
}

/* Nombre de la copia: equipo -> nombre-apellido.jpg; actividades -> actividad-N-K.jpg */
function destino(src) {
  const base = path.basename(src).replace(/\.[^.]+$/, '').toLowerCase();
  if (src.startsWith('assets/team/')) return `${EQUIPO.carpeta}/${base}.jpg`;
  const act = src.match(/Actividad (\d+)\/actividad_\d+_(\d+)\.[^.]+$/i);
  return `${ACTIVIDADES.carpeta}/${act ? `actividad-${act[1]}-${act[2]}` : base}.jpg`;
}

const crudo = fs.readFileSync(INDEX, 'utf8');
const rutas = [...new Set([...crudo.matchAll(/<img[^>]*?\ssrc="(assets\/(?:team|actividades)\/[^"]+)"/g)].map(m => m[1]))]
  .filter(src => !src.includes('/web/'));

const tareas = [];
for (const src of rutas) {
  const abs = path.join(REPO, decodeURI(src));
  if (!fs.existsSync(abs)) { console.log(`NO EXISTE   ${src} (revisa el nombre del archivo)`); continue; }
  if (/\.(heic|heif|cr2|nef|arw|dng)$/i.test(src)) { console.log(`NO SIRVE    ${src} (los navegadores no muestran ese formato; expórtala como JPG)`); continue; }
  const kb = fs.statSync(abs).size / 1024, md = medidas(abs);
  const equipo = src.startsWith('assets/team/'), regla = equipo ? EQUIPO : ACTIVIDADES;
  if (md) {
    const lado = equipo ? Math.min(...md) : Math.max(...md);
    if (lado <= regla.sinCopia.lado && kb <= regla.sinCopia.kb) { console.log(`YA LIVIANA  ${src} (${md.join('x')}, ${kb | 0} KB)`); continue; }
  }
  tareas.push({ src, abs, dest: destino(src), equipo, kb });
}
const dests = tareas.map(t => t.dest);
if (new Set(dests).size !== dests.length) throw new Error('Dos fotos darían el mismo nombre de copia. Cambia el nombre de una de ellas.');
if (!tareas.length) { console.log('No hay fotos pesadas por optimizar.'); process.exit(0); }
if (REVISAR) {
  for (const t of tareas) console.log(`CREARÍA     ${t.dest}  (desde ${t.src}, ${t.kb | 0} KB)`);
  process.exit(0);
}

/* Navegador sin ventana: redimensiona con buena calidad y respeta la orientación de las fotos de celular */
const candidatos = [process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
const navegador = candidatos.find(c => fs.existsSync(c));
if (!navegador) throw new Error('No encontré Chrome ni Edge. Indica la ruta con la variable CHROME.');
const puerto = 9300 + Math.floor(Math.random() * 600);
const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'rumbo-fotos-'));
const proceso = spawn(navegador, ['--headless=new', `--remote-debugging-port=${puerto}`, '--no-first-run', `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });
const esperar = ms => new Promise(r => setTimeout(r, ms));
let ws;
for (let i = 0; i < 60 && !ws; i++) {
  try {
    const pag = (await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json()).find(t => t.type === 'page');
    if (pag) ws = new WebSocket(pag.webSocketDebuggerUrl);
  } catch { await esperar(250); }
}
if (!ws) throw new Error('No pude abrir el navegador.');
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });
let id = 0; const pendientes = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m); pendientes.delete(m.id); } };
const cdp = (method, params = {}) => new Promise(ok => { const n = ++id; pendientes.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
await cdp('Runtime.enable');

let html = crudo, antesTotal = 0, despuesTotal = 0;
try {
  for (const t of tareas) {
    const tipo = /\.png$/i.test(t.src) ? 'image/png' : /\.webp$/i.test(t.src) ? 'image/webp' : 'image/jpeg';
    const expr = `(async () => {
      const b = atob(${JSON.stringify(fs.readFileSync(t.abs).toString('base64'))});
      const bytes = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) bytes[i] = b.charCodeAt(i);
      const blob = new Blob([bytes], { type: '${tipo}' });
      const full = await createImageBitmap(blob);
      const W = full.width, H = full.height;
      const s = ${t.equipo} ? Math.min(1, ${EQUIPO.ladoCorto} / Math.min(W, H)) : Math.min(1, ${ACTIVIDADES.ladoLargo} / Math.max(W, H));
      const w = Math.round(W * s), h = Math.round(H * s);
      const bmp = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
      const c = new OffscreenCanvas(w, h), x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0);
      const out = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: ${t.equipo ? EQUIPO.calidad : ACTIVIDADES.calidad} })).arrayBuffer());
      let bin = ''; for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
      return { b64: btoa(bin), de: W + 'x' + H, a: w + 'x' + h };
    })()`;
    const r = (await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result;
    if (r.exceptionDetails || !r.result?.value) throw new Error(`No pude procesar ${t.src}: ${r.exceptionDetails?.exception?.description || 'error desconocido'}`);
    const v = r.result.value, destAbs = path.join(REPO, t.dest);
    fs.mkdirSync(path.dirname(destAbs), { recursive: true });
    fs.writeFileSync(destAbs, Buffer.from(v.b64, 'base64'));
    const antes = fs.statSync(t.abs).size, despues = fs.statSync(destAbs).size;
    antesTotal += antes; despuesTotal += despues;
    html = html.split(`src="${t.src}"`).join(`src="${t.dest}"`);
    console.log(`CREADA      ${t.dest}  ${v.de} ${(antes / 1024) | 0} KB -> ${v.a} ${(despues / 1024) | 0} KB`);
  }
} finally {
  ws.close(); proceso.kill();
  await esperar(400);
  try { fs.rmSync(perfil, { recursive: true, force: true }); } catch { /* el navegador aún lo usa; se borra solo */ }
}
fs.writeFileSync(INDEX, html, 'utf8');
console.log(`Listo: ${tareas.length} foto(s), ${(antesTotal / 1048576).toFixed(1)} MB -> ${(despuesTotal / 1048576).toFixed(2)} MB. index.html ya usa las copias.`);

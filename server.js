// MRVÉ fase 1: acceso, fichajes, correcciones y auditoría. Node 22.13 o superior.
const http = require("node:http"), fs = require("node:fs"), crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(process.env.MRVE_DB || __dirname + "/mrve.db");
db.exec(`
CREATE TABLE IF NOT EXISTS usuarios(id INTEGER PRIMARY KEY, correo TEXT UNIQUE, nombre TEXT, rol TEXT CHECK(rol IN ('empleado','responsable','rrhh','admin')), jefe INTEGER, sal TEXT, clave TEXT);
CREATE TABLE IF NOT EXISTS sesiones(token TEXT PRIMARY KEY, usuario INTEGER, caduca INTEGER);
CREATE TABLE IF NOT EXISTS fichajes(id INTEGER PRIMARY KEY, usuario INTEGER, dia TEXT, hora TEXT, tipo TEXT, momento TEXT, UNIQUE(usuario,dia,tipo));
CREATE TABLE IF NOT EXISTS correcciones(id INTEGER PRIMARY KEY, usuario INTEGER, dia TEXT, original TEXT, propuesto TEXT, motivo TEXT, texto TEXT, estado TEXT DEFAULT 'Pendiente', creada TEXT, revisor INTEGER, comentario TEXT, resuelta TEXT);
CREATE TABLE IF NOT EXISTS auditoria(id INTEGER PRIMARY KEY, usuario INTEGER, accion TEXT, momento TEXT);
CREATE TRIGGER IF NOT EXISTS f1 BEFORE UPDATE ON fichajes BEGIN SELECT RAISE(ABORT,'inmutable'); END;
CREATE TRIGGER IF NOT EXISTS f2 BEFORE DELETE ON fichajes BEGIN SELECT RAISE(ABORT,'inmutable'); END;
CREATE TRIGGER IF NOT EXISTS a1 BEFORE UPDATE ON auditoria BEGIN SELECT RAISE(ABORT,'inmutable'); END;
CREATE TRIGGER IF NOT EXISTS a2 BEFORE DELETE ON auditoria BEGIN SELECT RAISE(ABORT,'inmutable'); END;`);
const q = (sql, ...p) => db.prepare(sql).all(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);
const hash = (clave, sal) => crypto.scryptSync(clave, sal, 64).toString("hex");
const ahora = () => new Date().toISOString();
const audit = (u, accion) => run("INSERT INTO auditoria(usuario,accion,momento) VALUES(?,?,?)", u, accion, ahora());

// Alta de cuentas: node server.js usuario correo "Nombre" rol [correo_responsable]
if (process.argv[2] === "usuario") {
  const [correo, nombre, rol, jefe] = process.argv.slice(3);
  const clave = crypto.randomBytes(12).toString("base64url"), sal = crypto.randomBytes(16).toString("hex");
  const j = jefe ? q("SELECT id FROM usuarios WHERE correo=?", jefe)[0] : null;
  if (jefe && !j) throw new Error("No existe ese responsable");
  run("INSERT INTO usuarios(correo,nombre,rol,jefe,sal,clave) VALUES(?,?,?,?,?,?)", correo.toLowerCase(), nombre, rol, j?.id ?? null, sal, hash(clave, sal));
  console.log(`Cuenta creada. Contraseña (se muestra una vez): ${clave}`);
  process.exit();
}

// Fecha y hora en la zona de la empresa
const local = () => new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).split(" ");
const registros = (u, dia) => q("SELECT tipo,hora FROM fichajes WHERE usuario=? AND dia=?", u, dia);
function jornada(u, dia) {
  const r = Object.fromEntries(registros(u, dia).map(x => [x.tipo, x.hora]));
  const original = r.inicio_pausa ? [r.entrada, r.inicio_pausa, r.fin_pausa || "", r.salida || ""] : [r.entrada || "", r.salida || "", "", ""];
  const c = q("SELECT propuesto FROM correcciones WHERE usuario=? AND dia=? AND estado='Aprobada' ORDER BY resuelta DESC LIMIT 1", u, dia)[0];
  return { original, t: c ? JSON.parse(c.propuesto) : original };
}
const puedeGestionar = (yo, id) => yo.id !== id && (yo.rol === "rrhh" || (yo.rol === "responsable" && q("SELECT 1 FROM usuarios WHERE id=? AND jefe=?", id, yo.id).length > 0));
const fallo = (codigo, mensaje) => { throw Object.assign(new Error(mensaje), { codigo }); };
const intentos = new Map();

function api(ruta, metodo, d, yo, res, token) {
  if (ruta === "/api/login" && metodo === "POST") {
    const correo = String(d.correo).toLowerCase();
    const i = intentos.get(correo) || { n: 0, hasta: 0 };
    if (i.n >= 5 && Date.now() < i.hasta) fallo(429, "Demasiados intentos. Espere 15 minutos.");
    const u = q("SELECT * FROM usuarios WHERE correo=?", correo)[0];
    if (!u || !crypto.timingSafeEqual(Buffer.from(hash(String(d.clave), u.sal), "hex"), Buffer.from(u.clave, "hex"))) {
      intentos.set(correo, { n: i.n + 1, hasta: Date.now() + 9e5 });
      fallo(401, "Correo o contraseña incorrectos.");
    }
    intentos.delete(correo);
    const nuevo = crypto.randomBytes(32).toString("hex");
    run("INSERT INTO sesiones VALUES(?,?,?)", nuevo, u.id, Date.now() + 288e5);
    res.setHeader("Set-Cookie", `s=${nuevo}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${process.env.HTTPS ? "; Secure" : ""}`);
    audit(u.id, "acceso");
    return { nombre: u.nombre, rol: u.rol };
  }
  if (!yo) fallo(401, "Inicie sesión.");
  if (ruta === "/api/yo") return { nombre: yo.nombre, rol: yo.rol };
  if (ruta === "/api/logout" && metodo === "POST") { run("DELETE FROM sesiones WHERE token=?", token); return {}; }
  if (ruta === "/api/dias") {
    return Object.fromEntries(q("SELECT dia FROM fichajes WHERE usuario=? UNION SELECT dia FROM correcciones WHERE usuario=?", yo.id, yo.id).map(x => [x.dia, jornada(yo.id, x.dia).t]));
  }
  if (ruta === "/api/fichar" && metodo === "POST") {
    const [dia, hora] = local(), hechos = registros(yo.id, dia).map(x => x.tipo);
    const validos = !hechos.length ? ["entrada"] : hechos.includes("salida") ? []
      : !hechos.includes("inicio_pausa") ? ["inicio_pausa", "salida"] : !hechos.includes("fin_pausa") ? ["fin_pausa"] : ["salida"];
    if (!validos.includes(d.tipo)) fallo(409, "Ese fichaje no es compatible con su estado actual.");
    run("INSERT INTO fichajes(usuario,dia,hora,tipo,momento) VALUES(?,?,?,?,?)", yo.id, dia, hora.slice(0, 5), d.tipo, ahora());
    audit(yo.id, `fichaje ${d.tipo}`);
    return {};
  }
  if (ruta === "/api/correcciones" && metodo === "GET") {
    return q("SELECT c.*, u.nombre FROM correcciones c JOIN usuarios u ON u.id=c.usuario ORDER BY c.id DESC")
      .filter(c => c.usuario === yo.id || puedeGestionar(yo, c.usuario))
      .map(c => ({ ...c, original: JSON.parse(c.original), propuesto: JSON.parse(c.propuesto), revisable: c.estado === "Pendiente" && puedeGestionar(yo, c.usuario) }));
  }
  if (ruta === "/api/correcciones" && metodo === "POST") {
    const p = d.propuesto, texto = String(d.texto || "").trim();
    const horas = Array.isArray(p) && p.length === 4 && p.every(h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h));
    if (!horas || !(p[0] < p[1] && p[1] <= p[2] && p[2] < p[3])) fallo(400, "Horas no válidas o solapadas.");
    if (!texto || !/^\d{4}-\d{2}-\d{2}$/.test(d.dia) || d.dia > local()[0]) fallo(400, "Indique una fecha válida y la justificación.");
    run("INSERT INTO correcciones(usuario,dia,original,propuesto,motivo,texto,creada) VALUES(?,?,?,?,?,?,?)", yo.id, d.dia, JSON.stringify(jornada(yo.id, d.dia).original), JSON.stringify(p), String(d.motivo), texto.slice(0, 500), ahora());
    audit(yo.id, `solicita corrección ${d.dia}`);
    return {};
  }
  if (ruta === "/api/resolver" && metodo === "POST") {
    const c = q("SELECT * FROM correcciones WHERE id=? AND estado='Pendiente'", Number(d.id))[0];
    if (!c || !puedeGestionar(yo, c.usuario)) fallo(403, "No autorizado.");
    if (!["Aprobada", "Rechazada"].includes(d.estado)) fallo(400, "Estado no válido.");
    run("UPDATE correcciones SET estado=?, revisor=?, comentario=?, resuelta=? WHERE id=?", d.estado, yo.id, String(d.comentario || "").slice(0, 500), ahora(), c.id);
    audit(yo.id, `corrección ${c.id} ${d.estado}`);
    return {};
  }
  fallo(404, "No existe.");
}

const PUBLICOS = ["index.html", "styles.css", "app.js", "jornada.js", "calendario.js", "fichajes.js"];
const servidor = http.createServer((req, res) => {
  const ruta = new URL(req.url, "http://x").pathname;
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  if (!ruta.startsWith("/api/")) {
    const archivo = ruta.slice(1) || "index.html";
    if (!PUBLICOS.includes(archivo)) return res.writeHead(404).end();
    res.setHeader("Content-Type", { html: "text/html", css: "text/css", js: "text/javascript" }[archivo.split(".")[1]] + "; charset=utf-8");
    return res.end(fs.readFileSync(`${__dirname}/${archivo}`));
  }
  let cuerpo = "";
  req.on("data", x => { cuerpo += x; if (cuerpo.length > 1e4) req.destroy(); });
  req.on("end", () => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    try {
      if (req.method === "POST" && req.headers["content-type"] !== "application/json") fallo(415, "Formato no válido.");
      const token = /(?:^|; )s=([a-f0-9]+)/.exec(req.headers.cookie || "")?.[1] || "";
      const yo = q("SELECT u.* FROM sesiones s JOIN usuarios u ON u.id=s.usuario WHERE s.token=? AND s.caduca>?", token, Date.now())[0];
      res.end(JSON.stringify(api(ruta, req.method, cuerpo ? JSON.parse(cuerpo) : {}, yo, res, token)));
    } catch (e) {
      res.writeHead(e.codigo || 500).end(JSON.stringify({ error: e.codigo ? e.message : "Error interno." }));
    }
  });
});
servidor.listen(process.env.PORT || 3000, "127.0.0.1", () => console.log("MRVÉ en http://localhost:" + (process.env.PORT || 3000)));

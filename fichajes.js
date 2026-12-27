// Conecta la interfaz con el servidor. Sin servidor, sigue la demo.
(async () => {
const el = id => document.getElementById(id), M = window.MRVE;
const vista = document.createElement("section");
vista.id = "vista-fichajes";
vista.hidden = true;
el("vista-otra").before(vista);
const mostrar = () => {
  const activa = decodeURIComponent(location.hash) === "#Fichajes";
  vista.hidden = !activa;
  if (activa) el("vista-otra").hidden = true;
};
addEventListener("hashchange", mostrar);
vista.innerHTML = "<h1 tabindex='-1'>Fichajes</h1><p>Los fichajes reales requieren el servidor: ejecute node server.js.</p>";

async function api(ruta, datos) {
  const r = await fetch("/api/" + ruta, datos && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) });
  const json = await r.json();
  if (!r.ok) throw Object.assign(new Error(json.error), { codigo: r.status });
  return json;
}
let yo;
try { yo = await api("yo"); } catch (e) { if (e.codigo !== 401) return mostrar(); }

M.real = true;
const form = el("entrar");
form.querySelector(".aviso").textContent = "Acceda con su cuenta de MRVÉ.";
form.querySelector("[for=usuario]").hidden = el("usuario").hidden = true;
el("usuario").removeAttribute("required");
el("usuario").removeAttribute("pattern");
el("usuario").insertAdjacentHTML("afterend", '<label>Correo<input name="correo" type="email" autocomplete="username"></label><label>Contraseña<input name="clave" type="password" autocomplete="current-password"></label><p id="error-acceso" role="alert"></p>');
form.querySelector(".btn").textContent = "Entrar";
document.querySelector("#app > div > .aviso").textContent = "Fichajes, correcciones y Mi jornada se guardan en el servidor. El resto sigue siendo demostración.";

vista.innerHTML = `<h1 tabindex="-1">Fichajes</h1><p id="f-estado" role="status"></p>
<p class="accesos">${[["entrada", "Iniciar jornada"], ["inicio_pausa", "Iniciar pausa"], ["fin_pausa", "Finalizar pausa"], ["salida", "Finalizar jornada"]].map(([v, t]) => `<button type="button" data-tipo="${v}">${t}</button>`).join("")}</p>
<p>Para corregir un fichaje, abra el día en <a href="#Mi jornada"><u>Mi jornada</u></a>.</p><h2>Correcciones</h2><div id="f-lista"></div>`;

async function cargar() {
  const dias = await api("dias");
  Object.keys(M.fichajes).forEach(k => delete M.fichajes[k]);
  Object.assign(M.fichajes, dias);
  const lista = await api("correcciones");
  M.solicitudes.length = 0;
  M.solicitudes.push(...lista.filter(c => !c.revisable && c.nombre === yo.nombre).map(c => ({ dia: c.dia, prop: c.propuesto, original: c.original, motivo: c.motivo, texto: c.texto, estado: c.estado })));
  el("f-lista").innerHTML = lista.map(c => `<article class="tarjeta"><strong>${M.esc(c.nombre)} · ${c.dia} · ${c.estado}</strong><p>${M.esc(c.motivo)}: ${M.esc(c.texto)}</p><p>Original: ${c.original.join(" ")} | Propuesto: ${c.propuesto.join(" ")}</p>
    ${c.revisable ? `<input aria-label="Comentario" placeholder="Comentario"><button type="button" data-id="${c.id}" data-estado="Aprobada">Aprobar</button> <button type="button" data-id="${c.id}" data-estado="Rechazada">Rechazar</button>` : ""}</article>`).join("") || "<p>No hay solicitudes.</p>";
  const hoy = dias[M.clave(new Date())] || ["", "", "", ""];
  el("f-estado").textContent = `Hoy: ${hoy.filter(Boolean).join(" · ") || "sin fichajes"}`;
  M.pintarJornada();
}
const intentar = async (accion, ok) => {
  try { await accion(); await cargar(); el("f-estado").textContent += ". " + ok; }
  catch (e) { el("f-estado").textContent = e.message; location.hash = "Fichajes"; }
};
M.enviar = datos => intentar(() => api("correcciones", { dia: datos.dia, propuesto: datos.prop, motivo: datos.motivo, texto: datos.texto }), "Solicitud guardada.");
vista.addEventListener("click", e => {
  const b = e.target.closest("button");
  if (b?.dataset.tipo) intentar(() => api("fichar", { tipo: b.dataset.tipo }), "Fichaje guardado.");
  if (b?.dataset.id) intentar(() => api("resolver", { id: b.dataset.id, estado: b.dataset.estado, comentario: b.parentElement.querySelector("input").value }), "Solicitud resuelta.");
});

let dentro = false;
async function entrar() {
  dentro = true;
  el("usuario").value = yo.nombre;
  form.requestSubmit();
  el("fichar").hidden = el("estado").hidden = true;
  el("jefe").parentElement.hidden = true;
  el("fichar").insertAdjacentHTML("afterend", '<a class="btn" href="#Fichajes">Ir a fichar</a>');
  await cargar();
  mostrar();
}
document.addEventListener("submit", async e => {
  if (e.target !== form || dentro) return;
  e.preventDefault();
  e.stopPropagation();
  try {
    yo = await api("login", { correo: form.correo.value, clave: form.clave.value });
    form.clave.value = "";
    await entrar();
  } catch (x) { el("error-acceso").textContent = x.message; }
}, true);
el("salir").addEventListener("click", async e => {
  e.stopImmediatePropagation();
  await api("logout", {});
  location.replace("/");
}, true);
if (yo) await entrar();
})();

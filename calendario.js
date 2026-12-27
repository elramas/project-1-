// Calendario, inicio y fichaje (datos de ejemplo en memoria)
(() => {
const { info, solicitudes, fichajes, festivos, hm, min, esc, clave, fecha, pintarJornada } = window.MRVE;
const el = id => document.getElementById(id);
const mas = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const hoy = () => clave(new Date());
const TIPOS = ["Reunión", "Evento corporativo", "Turno", "Reserva de sala"];
const DEPS = ["Operaciones", "RR. HH.", "Ventas"];
let base = fecha(hoy()), id = 2;
let eventos = [
  { id: 1, titulo: "Reunión de equipo", tipo: "Reunión", dep: "Operaciones", dia: clave(mas(base, 1)), ini: "12:00", fin: "13:00", gente: "Ana, Marc", nota: "", aviso: "15", mio: false },
  { id: 2, titulo: "Comida de empresa", tipo: "Evento corporativo", dep: "RR. HH.", dia: clave(mas(base, 4)), ini: "14:00", fin: "16:00", gente: "Todos", nota: "", aviso: "60", mio: false }
];
const opciones = (lista, sel) => lista.map(x => `<option${x === sel ? " selected" : ""}>${x}</option>`).join("");
el("c-tipo").insertAdjacentHTML("beforeend", opciones([...TIPOS, "Festivo", "Ausencia"]));
el("c-dep").insertAdjacentHTML("beforeend", opciones(DEPS));

// Une eventos, festivos y ausencias aprobadas
function delDia(k) {
  const lista = eventos.filter(e => e.dia === k);
  if (festivos.includes(k.slice(5))) lista.push({ titulo: "Festivo", tipo: "Festivo" });
  if (solicitudes.some(s => !s.prop && s.dia === k && s.estado === "Aprobada")) lista.push({ titulo: "Ausencia justificada", tipo: "Ausencia" });
  const tipo = el("c-tipo").value, dep = el("c-dep").value;
  return lista.filter(e => (!tipo || e.tipo === tipo) && (!dep || !e.dep || e.dep === dep))
    .sort((a, b) => (a.ini || "").localeCompare(b.ini || ""));
}
const chip = e => `<button type="button" class="chip t${[...TIPOS, "Festivo", "Ausencia"].indexOf(e.tipo)}" ${e.id ? `data-ev="${e.id}"` : "disabled"}>${e.ini || ""} ${esc(e.titulo)}</button>`;

function calendario() {
  const vista = el("c-vista").value;
  let inicio = base, n = 1;
  if (vista === "semana") { inicio = mas(base, -((base.getDay() + 6) % 7)); n = 7; }
  if (vista === "mes") { const p = new Date(base.getFullYear(), base.getMonth(), 1, 12); inicio = mas(p, -((p.getDay() + 6) % 7)); n = 42; }
  el("c-titulo").textContent = base.toLocaleDateString("es-ES", vista === "mes" ? { month: "long", year: "numeric" } : { day: "numeric", month: "long", year: "numeric" });
  el("c-rejilla").className = vista;
  el("c-rejilla").innerHTML = Array.from({ length: n }, (_, i) => {
    const d = mas(inicio, i), k = clave(d);
    return `<div class="celda${vista === "mes" && d.getMonth() !== base.getMonth() ? " fuera" : ""}"><b>${vista === "mes" ? d.getDate() : d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })}</b>${delDia(k).map(chip).join("")}</div>`;
  }).join("");
}

function editar(ev) {
  const dlg = el("evento"), e = ev || { titulo: "", tipo: TIPOS[0], dep: DEPS[0], dia: clave(base), ini: "09:00", fin: "10:00", gente: "", nota: "", aviso: "15", mio: true };
  const campo = (n, t, tipo) => `<label>${t}<input name="${n}" type="${tipo}" value="${esc(e[n])}" ${n === "gente" ? "" : "required"}></label>`;
  dlg.innerHTML = `<button type="button" id="x">Cerrar ✕</button><form>
    ${campo("titulo", "Título", "text")}<label>Tipo<select name="tipo">${opciones(TIPOS, e.tipo)}</select></label>
    <label>Departamento<select name="dep">${opciones(DEPS, e.dep)}</select></label>
    ${campo("dia", "Fecha", "date")}${campo("ini", "Inicio", "time")}${campo("fin", "Fin", "time")}${campo("gente", "Participantes", "text")}
    <label>Descripción<textarea name="nota">${esc(e.nota)}</textarea></label>
    <label>Recordatorio (minutos antes, aún no avisa)<input name="aviso" type="number" min="0" value="${esc(e.aviso)}"></label>
    ${e.mio ? `<button class="btn">Guardar (demo)</button>${ev ? '<button type="button" id="borrar">Eliminar</button>' : ""}` : "<p>Solo quien creó el evento puede modificarlo.</p>"}</form>`;
  const fin = texto => { dlg.close(); el("c-estado").textContent = texto; calendario(); };
  el("x").onclick = () => dlg.close();
  if (el("borrar")) el("borrar").onclick = () => {
    if (el("borrar").dataset.ok) { eventos = eventos.filter(x => x.id !== e.id); fin("Evento eliminado de la demo."); }
    else { el("borrar").dataset.ok = 1; el("borrar").textContent = "Confirmar eliminación"; }
  };
  const f = dlg.querySelector("form");
  f.oninput = () => f.fin.setCustomValidity("");
  f.onsubmit = s => {
    s.preventDefault();
    if (!e.mio) return;
    const d = Object.fromEntries(new FormData(f));
    const choque = d.tipo === "Reserva de sala" && eventos.some(x => x.id !== e.id && x.tipo === d.tipo && x.dia === d.dia && d.ini < x.fin && d.fin > x.ini);
    f.fin.setCustomValidity(d.fin <= d.ini ? "El fin debe ser posterior al inicio." : choque ? "La sala ya está reservada en ese horario." : "");
    if (!f.reportValidity()) return;
    if (ev) Object.assign(ev, d); else eventos.push({ ...d, id: ++id, mio: true });
    base = fecha(d.dia);
    fin("Evento guardado en la demo (se pierde al recargar).");
  };
  dlg.showModal();
}

function inicio() {
  const h = hoy(), d = fecha(h);
  const lunes = mas(d, -((d.getDay() + 6) % 7));
  const semana = [0, 1, 2, 3, 4, 5, 6].reduce((n, i) => n + info(clave(mas(lunes, i))).total, 0);
  const proximos = eventos.filter(e => e.dia >= h).sort((a, b) => (a.dia + a.ini).localeCompare(b.dia + b.ini));
  const reunion = proximos.find(e => e.tipo === "Reunión");
  let f = d; do f = mas(f, 1); while (!festivos.includes(clave(f).slice(5)));
  el("resumen-inicio").innerHTML = [["Horas hoy", hm(info(h).total)], ["Horas esta semana", hm(semana)],
    ["Próxima reunión", reunion ? `${reunion.dia.slice(8)}/${reunion.dia.slice(5, 7)} ${reunion.ini}` : "Ninguna"],
    ["Próximo festivo", f.toLocaleDateString("es-ES", { day: "numeric", month: "long" })],
    ["Vacaciones (ejemplo)", "9 días"], ["Solicitudes pendientes", solicitudes.filter(s => s.estado === "Pendiente").length]
  ].map(([n, v]) => `<article class="tarjeta"><p>${n}</p><b>${esc(v)}</b></article>`).join("");
  el("agenda").innerHTML = proximos.slice(0, 4).map(e => `<li>${e.dia.slice(8)}/${e.dia.slice(5, 7)} ${e.ini} ${esc(e.titulo)}</li>`).join("") || "<li>Sin eventos</li>";
  const t = fichajes[h] || [], paso = t.filter(Boolean).length;
  el("fichar").textContent = ["Iniciar jornada", "Salir a comer", "Volver de comer", "Finalizar jornada", "Jornada finalizada"][paso];
  el("fichar").disabled = paso === 4;
  el("estado").textContent = ["Sin fichar", "Trabajando", "En la comida", "Trabajando", "Jornada cerrada"][paso] + " (demo)";
  el("tiempo").textContent = hm(info(h).total + (paso % 2 ? Math.max(new Date().getHours() * 60 + new Date().getMinutes() - min(t[paso - 1]), 0) : 0));
}

el("fichar").onclick = () => {
  const t = (fichajes[hoy()] ||= ["", "", "", ""]);
  t[t.filter(Boolean).length] = new Date().toTimeString().slice(0, 5);
  pintarJornada();
  inicio();
};
el("vista-calendario").addEventListener("click", e => {
  const b = e.target.closest("[data-ev]");
  if (b) editar(eventos.find(x => x.id === Number(b.dataset.ev)));
});
el("c-nuevo").onclick = () => editar();
el("c-vista").onchange = el("c-tipo").onchange = el("c-dep").onchange = calendario;
function mover(s) {
  const v = el("c-vista").value;
  base = v === "mes" ? new Date(base.getFullYear(), base.getMonth() + s, 1, 12) : mas(base, s * (v === "semana" ? 7 : 1));
  calendario();
}
el("c-ant").onclick = () => mover(-1);
el("c-sig").onclick = () => mover(1);
addEventListener("hashchange", () => { calendario(); inicio(); pintarJornada(); });
el("entrar").addEventListener("submit", () => { calendario(); inicio(); });
setInterval(inicio, 30000);
})();

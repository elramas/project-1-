// Demo en memoria: los datos se pierden al recargar
(() => {
const el = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const clave = d => d.toLocaleDateString("sv-SE");
const fecha = k => new Date(k + "T12:00");
const hm = m => (m < 0 ? "-" : "") + String(Math.floor(Math.abs(m) / 60)).padStart(2, "0") + ":" + String(Math.abs(m) % 60).padStart(2, "0");
const min = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const festivos = ["01-01", "01-06", "12-08", "12-25"]; // ejemplo, no es el calendario laboral oficial
const PREVISTO = 480, solicitudes = [], fichajes = {};
let mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12);

function info(k) {
  const d = fecha(k), pasado = k < clave(new Date());
  const festivo = festivos.includes(k.slice(5)), finde = d.getDay() % 6 === 0;
  const laborable = !festivo && !finde;
  const original = fichajes[k] ? [...fichajes[k]] : laborable && pasado && !window.MRVE?.real ? ["08:30", "13:00", "14:00", "17:30"] : ["", "", "", ""];
  if (!window.MRVE?.real && !fichajes[k] && laborable && pasado && d.getDate() === 3) original[2] = original[3] = "";
  const propias = solicitudes.filter(s => s.dia === k);
  const t = propias.filter(s => s.prop && s.estado === "Aprobada").at(-1)?.prop ?? original;
  const total = [0, 2].reduce((n, i) => n + (t[i] && t[i + 1] ? min(t[i + 1]) - min(t[i]) : 0), 0);
  const ausencia = propias.some(s => !s.prop && s.estado === "Aprobada");
  const previsto = laborable && !ausencia ? PREVISTO : 0;
  let estado = ["", ""];
  if (propias.some(s => s.estado === "Pendiente")) estado = ["rev", "En revisión"];
  else if (ausencia) estado = ["aus", "Ausencia justificada"];
  else if (festivo) estado = ["fes", "Festivo"];
  else if (finde) estado = ["des", "Descanso"];
  else if (pasado) estado = total >= PREVISTO ? ["ok", "Completa"] : ["mal", "Incompleta"];
  return { d, t, original, total, previsto, pasado, estado, propias };
}
const tramo = (t, i) => t[i] ? `${t[i]}-${t[i + 1]}` : "Sin fichaje";
const diasDelMes = () => Array.from({ length: new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate() },
  (_, i) => clave(new Date(mes.getFullYear(), mes.getMonth(), i + 1, 12)));

function pintar() {
  const claves = diasDelMes(), dias = claves.map(info);
  const suma = f => dias.reduce((n, x) => n + f(x), 0);
  const hechas = suma(x => x.total), previstas = suma(x => x.previsto);
  el("mes").textContent = mes.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  el("resumen").innerHTML = [
    ["Horas realizadas", hm(hechas)], ["Horas previstas", hm(previstas)],
    ["Diferencia a fecha de ayer", hm(suma(x => x.pasado ? x.total - x.previsto : 0))],
    ["Días trabajados", `${suma(x => x.total ? 1 : 0)} de ${suma(x => x.previsto ? 1 : 0)}`]
  ].map(([n, v]) => `<article class="tarjeta"><p>${n}</p><b>${v}</b></article>`).join("");
  el("progreso").value = previstas ? Math.min(hechas / previstas, 1) : 0;
  el("calendario").innerHTML = ["L", "M", "X", "J", "V", "S", "D"].map(x => `<b>${x}</b>`).join("")
    + "<span></span>".repeat((dias[0].d.getDay() + 6) % 7)
    + dias.map((x, i) => `<button type="button" class="${x.estado[0]}" data-dia="${claves[i]}" aria-label="Día ${i + 1}. ${x.estado[1]}. ${hm(x.total)} horas">${i + 1}${x.total ? `<small>${tramo(x.t, 0)}<br>${tramo(x.t, 2)}</small>${hm(x.total)}` : ""}</button>`).join("");
  el("historial").innerHTML = dias.map((x, i) => x.pasado && (x.previsto || x.total) ? `<tr><td><button type="button" data-dia="${claves[i]}">${i + 1}</button></td><td>${tramo(x.t, 0)}</td><td>${tramo(x.t, 2)}</td><td>${hm(x.total)}</td><td>${x.estado[1]}</td></tr>` : "").join("");
  const filtro = el("filtro").value;
  const lista = solicitudes.map((s, id) => ({ ...s, id })).concat(claves.filter(k => info(k).estado[0] === "mal")
    .map(k => ({ dia: k, motivo: "Jornada incompleta", texto: "Faltan horas respecto al horario previsto.", estado: "Pendiente" })))
    .filter(s => s.dia.slice(0, 7) === claves[0].slice(0, 7) && (!filtro || (filtro === "Resuelta" ? s.estado === "Aprobada" : s.estado === filtro)));
  el("incidencias").innerHTML = lista.map(s => `<article class="tarjeta"><strong>${s.dia} · ${esc(s.motivo)} · ${s.estado}</strong><p>${esc(s.texto)}</p>
    ${s.prop ? `<p>Original: ${tramo(s.original, 0)} / ${tramo(s.original, 2)}. Propuesto: ${tramo(s.prop, 0)} / ${tramo(s.prop, 2)}</p>` : ""}
    ${s.creada ? `<p>Solicitado por ${esc(s.autor)}, ${s.creada}${s.resuelta ? `. Resuelto ${s.resuelta}. ${esc(s.comentario)}` : ""}</p>` : ""}
    ${el("jefe").checked && s.creada && s.estado === "Pendiente" ? `<button type="button" data-id="${s.id}" data-estado="Aprobada">Aprobar</button> <button type="button" data-id="${s.id}" data-estado="Rechazada">Rechazar</button>` : ""}</article>`).join("") || "<p>No hay incidencias.</p>";
}

function abrir(k) {
  const x = info(k), dlg = el("dia");
  const pausa = x.t[1] && x.t[2] ? hm(min(x.t[2]) - min(x.t[1])) : "Sin datos";
  dlg.innerHTML = `<button type="button" id="cerrar-dia">Cerrar ✕</button>
  <h2 id="dia-titulo">${x.d.toLocaleDateString("es-ES", { dateStyle: "full" })}</h2>
  <p>Mañana: ${tramo(x.t, 0)}<br>Comida: ${pausa}<br>Tarde: ${tramo(x.t, 2)}<br>Total: ${hm(x.total)}<br>Pendiente: ${hm(Math.max(x.previsto - x.total, 0))}</p>
  <details><summary>Modificar jornada</summary><form id="corregir">
  ${["Entrada mañana", "Salida mañana", "Entrada tarde", "Salida tarde"].map((n, i) => `<label>${n}<input type="time" name="h${i}" value="${x.t[i]}" required></label>`).join("")}
  <label>Motivo<select name="motivo"><option>Olvido de fichaje</option><option>Error en la hora de entrada</option><option>Error en la hora de salida</option><option>Error en el descanso</option><option>Error en el horario registrado</option><option>Otro motivo</option></select></label>
  <label>Explica el motivo de la modificación<textarea name="texto" required placeholder="Describe brevemente qué ha ocurrido y por qué necesitas corregir este fichaje..."></textarea></label>
  <button class="btn">Enviar solicitud de corrección</button></form></details>
  <details><summary>Comunicar ausencia</summary><form id="ausencia">
  <p>Demo: el archivo no se sube ni se guarda. No adjunte documentos reales.</p>
  <label>Tipo<select name="motivo"><option>Visita médica</option><option>Baja médica</option><option>Incidencia personal</option><option>Permiso autorizado</option><option>Otra</option></select></label>
  <label>Periodo<select name="periodo"><option>Día completo</option><option>Mañana</option><option>Tarde</option></select></label>
  <label>Comentario<textarea name="texto"></textarea></label>
  <label>Justificante (opcional)<input type="file" accept=".pdf,.jpg,.jpeg,.png"></label>
  <button class="btn">Comunicar ausencia (demo)</button></form></details>`;
  el("cerrar-dia").onclick = () => dlg.close();
  const guardar = datos => {
    if (window.MRVE.real) {
      dlg.close();
      if (datos.prop) window.MRVE.enviar({ dia: k, ...datos });
      else alert("Las ausencias aún no se guardan en el servidor (fase 2).");
      return;
    }
    solicitudes.push({ dia: k, estado: "Pendiente", autor: el("usuario").value, creada: new Date().toLocaleString("es-ES"), ...datos });
    dlg.close();
    pintar();
  };
  el("corregir").onsubmit = e => {
    e.preventDefault();
    const f = e.target, prop = [0, 1, 2, 3].map(i => f["h" + i].value), m = prop.map(min);
    const texto = f.texto.value.trim();
    const mal = !(m[0] < m[1] && m[1] <= m[2] && m[2] < m[3]);
    f.h0.setCustomValidity(mal ? "Revise las horas: hay solapamientos o duraciones negativas." : "");
    f.texto.setCustomValidity(texto ? "" : "La justificación es obligatoria.");
    if (f.reportValidity()) guardar({ original: x.original, prop, motivo: f.motivo.value, texto });
    f.oninput = () => { f.h0.setCustomValidity(""); f.texto.setCustomValidity(""); };
  };
  el("ausencia").onsubmit = e => {
    e.preventDefault();
    const f = e.target;
    // La aprobación de una ausencia parcial requiere reglas de cómputo aún no definidas
    guardar({ motivo: f.motivo.value, texto: `${f.periodo.value}. ${f.texto.value}` });
  };
  dlg.showModal();
}

el("vista-jornada").addEventListener("click", e => {
  const b = e.target.closest("button");
  if (b?.dataset.dia) abrir(b.dataset.dia);
  if (b?.dataset.estado) {
    const comentario = "Revisado en la demo.";
    Object.assign(solicitudes[b.dataset.id], { estado: b.dataset.estado, resuelta: new Date().toLocaleString("es-ES"), comentario });
    pintar();
  }
});
el("ant").onclick = () => { mes.setMonth(mes.getMonth() - 1); pintar(); };
el("sig").onclick = () => { mes.setMonth(mes.getMonth() + 1); pintar(); };
el("filtro").onchange = el("jefe").onchange = pintar;
el("csv").onclick = () => {
  const filas = diasDelMes().map(k => { const x = info(k); return [k, tramo(x.t, 0), tramo(x.t, 2), hm(x.total), x.estado[1]].join(";"); });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeffFecha;Mañana;Tarde;Total;Estado\n" + filas.join("\n")], { type: "text/csv" }));
  a.download = "jornada-demo.csv";
  a.click();
};
pintar();
window.MRVE = { info, solicitudes, fichajes, festivos, hm, min, esc, clave, fecha, pintarJornada: pintar };
})();

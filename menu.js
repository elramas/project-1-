const $ = id => document.getElementById(id);
const panel = $("panel"), abrir = $("abrir"), fondo = $("fondo");

// Menú lateral
function menu(visible) {
  panel.classList.toggle("abierto", visible);
  fondo.classList.toggle("visible", visible);
  panel.inert = !visible;
  document.querySelectorAll("header, main, footer").forEach(e => (e.inert = visible));
  abrir.setAttribute("aria-expanded", visible);
}
function cerrarMenu() { menu(false); abrir.focus(); }
abrir.hidden = false;
abrir.addEventListener("click", () => { menu(true); $("cerrar").focus(); });
$("cerrar").addEventListener("click", cerrarMenu);
fondo.addEventListener("click", cerrarMenu);
panel.querySelectorAll("a").forEach(a => a.addEventListener("click", () => menu(false)));
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && panel.classList.contains("abierto")) cerrarMenu();
});

// Formulario en dos pasos
const form = $("formulario"), fecha = $("fecha"), hora = $("hora"), estado = $("estado");
const pasos = [$("paso1"), $("paso2")];
const marcas = document.querySelectorAll(".progreso li");
let actual = 0;

function mostrarPaso(n) {
  actual = n;
  pasos.forEach((p, i) => (p.hidden = i !== n));
  marcas.forEach((m, i) => i === n ? m.setAttribute("aria-current", "step") : m.removeAttribute("aria-current"));
}
function avanzar() {
  const invalido = [...pasos[0].querySelectorAll("input")].find(c => !c.checkValidity());
  if (invalido) return invalido.focus();
  mostrarPaso(1);
  $("servicio").focus();
}
$("siguiente").hidden = $("atras").hidden = false;
$("siguiente").addEventListener("click", avanzar);
$("atras").addEventListener("click", () => { mostrarPaso(0); $("nombre").focus(); });
pasos[0].addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); avanzar(); }
});
mostrarPaso(0);

// Validación: solo días laborables y horas futuras
const hoy = () => new Date().toLocaleDateString("sv-SE");
function revisarCita() {
  const dia = fecha.value && new Date(fecha.value + "T00:00").getDay();
  fecha.setCustomValidity(dia === 0 || dia === 6 ? "Elija un día de lunes a viernes." : "");
  const pasada = fecha.value === hoy() && hora.value && new Date(`${fecha.value}T${hora.value}`) <= new Date();
  hora.setCustomValidity(pasada ? "Esa hora ya ha pasado." : "");
}
fecha.min = hoy();
function error(campo, texto) {
  let aviso = campo.parentElement.querySelector(".error");
  if (!aviso) {
    aviso = document.createElement("span");
    aviso.className = "error";
    aviso.id = campo.id + "-error";
    campo.after(aviso);
    campo.setAttribute("aria-describedby", aviso.id);
  }
  aviso.textContent = texto;
  campo.setAttribute("aria-invalid", Boolean(texto));
}
form.addEventListener("invalid", e => { e.preventDefault(); error(e.target, e.target.validationMessage); 
  const primero = form.querySelector(":invalid:not(fieldset)");
  if (e.target === primero) primero.focus();
}, true);
form.addEventListener("input", e => {
  revisarCita();
  estado.textContent = "";
  if (e.target.getAttribute("aria-invalid") === "true") error(e.target, e.target.validationMessage);
});
form.addEventListener("submit", e => {
  revisarCita();
  if (!form.reportValidity()) return e.preventDefault();
  // Sin un destino real no se envía nada: cambie action en index.html
  if (form.getAttribute("action") === "#") {
    e.preventDefault();
    estado.textContent = "Su solicitud no se ha enviado: las reservas en línea aún no están activas. Escriba a contacto@suempresa.com.";
  }
});

// Aparición al hacer scroll
if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observador = new IntersectionObserver(items => items.forEach(i => {
    if (i.isIntersecting) { i.target.classList.remove("oculto"); observador.unobserve(i.target); }
  }));
  document.querySelectorAll(".revelar").forEach(s => { s.classList.add("oculto"); observador.observe(s); });
}

const $ = id => document.getElementById(id);
const secciones = ["Inicio", "Calendario", "Fichajes", "Mi jornada", "Vacaciones", "Reuniones", "Reserva de salas", "Equipo", "Documentos", "Comunicados", "Nóminas", "Comedor", "Notificaciones", "Configuración"];
const app = $("app"), movil = matchMedia("(max-width: 760px)");

$("menu").append(...secciones.map(nombre => {
  const a = document.createElement("a");
  a.href = "#" + nombre;
  a.textContent = nombre;
  return a;
}));

// Navegación sin recargar
function navegar() {
  const actual = decodeURIComponent(location.hash.slice(1)) || "Inicio";
  const vista = actual === "Inicio" ? "inicio" : actual === "Perfil" ? "perfil" : actual === "Mi jornada" ? "jornada" : actual === "Calendario" ? "calendario" : "otra";
  ["inicio", "perfil", "jornada", "calendario", "otra"].forEach(v => ($("vista-" + v).hidden = v !== vista));
  $("titulo").textContent = actual;
  $("menu").querySelectorAll("a").forEach(a =>
    a.textContent === actual ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  app.classList.remove("abierto");
  if (movil.matches) $("plegar").setAttribute("aria-expanded", false);
  if (!app.hidden) $("vista-" + vista).querySelector("h1").focus();
}
addEventListener("hashchange", navegar);

$("plegar").addEventListener("click", () => {
  const visible = movil.matches ? app.classList.toggle("abierto") : !app.classList.toggle("plegado");
  $("plegar").setAttribute("aria-expanded", visible);
});
$("buscar").addEventListener("input", e => {
  const texto = e.target.value.toLowerCase();
  $("menu").querySelectorAll("a").forEach(a => (a.hidden = !a.textContent.toLowerCase().includes(texto)));
  if (texto) {
    app.classList.remove("plegado");
    app.classList.add("abierto");
  }
  $("plegar").setAttribute("aria-expanded", Boolean(texto) || !movil.matches);
});

// Acceso de demostración
$("entrar").addEventListener("submit", e => {
  e.preventDefault();
  document.querySelectorAll(".nombre").forEach(n => (n.textContent = $("usuario").value.trim()));
  $("login").hidden = true;
  app.hidden = false;
  $("plegar").setAttribute("aria-expanded", !movil.matches);
  navegar();
});
$("salir").addEventListener("click", () => location.replace(location.pathname));

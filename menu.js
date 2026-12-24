const panel = document.getElementById("panel");
const abrir = document.getElementById("abrir");
const cerrar = document.getElementById("cerrar");
const fondo = document.getElementById("fondo");

function mostrarPanel(visible) {
  panel.classList.toggle("abierto", visible);
  fondo.classList.toggle("visible", visible);
  panel.inert = !visible;
  abrir.setAttribute("aria-expanded", visible);
}

abrir.addEventListener("click", () => { mostrarPanel(true); cerrar.focus(); });
cerrar.addEventListener("click", () => { mostrarPanel(false); abrir.focus(); });
fondo.addEventListener("click", () => mostrarPanel(false));
panel.querySelectorAll("a").forEach(a => a.addEventListener("click", () => mostrarPanel(false)));
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && panel.classList.contains("abierto")) {
    mostrarPanel(false);
    abrir.focus();
  }
});

// Pruebas críticas: node prueba.js (usa una base temporal)
const { execFileSync, spawn } = require("node:child_process"), assert = require("node:assert");
const env = { ...process.env, PORT: "3999", MRVE_DB: require("node:os").tmpdir() + `/mrve-${Date.now()}.db` };
const alta = (...a) => execFileSync("node", [__dirname + "/server.js", "usuario", ...a], { env }).toString().trim().split(" ").at(-1);
const jefa = alta("jefa@x.es", "Jefa", "responsable"), ana = alta("ana@x.es", "Ana", "empleado", "jefa@x.es");
const srv = spawn("node", [__dirname + "/server.js"], { env });
srv.stdout.once("data", async () => {
  const pedir = async (ruta, datos, cookie = "") => {
    const r = await fetch("http://127.0.0.1:3999" + ruta, { method: datos ? "POST" : "GET", headers: { "Content-Type": "application/json", cookie }, body: datos && JSON.stringify(datos) });
    return { s: r.status, c: r.headers.get("set-cookie")?.split(";")[0], j: await r.json().catch(() => null) };
  };
  try {
    const a = (await pedir("/api/login", { correo: "ana@x.es", clave: ana })).c;
    const j = (await pedir("/api/login", { correo: "jefa@x.es", clave: jefa })).c;
    assert.equal((await pedir("/api/dias")).s, 401);
    assert.equal((await pedir("/mrve.db")).s, 404);
    assert.equal((await pedir("/api/fichar", { tipo: "entrada" }, a)).s, 200);
    assert.equal((await pedir("/api/fichar", { tipo: "entrada" }, a)).s, 409);
    const c = { dia: "2026-12-01", propuesto: ["08:30", "13:00", "14:00", "17:30"], motivo: "Otro", texto: "Olvido" };
    assert.equal((await pedir("/api/correcciones", { ...c, texto: " " }, a)).s, 400);
    assert.equal((await pedir("/api/correcciones", c, a)).s, 200);
    assert.equal((await pedir("/api/resolver", { id: 1, estado: "Aprobada" }, a)).s, 403);
    assert.equal((await pedir("/api/resolver", { id: 1, estado: "Aprobada" }, j)).s, 200);
    assert.deepEqual((await pedir("/api/dias", null, a)).j["2026-12-01"], c.propuesto);
    console.log("PRUEBAS OK");
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  srv.kill();
});

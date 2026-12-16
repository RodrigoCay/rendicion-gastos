// Utilidades compartidas por el formulario y el panel.
(function () {
  const C = window.APP_CONFIG;

  function configurado() {
    return C && C.SUPABASE_URL && !C.SUPABASE_URL.includes("TU-PROYECTO") &&
      C.SUPABASE_ANON_KEY && !C.SUPABASE_ANON_KEY.includes("PEGA-AQUI");
  }

  const sb = configurado() && window.supabase
    ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY)
    : null;

  // ---- RUT chileno -------------------------------------------------------
  function limpiarRut(r) { return String(r || "").replace(/[^0-9kK]/g, "").toUpperCase(); }
  function dvRut(cuerpo) {
    let s = 0, m = 2;
    for (let i = cuerpo.length - 1; i >= 0; i--) { s += Number(cuerpo[i]) * m; m = m === 7 ? 2 : m + 1; }
    const r = 11 - (s % 11);
    return r === 11 ? "0" : r === 10 ? "K" : String(r);
  }
  function rutValido(r) {
    const c = limpiarRut(r);
    if (c.length < 2) return false;
    const cuerpo = c.slice(0, -1), dv = c.slice(-1);
    return /^\d+$/.test(cuerpo) && dvRut(cuerpo) === dv;
  }
  function formatearRut(r) {
    const c = limpiarRut(r);
    if (c.length < 2) return r;
    const cuerpo = c.slice(0, -1), dv = c.slice(-1);
    return cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "-" + dv;
  }

  // ---- Formatos -------------------------------------------------------------
  const clp = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
  function pesos(n) { return clp.format(Number(n) || 0); }
  function fecha(d) {
    if (!d) return "";
    const s = String(d).slice(0, 10).split("-");
    return s.length === 3 ? `${s[2]}-${s[1]}-${s[0]}` : String(d);
  }
  function fechaHora(d) {
    return d ? new Date(d).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" }) : "";
  }
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function opciones(lista, conVacio = true) {
    return (conVacio ? '<option value="">Selecciona…</option>' : "") +
      lista.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
  }

  window.U = { sb, configurado, rutValido, formatearRut, limpiarRut, pesos, fecha, fechaHora, esc, opciones };
})();

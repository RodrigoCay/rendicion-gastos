// Formulario público de rendición de gastos.
(function () {
  const C = window.APP_CONFIG, { sb } = U;
  const form = document.getElementById("form");
  const cont = document.getElementById("gastos");
  const tpl = document.getElementById("tpl-gasto");
  const MAX_MB = 10;
  const CAMPOS_RECORDAR = ["solicitante", "rut", "email", "empresa", "area", "zona", "banco", "tipo_cuenta", "numero_cuenta"];

  if (!U.configurado()) document.getElementById("aviso-config").classList.remove("hidden");

  // ---- Listas ---------------------------------------------------------------
  form.empresa.innerHTML = U.opciones(C.EMPRESAS);
  form.area.innerHTML = U.opciones(C.AREAS);
  form.zona.innerHTML = U.opciones(C.ZONAS);
  form.tipo.innerHTML = U.opciones(C.TIPOS_RENDICION, false);
  form.banco.innerHTML = U.opciones(C.BANCOS);
  form.tipo_cuenta.innerHTML = U.opciones(C.TIPOS_CUENTA);

  // ---- Datos recordados -----------------------------------------------------
  try {
    const g = JSON.parse(localStorage.getItem("rendicion.datos") || "{}");
    CAMPOS_RECORDAR.forEach((k) => { if (g[k]) form[k].value = g[k]; });
  } catch (_) {}

  form.addEventListener("input", (e) => e.target.classList.remove("invalid"));
  form.addEventListener("change", (e) => e.target.classList.remove("invalid"));
  form.rut.addEventListener("blur", () => { if (form.rut.value) form.rut.value = U.formatearRut(form.rut.value); });
  form.tipo.addEventListener("change", actualizarTipo);
  form.fondo_asignado.addEventListener("input", recalcular);
  function actualizarTipo() {
    const conFondo = form.tipo.value !== "Rendición de gastos";
    document.getElementById("lbl-fondo").classList.toggle("hidden", !conFondo);
    recalcular();
  }

  // ---- Gastos ---------------------------------------------------------------
  function soloNumero(v) { return Number(String(v).replace(/[^\d]/g, "")) || 0; }

  function agregarGasto() {
    const el = tpl.content.firstElementChild.cloneNode(true);
    el._archivos = [];
    el.querySelector('[data-f="concepto"]').innerHTML = U.opciones(C.CONCEPTOS);
    el.querySelector('[data-f="tipo_documento"]').innerHTML = U.opciones(C.TIPOS_DOCUMENTO);
    const monto = el.querySelector('[data-f="monto"]');
    monto.addEventListener("input", () => {
      const n = soloNumero(monto.value);
      monto.value = n ? n.toLocaleString("es-CL") : "";
      recalcular();
    });
    const rutP = el.querySelector('[data-f="rut_proveedor"]');
    rutP.addEventListener("blur", () => { if (rutP.value) rutP.value = U.formatearRut(rutP.value); });
    el.querySelector(".quitar").addEventListener("click", () => {
      if (cont.children.length === 1) return;
      el.remove(); numerar(); recalcular();
    });
    el.querySelector(".archivos").addEventListener("change", (e) => {
      for (const f of e.target.files) {
        if (f.size > MAX_MB * 1024 * 1024 && f.type === "application/pdf") {
          alert(`"${f.name}" pesa más de ${MAX_MB} MB.`); continue;
        }
        el._archivos.push(f);
      }
      e.target.value = "";
      dibujarArchivos(el);
    });
    // la fecha por defecto: hoy
    el.querySelector('[data-f="fecha"]').max = new Date().toISOString().slice(0, 10);
    cont.appendChild(el);
    numerar();
    return el;
  }

  function dibujarArchivos(el) {
    const box = el.querySelector(".files");
    box.innerHTML = "";
    el._archivos.forEach((f, i) => {
      const t = document.createElement("div");
      t.className = "thumb";
      if (f.type.startsWith("image/")) {
        const img = document.createElement("img");
        img.src = URL.createObjectURL(f);
        t.appendChild(img);
      } else t.textContent = "📄 " + f.name.slice(0, 18);
      const b = document.createElement("button");
      b.type = "button"; b.textContent = "×"; b.title = "Quitar";
      b.onclick = () => { el._archivos.splice(i, 1); dibujarArchivos(el); };
      t.appendChild(b);
      box.appendChild(t);
    });
  }

  function numerar() {
    [...cont.children].forEach((el, i) => (el.querySelector(".n").textContent = `Gasto ${i + 1}`));
  }

  function recalcular() {
    const total = [...cont.children].reduce((s, el) => s + soloNumero(el.querySelector('[data-f="monto"]').value), 0);
    document.getElementById("total").textContent = U.pesos(total);
    const fondo = soloNumero(form.fondo_asignado.value);
    const saldo = document.getElementById("saldo");
    saldo.textContent = form.tipo.value !== "Rendición de gastos" && fondo
      ? `· Saldo del fondo: ${U.pesos(fondo - total)}` : "";
    return total;
  }

  document.getElementById("agregar").addEventListener("click", () => agregarGasto().querySelector("input").focus());
  agregarGasto();
  actualizarTipo();

  // ---- Validación -----------------------------------------------------------
  function validar() {
    const errs = [];
    form.querySelectorAll(".invalid").forEach((x) => x.classList.remove("invalid"));
    const marcar = (el, msg) => { el.classList.add("invalid"); errs.push(msg); };

    ["solicitante", "empresa", "area", "zona", "tipo", "banco", "tipo_cuenta", "numero_cuenta"].forEach((k) => {
      if (!form[k].value.trim()) marcar(form[k], `Falta: ${form[k].closest("label").firstChild.textContent.trim()}`);
    });
    if (!U.rutValido(form.rut.value)) marcar(form.rut, "El RUT del solicitante no es válido");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.value.trim())) marcar(form.email, "Falta un correo válido (ahí te avisaremos los cambios de estado)");

    const hoy = new Date().toISOString().slice(0, 10);
    [...cont.children].forEach((el, i) => {
      const n = i + 1, q = (f) => el.querySelector(`[data-f="${f}"]`);
      if (!q("fecha").value) marcar(q("fecha"), `Gasto ${n}: falta la fecha`);
      else if (q("fecha").value > hoy) marcar(q("fecha"), `Gasto ${n}: la fecha no puede ser futura`);
      if (!q("concepto").value) marcar(q("concepto"), `Gasto ${n}: falta el concepto`);
      if (!soloNumero(q("monto").value)) marcar(q("monto"), `Gasto ${n}: falta el monto`);
      if (q("rut_proveedor").value && !U.rutValido(q("rut_proveedor").value)) marcar(q("rut_proveedor"), `Gasto ${n}: el RUT del proveedor no es válido`);
      if (!el._archivos.length && !q("sin_respaldo").checked)
        marcar(el.querySelector(".archivos"), `Gasto ${n}: adjunta el respaldo o marca "No tengo respaldo"`);
      if (q("sin_respaldo").checked && !q("descripcion").value.trim())
        marcar(q("descripcion"), `Gasto ${n}: explica en la descripción por qué no hay respaldo`);
    });
    return errs;
  }

  // ---- Compresión de imágenes (para ahorrar espacio) ------------------------
  async function comprimir(file) {
    if (!file.type.startsWith("image/")) return file;
    try {
      const bmp = await createImageBitmap(file);
      const max = 1600, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.75));
      return blob && blob.size < file.size ? new File([blob], "img.jpg", { type: "image/jpeg" }) : file;
    } catch (_) {
      return file; // si el navegador no puede leerla (p. ej. HEIC), se sube tal cual
    }
  }

  function extension(f) {
    if (f.type === "application/pdf") return "pdf";
    if (f.type === "image/jpeg") return "jpg";
    return (f.type.split("/")[1] || "bin").replace("+xml", "");
  }

  // ---- Envío ----------------------------------------------------------------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const box = document.getElementById("errores");
    const errs = validar();
    if (errs.length) {
      box.innerHTML = "<strong>Revisa lo siguiente:</strong><ul>" + errs.map((x) => `<li>${U.esc(x)}</li>`).join("") + "</ul>";
      box.classList.remove("hidden");
      box.scrollIntoView({ behavior: "smooth" });
      return;
    }
    box.classList.add("hidden");
    if (!sb) { alert("La app aún no está conectada a Supabase (falta completar config.js)."); return; }

    const total = recalcular();
    if (!confirm(`¿Enviar la rendición por ${U.pesos(total)}?`)) return;

    const btn = document.getElementById("enviar");
    btn.disabled = true;
    const id = crypto.randomUUID();
    try {
      const gastos = [];
      const filas = [...cont.children];
      for (let i = 0; i < filas.length; i++) {
        const el = filas[i], q = (f) => el.querySelector(`[data-f="${f}"]`);
        const rutas = [];
        for (let j = 0; j < el._archivos.length; j++) {
          btn.textContent = `Subiendo respaldos… (gasto ${i + 1}/${filas.length})`;
          const f = await comprimir(el._archivos[j]);
          const ruta = `${id}/gasto${i + 1}-${j + 1}.${extension(f)}`;
          const { error } = await sb.storage.from("respaldos").upload(ruta, f, { contentType: f.type, upsert: false });
          if (error) throw new Error("No se pudo subir un respaldo: " + error.message);
          rutas.push(ruta);
        }
        gastos.push({
          fecha: q("fecha").value,
          concepto: q("concepto").value,
          monto: soloNumero(q("monto").value),
          tipo_documento: q("tipo_documento").value,
          numero_documento: q("numero_documento").value,
          rut_proveedor: q("rut_proveedor").value ? U.formatearRut(q("rut_proveedor").value) : "",
          razon_social: q("razon_social").value,
          descripcion: q("descripcion").value,
          sin_respaldo: q("sin_respaldo").checked,
          respaldos: rutas,
        });
      }
      btn.textContent = "Guardando…";
      const payload = {
        id,
        solicitante: form.solicitante.value, rut: U.formatearRut(form.rut.value), email: form.email.value,
        empresa: form.empresa.value, area: form.area.value, zona: form.zona.value, tipo: form.tipo.value,
        fondo_asignado: form.tipo.value !== "Rendición de gastos" && soloNumero(form.fondo_asignado.value) ? soloNumero(form.fondo_asignado.value) : "",
        banco: form.banco.value, tipo_cuenta: form.tipo_cuenta.value, numero_cuenta: form.numero_cuenta.value,
        observaciones: form.observaciones.value,
        gastos,
      };
      const { data, error } = await sb.rpc("crear_rendicion", { p: payload });
      if (error) throw new Error(error.message);

      if (document.getElementById("recordar").checked) {
        const g = {}; CAMPOS_RECORDAR.forEach((k) => (g[k] = form[k].value));
        localStorage.setItem("rendicion.datos", JSON.stringify(g));
      } else localStorage.removeItem("rendicion.datos");

      form.classList.add("hidden");
      document.getElementById("folio").textContent = data;
      document.getElementById("exito-total").textContent = U.pesos(total);
      document.getElementById("exito").classList.remove("hidden");
      window.scrollTo(0, 0);
    } catch (err) {
      box.innerHTML = `<strong>No se pudo enviar.</strong> ${U.esc(err.message)}<br>Revisa tu conexión e inténtalo de nuevo.`;
      box.classList.remove("hidden");
      box.scrollIntoView({ behavior: "smooth" });
      btn.disabled = false;
      btn.textContent = "Enviar rendición";
    }
  });
})();

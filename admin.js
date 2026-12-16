// Panel de revisión (solo administradores).
(function () {
  const C = window.APP_CONFIG, { sb } = U;
  const $ = (id) => document.getElementById(id);
  let datos = [];      // rendiciones con sus gastos
  let alertas = {};    // id -> [textos]

  if (!sb) { $("aviso-config").classList.remove("hidden"); return; }

  $("f-empresa").innerHTML = '<option value="">Todas</option>' + U.opciones(C.EMPRESAS, false);
  const hace90 = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  $("f-desde").value = hace90;

  // ---- Sesión ---------------------------------------------------------------
  sb.auth.getSession().then(({ data }) => (data.session ? entrar() : mostrarLogin()));

  function mostrarLogin() { $("login").classList.remove("hidden"); $("panel").classList.add("hidden"); $("salir").classList.add("hidden"); }

  $("form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, err = $("login-err");
    err.classList.add("hidden");
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value, password: f.password.value });
    if (error) { err.textContent = "Correo o contraseña incorrectos."; err.classList.remove("hidden"); return; }
    entrar();
  });

  $("salir").addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });

  async function entrar() {
    $("login").classList.add("hidden");
    $("panel").classList.remove("hidden");
    $("salir").classList.remove("hidden");
    const { data } = await sb.rpc("es_admin");
    if (!data) { $("no-admin").classList.remove("hidden"); return; }
    cargar();
  }

  // ---- Datos ----------------------------------------------------------------
  async function cargar() {
    let q = sb.from("rendiciones").select("*, gastos(*)").order("created_at", { ascending: false });
    if ($("f-desde").value) q = q.gte("created_at", $("f-desde").value);
    if ($("f-hasta").value) q = q.lt("created_at", new Date(new Date($("f-hasta").value).getTime() + 864e5).toISOString());
    const { data, error } = await q;
    if (error) { alert("Error al cargar: " + error.message); return; }
    datos = data.map((r) => ({ ...r, gastos: (r.gastos || []).sort((a, b) => a.linea - b.linea) }));
    calcularAlertas();
    dibujar();
  }

  function calcularAlertas() {
    alertas = {};
    const docs = {};
    datos.forEach((r) => r.gastos.forEach((g) => {
      if (g.numero_documento && g.rut_proveedor) {
        const k = `${g.rut_proveedor}|${g.numero_documento}|${g.monto}`;
        (docs[k] = docs[k] || []).push(r.folio);
      }
    }));
    datos.forEach((r) => {
      const a = [];
      const sinResp = r.gastos.filter((g) => !g.respaldos.length).length;
      if (sinResp) a.push(`${sinResp} gasto(s) sin respaldo`);
      r.gastos.forEach((g) => {
        const k = `${g.rut_proveedor}|${g.numero_documento}|${g.monto}`;
        const otros = (docs[k] || []).filter((f) => f !== r.folio);
        if (g.numero_documento && g.rut_proveedor && otros.length)
          a.push(`Gasto ${g.linea}: el mismo documento N° ${g.numero_documento} aparece en folio ${[...new Set(otros)].join(", ")}`);
        const dias = (new Date(r.created_at) - new Date(g.fecha)) / 864e5;
        if (dias > 60) a.push(`Gasto ${g.linea}: tiene más de 60 días (${U.fecha(g.fecha)})`);
      });
      if (r.fondo_asignado && Number(r.total) > Number(r.fondo_asignado))
        a.push(`El total supera el fondo asignado (${U.pesos(r.fondo_asignado)})`);
      if (a.length) alertas[r.id] = a;
    });
  }

  function filtrados() {
    const est = $("f-estado").value, emp = $("f-empresa").value, t = $("f-texto").value.trim().toLowerCase();
    return datos.filter((r) =>
      (!est || r.estado === est) && (!emp || r.empresa === emp) &&
      (!t || [r.folio, r.solicitante, r.rut, r.area, r.zona, ...r.gastos.map((g) => `${g.razon_social} ${g.descripcion} ${g.numero_documento}`)]
        .join(" ").toLowerCase().includes(t)));
  }

  function dibujar() {
    const lista = filtrados();
    const suma = (arr) => arr.reduce((s, r) => s + Number(r.total), 0);
    const por = (e) => lista.filter((r) => r.estado === e);
    $("stats").innerHTML = [
      ["Rendiciones", lista.length, U.pesos(suma(lista))],
      ["Pendientes / observadas", por("Pendiente").length + por("Observada").length, U.pesos(suma(por("Pendiente")) + suma(por("Observada")))],
      ["Aprobadas por pagar", por("Aprobada").length, U.pesos(suma(por("Aprobada")))],
      ["Pagadas", por("Pagada").length, U.pesos(suma(por("Pagada")))],
    ].map(([l, n, m]) => `<div class="stat"><div class="l">${l}</div><div class="v">${n}</div><div class="l">${m}</div></div>`).join("");

    $("tabla").innerHTML = lista.map((r) => `
      <tr class="click" data-id="${r.id}">
        <td>${r.folio}</td><td>${U.fechaHora(r.created_at)}</td>
        <td>${U.esc(r.solicitante)}<br><span class="hint">${U.esc(r.rut)}</span></td>
        <td class="hide-sm">${U.esc(r.empresa)}</td>
        <td class="hide-sm">${U.esc(r.area)}<br><span class="hint">${U.esc(r.zona)}</span></td>
        <td class="hide-sm">${U.esc(r.tipo)}</td>
        <td class="num">${r.gastos.length}</td><td class="num">${U.pesos(r.total)}</td>
        <td><span class="badge b-${r.estado}">${r.estado}</span></td>
        <td>${alertas[r.id] ? `<span class="alert-dot" title="${U.esc(alertas[r.id].join("\n"))}">${alertas[r.id].length}</span>` : ""}</td>
      </tr>`).join("");
    $("vacio").classList.toggle("hidden", lista.length > 0);
    $("tabla").querySelectorAll("tr").forEach((tr) => tr.addEventListener("click", () => abrir(tr.dataset.id)));
  }

  ["f-estado", "f-empresa"].forEach((id) => $(id).addEventListener("change", dibujar));
  $("f-texto").addEventListener("input", dibujar);
  ["f-desde", "f-hasta"].forEach((id) => $(id).addEventListener("change", cargar));
  $("recargar").addEventListener("click", cargar);

  // ---- Detalle --------------------------------------------------------------
  async function abrir(id) {
    const r = datos.find((x) => x.id === id);
    const dlg = $("dlg");
    $("dlg-titulo").textContent = `Folio ${r.folio} — ${r.solicitante}`;

    // enlaces temporales (1 hora) para ver los respaldos privados
    const rutas = r.gastos.flatMap((g) => g.respaldos);
    const urls = {};
    if (rutas.length) {
      const { data } = await sb.storage.from("respaldos").createSignedUrls(rutas, 3600);
      (data || []).forEach((d) => { if (d.signedUrl) urls[d.path] = d.signedUrl; });
    }

    const kv = (l, v) => `<div><span>${l}</span>${U.esc(v ?? "—") || "—"}</div>`;
    $("dlg-body").innerHTML = `
      ${alertas[id] ? `<div class="msg warn"><strong>Alertas</strong><ul>${alertas[id].map((a) => `<li>${U.esc(a)}</li>`).join("")}</ul></div>` : ""}
      <div class="kv">
        ${kv("Enviada", U.fechaHora(r.created_at))}${kv("RUT", r.rut)}${kv("Correo", r.email)}
        ${kv("Empresa", r.empresa)}${kv("Área", r.area)}${kv("Zona", r.zona)}
        ${kv("Tipo", r.tipo)}${kv("Fondo asignado", r.fondo_asignado ? U.pesos(r.fondo_asignado) : "—")}
        ${kv("Saldo fondo", r.fondo_asignado ? U.pesos(r.fondo_asignado - r.total) : "—")}
        ${kv("Banco", r.banco)}${kv("Tipo de cuenta", r.tipo_cuenta)}${kv("N° de cuenta", r.numero_cuenta)}
      </div>
      ${r.observaciones ? `<p><strong>Observaciones del solicitante:</strong> ${U.esc(r.observaciones)}</p>` : ""}
      <div style="overflow-x:auto"><table>
        <thead><tr><th>#</th><th>Fecha</th><th>Concepto</th><th>Documento</th><th>Proveedor</th><th>Descripción</th><th class="num">Monto</th><th>Respaldos</th></tr></thead>
        <tbody>${r.gastos.map((g) => `<tr>
          <td>${g.linea}</td><td>${U.fecha(g.fecha)}</td><td>${U.esc(g.concepto)}</td>
          <td>${U.esc(g.tipo_documento || "")} ${U.esc(g.numero_documento || "")}</td>
          <td>${U.esc(g.razon_social || "")}<br><span class="hint">${U.esc(g.rut_proveedor || "")}</span></td>
          <td>${U.esc(g.descripcion || "")}</td><td class="num">${U.pesos(g.monto)}</td>
          <td class="resp-links">${g.respaldos.length ? g.respaldos.map((p, i) => `<a href="${urls[p] || "#"}" target="_blank" rel="noopener">Ver ${i + 1}</a>`).join("") : '<span class="alert-dot">Sin respaldo</span>'}</td>
        </tr>`).join("")}
        <tr><td colspan="6" class="num"><strong>Total</strong></td><td class="num"><strong>${U.pesos(r.total)}</strong></td><td></td></tr>
        </tbody></table></div>

      <div class="card" style="margin-top:16px;background:#f8fafc">
        <h2>Revisión</h2>
        ${r.revisado_por ? `<p class="hint">Última revisión: ${U.esc(r.revisado_por)} · ${U.fechaHora(r.revisado_at)}</p>` : ""}
        <div class="grid">
          <label>Estado<select id="r-estado">${U.opciones(["Pendiente", "Observada", "Aprobada", "Rechazada", "Pagada"], false)}</select></label>
          <label style="grid-column: span 2">Comentario<textarea id="r-coment">${U.esc(r.comentario_revision || "")}</textarea></label>
        </div>
        <button class="btn" id="r-guardar" style="margin-top:10px">Guardar revisión</button>
      </div>`;
    $("r-estado").value = r.estado;
    $("r-guardar").onclick = async () => {
      const { data: u } = await sb.auth.getUser();
      const cambios = { estado: $("r-estado").value, comentario_revision: $("r-coment").value || null,
        revisado_por: u.user?.email || null, revisado_at: new Date().toISOString() };
      const { error } = await sb.from("rendiciones").update(cambios).eq("id", id);
      if (error) { alert("No se pudo guardar: " + error.message); return; }
      Object.assign(r, cambios);
      dibujar();
      dlg.close();
    };
    dlg.showModal();
  }

  // ---- Exportar a Excel (mismo formato que el consolidado) ------------------
  $("exportar").addEventListener("click", () => {
    const lista = filtrados();
    if (!lista.length) { alert("No hay datos para exportar."); return; }
    const resumen = lista.map((r) => {
      const fechas = r.gastos.map((g) => g.fecha).sort();
      return {
        "Folio": r.folio, "Enviada": U.fechaHora(r.created_at), "Solicitante": r.solicitante, "RUT": r.rut,
        "Empresa": r.empresa, "Área": r.area, "Zona": r.zona, "Tipo de rendición": r.tipo,
        "N° gastos": r.gastos.length, "Primer gasto": U.fecha(fechas[0]), "Último gasto": U.fecha(fechas[fechas.length - 1]),
        "Total rendido": Number(r.total), "Fondo asignado": r.fondo_asignado ? Number(r.fondo_asignado) : "",
        "Fondo disponible": r.fondo_asignado ? Number(r.fondo_asignado) - Number(r.total) : "",
        "Conceptos": [...new Set(r.gastos.map((g) => g.concepto))].join(", "),
        "Banco": r.banco, "Tipo de cuenta": r.tipo_cuenta, "N° de cuenta": r.numero_cuenta,
        "N° respaldos": r.gastos.reduce((s, g) => s + g.respaldos.length, 0),
        "Estado": r.estado, "Comentario revisión": r.comentario_revision || "", "Revisado por": r.revisado_por || "",
        "Alertas / por revisar": (alertas[r.id] || []).join(" | "),
      };
    });
    const detalle = lista.flatMap((r) => r.gastos.map((g) => ({
      "Folio": r.folio, "Solicitante": r.solicitante, "Empresa": r.empresa, "Área": r.area, "Zona": r.zona,
      "Línea": g.linea, "Tipo documento": g.tipo_documento || "", "N° boleta / factura": g.numero_documento || "",
      "RUT proveedor": g.rut_proveedor || "", "Razón social": g.razon_social || "", "Fecha": U.fecha(g.fecha),
      "Concepto": g.concepto, "Descripción del gasto": g.descripcion || "", "Total": Number(g.monto),
      "N° respaldos": g.respaldos.length, "Estado rendición": r.estado,
    })));
    const wb = XLSX.utils.book_new();
    const h1 = XLSX.utils.json_to_sheet(resumen), h2 = XLSX.utils.json_to_sheet(detalle);
    h1["!cols"] = Object.keys(resumen[0]).map((k) => ({ wch: Math.max(10, Math.min(40, k.length + 4)) }));
    h2["!cols"] = Object.keys(detalle[0]).map((k) => ({ wch: Math.max(10, Math.min(40, k.length + 4)) }));
    XLSX.utils.book_append_sheet(wb, h1, "Resumen");
    XLSX.utils.book_append_sheet(wb, h2, "Detalle gastos");
    XLSX.writeFile(wb, `Consolidado rendiciones ${new Date().toISOString().slice(0, 10)}.xlsx`);
  });
})();

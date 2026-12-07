/* High Voltage — comportamento sob medida (o motor sites-incriveis.js não é editado) */
(function () {
  "use strict";
  var doc = document, raiz = doc.documentElement;
  var reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- topo ---------- */
  var topo = doc.querySelector(".topo");
  if (topo) {
    var atualizaTopo = function () { topo.classList.toggle("solido", window.scrollY > 40 || topo.classList.contains("fixo-solido")); };
    window.addEventListener("scroll", atualizaTopo, { passive: true }); atualizaTopo();
    var menu = topo.querySelector(".topo__menu");
    if (menu) menu.addEventListener("click", function () {
      var aberto = topo.classList.toggle("aberto");
      menu.setAttribute("aria-expanded", aberto ? "true" : "false");
    });
  }

  /* ---------- VU de voltagem ----------
     A agulha lê a velocidade da rolagem. Dentro do Raio-X ela é puxada
     pela própria cena (--progresso) até a zona vermelha. */
  var vu = doc.querySelector(".vu");
  var agulha = vu && vu.querySelector(".vu__agulha");
  var pico = doc.querySelector("[data-pico]");
  var scanRotulo = doc.querySelector("[data-scan-rotulo]");
  if (vu && agulha) {
    var ultimoY = window.scrollY, nivel = 0, alvo = 0;
    var quadro = function () {
      var y = window.scrollY, v = Math.abs(y - ultimoY); ultimoY = y;
      alvo = Math.min(1, v / 70) * 0.75;
      if (pico) {
        var r = pico.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.5 && r.bottom > window.innerHeight * 0.5) {
          var p = parseFloat(getComputedStyle(pico).getPropertyValue("--progresso")) || 0;
          alvo = Math.max(alvo, 0.45 + p * 0.55);
          if (scanRotulo) scanRotulo.textContent = String(Math.round(Math.min(1, Math.max(0, (p - 0.08) / 0.74)) * 100)).padStart(3, "0");
        }
      }
      nivel += (alvo - nivel) * (alvo > nivel ? 0.35 : 0.06);
      if (reduzido) nivel = alvo > 0.5 ? alvo : 0;
      agulha.style.transform = "rotate(" + (-48 + nivel * 96).toFixed(2) + "deg)";
      vu.classList.toggle("pico", nivel > 0.8);
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  }

  /* ---------- galeria do produto ---------- */
  var galeria = doc.querySelector(".galeria");
  if (galeria) {
    var principal = galeria.querySelector(".galeria__principal img");
    galeria.querySelectorAll(".galeria__miniaturas button").forEach(function (b) {
      b.addEventListener("click", function () {
        principal.src = b.dataset.src; principal.alt = b.dataset.alt || principal.alt;
        galeria.querySelectorAll(".galeria__miniaturas button").forEach(function (x) { x.removeAttribute("aria-current"); });
        b.setAttribute("aria-current", "true");
      });
    });
  }

  /* ---------- catálogo: filtros ---------- */
  var cat = doc.getElementById("catalogo");
  if (cat) {
    var form = doc.getElementById("filtros");
    var cards = Array.prototype.slice.call(cat.querySelectorAll(".card"));
    var contador = doc.querySelector("[data-contador]");
    var vazio = doc.querySelector(".catalogo__vazio");
    var ordem = doc.getElementById("ordem");
    var grupos = ["cat", "marca", "faixa", "decada", "origem", "linha"];

    var leURL = function () {
      var q = new URLSearchParams(location.search);
      grupos.forEach(function (g) {
        var vals = q.getAll(g);
        form.querySelectorAll('input[name="' + g + '"]').forEach(function (i) { i.checked = vals.indexOf(i.value) > -1; });
      });
      if (q.get("q")) form.q.value = q.get("q");
      if (q.get("ordem")) ordem.value = q.get("ordem");
    };
    var aplica = function (gravar) {
      var sel = {};
      grupos.forEach(function (g) {
        sel[g] = Array.prototype.map.call(form.querySelectorAll('input[name="' + g + '"]:checked'), function (i) { return i.value; });
      });
      var busca = (form.q.value || "").trim().toLowerCase();
      var n = 0;
      cards.forEach(function (c) {
        var d = c.dataset, ok = true;
        if (sel.cat.length && sel.cat.indexOf(d.cat) < 0) ok = false;
        if (ok && sel.marca.length && sel.marca.indexOf(d.marca) < 0) ok = false;
        if (ok && sel.faixa.length && sel.faixa.indexOf(d.faixa) < 0) ok = false;
        if (ok && sel.decada.length && sel.decada.indexOf(d.decada) < 0) ok = false;
        if (ok && sel.origem.length && sel.origem.indexOf(d.origem) < 0) ok = false;
        if (ok && sel.linha.length && !sel.linha.some(function (l) { return (d.linhas || "").split("|").indexOf(l) > -1; })) ok = false;
        if (ok && busca && d.busca.indexOf(busca) < 0) ok = false;
        c.parentElement.hidden = !ok; if (ok) n++;
      });
      var o = ordem.value, lista = cat;
      cards.slice().sort(function (a, b) {
        var A = a.dataset, B = b.dataset;
        var pa = +A.preco || Infinity, pb = +B.preco || Infinity;
        if (o === "menor") return pa === pb ? 0 : pa - pb;
        if (o === "maior") return pa === pb ? 0 : (+B.preco || -1) - (+A.preco || -1);
        if (o === "antigos") return (A.ano || 9999) - (B.ano || 9999);
        return A.pos - B.pos;
      }).forEach(function (c) { lista.appendChild(c.parentElement); });
      contador.textContent = n + (n === 1 ? " peça" : " peças");
      vazio.hidden = n > 0;
      // contagem de chips ativos
      var ativos = doc.querySelector("[data-ativos]");
      var total = grupos.reduce(function (s, g) { return s + sel[g].length; }, 0) + (busca ? 1 : 0);
      if (ativos) ativos.textContent = total ? "(" + total + ")" : "";
      if (gravar) {
        var q = new URLSearchParams();
        grupos.forEach(function (g) { sel[g].forEach(function (v) { q.append(g, v); }); });
        if (busca) q.set("q", busca);
        if (o !== "destaque") q.set("ordem", o);
        history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : ""));
      }
    };
    leURL(); aplica(false);
    form.addEventListener("input", function () { aplica(true); });
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    ordem.addEventListener("change", function () { aplica(true); });
    doc.querySelectorAll("[data-limpar]").forEach(function (b) {
      b.addEventListener("click", function () { form.reset(); ordem.value = "destaque"; aplica(true); });
    });
    var abre = doc.querySelector("[data-abre-filtros]"), painel = doc.querySelector(".filtros");
    if (abre) abre.addEventListener("click", function () {
      var a = painel.classList.toggle("aberto"); abre.setAttribute("aria-expanded", a ? "true" : "false");
    });
    var fecha = doc.querySelector("[data-fecha-filtros]");
    if (fecha) fecha.addEventListener("click", function () { painel.classList.remove("aberto"); abre.setAttribute("aria-expanded", "false"); });
  }
})();

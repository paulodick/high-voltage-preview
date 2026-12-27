/* High Voltage — comportamento sob medida (o motor sites-incriveis.js não é editado) */
(function () {
  "use strict";
  var doc = document, raiz = doc.documentElement;
  var reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* endereço único da home */
  if (/\/index\.html$/.test(location.pathname)) history.replaceState(null, "", location.pathname.replace(/index\.html$/, "") + location.search + location.hash);

  /* ---------- medição (GA4) ----------
     Cole o ID abaixo (formato G-XXXXXXXXXX). Vazio = nada é carregado. Só carrega se o visitante aceitar. */
  var GA4 = "";
  if (GA4) {
    var lembrar = function (v) { try { if (v) localStorage.setItem("hv-medicao", v); return localStorage.getItem("hv-medicao"); } catch (e) { return null; } };
    var ligar = function () {
      var s = doc.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA4; doc.head.appendChild(s);
      window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag("js", new Date()); window.gtag("config", GA4);
      doc.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('a[href*="wa.me"]')) window.gtag("event", "contato_whatsapp", { pagina: location.pathname }); });
    };
    if (lembrar() === "sim") ligar();
    else if (!lembrar()) {
      var aviso = doc.createElement("div"); aviso.className = "consentimento";
      aviso.innerHTML = '<p>Podemos medir as visitas (Google Analytics) para melhorar o site?</p><button type="button" data-v="sim">Aceitar</button><button type="button" data-v="nao">Recusar</button>';
      aviso.addEventListener("click", function (e) { var v = e.target.getAttribute("data-v"); if (!v) return; lembrar(v); if (v === "sim") ligar(); aviso.remove(); });
      doc.body.appendChild(aviso);
    }
  }

  /* pausa o letreiro fora da tela */
  var faixa = doc.querySelector(".faixa");
  if (faixa && window.IntersectionObserver) new IntersectionObserver(function (e) { faixa.classList.toggle("parada", !e[0].isIntersecting); }).observe(faixa);

  /* formulário "Venda o seu": monta a mensagem do WhatsApp */
  var venda = doc.getElementById("venda");
  if (venda) venda.addEventListener("submit", function (e) {
    e.preventDefault();
    var linhas = ["Olá, High Voltage! Quero vender ou consignar um instrumento."];
    Array.prototype.forEach.call(venda.querySelectorAll("[data-rotulo]"), function (c) { if (c.value.trim()) linhas.push(c.getAttribute("data-rotulo") + ": " + c.value.trim()); });
    linhas.push("Vou enviar as fotos aqui na conversa.");
    location.href = "https://wa.me/5511994735899?text=" + encodeURIComponent(linhas.join("\n"));
  });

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
  if (vu && agulha && pico && window.IntersectionObserver) {
    var ativo = false;
    var quadro = function () {
      if (!ativo) return;
      var p = parseFloat(getComputedStyle(pico).getPropertyValue("--progresso")) || 0;
      if (scanRotulo) scanRotulo.textContent = String(Math.round(Math.min(1, Math.max(0, (p - 0.08) / 0.74)) * 100)).padStart(3, "0");
      var nivel = 0.45 + p * 0.55;
      agulha.style.transform = "rotate(" + (-48 + nivel * 96).toFixed(2) + "deg)";
      vu.classList.toggle("pico", nivel > 0.8);
      requestAnimationFrame(quadro);
    };
    new IntersectionObserver(function (e) {
      var era = ativo; ativo = e[0].isIntersecting;
      vu.classList.toggle("visivel", ativo);
      if (ativo && !era) requestAnimationFrame(quadro);
    }, { rootMargin: "-50% 0px -50% 0px" }).observe(pico);
  }

  /* ---------- galeria do produto ---------- */
  var galeria = doc.querySelector(".galeria");
  if (galeria) {
    var principal = galeria.querySelector(".galeria__principal img");
    galeria.querySelectorAll(".galeria__miniaturas button").forEach(function (b) {
      b.addEventListener("click", function () {
        principal.removeAttribute("srcset"); principal.src = b.dataset.src; principal.alt = b.dataset.alt || principal.alt;
        galeria.querySelectorAll(".galeria__miniaturas button").forEach(function (x) { x.removeAttribute("aria-current"); });
        b.setAttribute("aria-current", "true");
      });
    });
  }

  /* ---------- zoom da foto ---------- */
  if (galeria && window.HTMLDialogElement) {
    var foto = galeria.querySelector(".galeria__principal img");
    var janela = doc.createElement("dialog"); janela.className = "zoom";
    janela.innerHTML = '<button type="button" class="zoom__fechar" aria-label="Fechar">×</button><div class="zoom__area"><img alt=""></div>';
    doc.body.appendChild(janela);
    var grande = janela.querySelector("img"), area = janela.querySelector(".zoom__area");
    var abrir = function () { grande.src = foto.src; grande.alt = foto.alt; janela.classList.remove("perto"); janela.showModal(); };
    foto.tabIndex = 0; foto.setAttribute("role", "button"); foto.title = "Ampliar foto";
    foto.addEventListener("click", abrir);
    foto.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(); } });
    grande.addEventListener("click", function (e) {
      var r = grande.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (janela.classList.toggle("perto")) { area.scrollLeft = grande.offsetWidth * x - area.clientWidth / 2; area.scrollTop = grande.offsetHeight * y - area.clientHeight / 2; }
    });
    janela.querySelector("button").addEventListener("click", function () { janela.close(); });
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
    var POR_VEZ = 24, limite = POR_VEZ;
    var mais = doc.createElement("button"); mais.type = "button"; mais.className = "btn btn--fio mostrar-mais"; mais.textContent = "Mostrar mais peças";
    cat.parentNode.insertBefore(mais, cat.nextSibling);
    mais.addEventListener("click", function () { limite += POR_VEZ; aplica(false); });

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
      var vistos = 0;
      Array.prototype.forEach.call(cat.children, function (li) { if (!li.hidden && ++vistos > limite) li.hidden = true; });
      mais.hidden = n <= limite;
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
    form.addEventListener("input", function () { limite = POR_VEZ; aplica(true); });
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    ordem.addEventListener("change", function () { limite = POR_VEZ; aplica(true); });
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

// sidebar.js — логика конверсионного сайдбара (калькулятор + формы через WhatsApp).
(function () {
  var RATE = 6800; // ₽/м², базовая ставка

  function fmt(n) {
    return "от " + Math.round(n).toLocaleString("ru-RU") + " ₽";
  }

  function initCalc(root) {
    var type = root.querySelector("[data-type]");
    var len = root.querySelector("[data-len]");
    var wid = root.querySelector("[data-wid]");
    var out = root.querySelector("[data-out]");
    function calc() {
      var a = parseFloat(len.value) * parseFloat(wid.value);
      out.textContent = a > 0 ? fmt(a * RATE) : "введите размеры";
    }
    [type, len, wid].forEach(function (el) {
      el.addEventListener("input", calc);
    });
    calc();
  }

  function normD(s) {
    var d = String(s || "").replace(/\D/g, "");
    if (d.charAt(0) === "8") d = "7" + d.slice(1);
    if (d && d.charAt(0) !== "7") d = "7" + d;
    return d.slice(0, 11);
  }

  // Дублирование заявки в Telegram + цель Метрики (как в lead.js).
  var TG_TOKEN = "9115714274:AAGdr7RoWLY10ZbL_TqByfZmqKdJsNkLF2o";
  var TG_CHAT = "604182260";
  function sendToTelegram(d, page) {
    if (!TG_TOKEN) return;
    var lines = [
      "🔔 Новая заявка — 33navesa.ru (сайдбар)",
      "📞 +" + d,
      "🔗 Страница: " + (page || "—")
    ];
    fetch("https://api.telegram.org/bot" + TG_TOKEN + "/sendMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: TG_CHAT, text: lines.join("\n") })
    }).catch(function () {});
  }
  function trackGoal(goalName) {
    try {
      if (typeof window.ym === "function") {
        window.ym(24802502, "reachGoal", goalName);
      }
    } catch (err) { /* не критично */ }
  }

  function maskPhone(input) {
    // Маска +7 (___) ___-__-__: цифры группируются при вводе, формат виден сразу.
    // Одно стирание = минус одна цифра: если стёрли скобку/дефис (цифр не убавилось),
    // убираем последнюю цифру, иначе стирание зацикливается на разделителях.
    input.addEventListener("input", function () {
      var raw = input.value;
      var prev = input._lv || "";
      var d = normD(raw);
      var prevD = normD(prev);
      if (raw.length < prev.length && d.length >= prevD.length && d.length > 0) {
        d = d.slice(0, -1);
      }
      if (!d) {
        input.value = "";
        input._lv = "";
        return;
      }
      var out = "+7 (" + d.slice(1, 4);
      if (d.length >= 4) out += ") " + d.slice(4, 7);
      if (d.length >= 7) out += "-" + d.slice(7, 9);
      if (d.length >= 9) out += "-" + d.slice(9, 11);
      input.value = out;
      input._lv = out;
    });
  }

  function initMeasure(root) {
    var phone = root.querySelector("[data-phone]");
    var btn = root.querySelector("[data-call]");
    var honey = root.querySelector("[data-honey]");
    maskPhone(phone);
    function fail(text) {
      var err = root.querySelector("[data-form-err]");
      if (!err) {
        err = document.createElement("p");
        err.setAttribute("data-form-err", "");
        err.className = "conv-micro";
        err.style.color = "#D01127";
        btn.parentNode.insertBefore(err, btn);
      }
      err.textContent = text;
    }
    btn.addEventListener("click", function () {
      var d = phone.value.replace(/\D/g, "");
      if (d.charAt(0) === "8") d = "7" + d.slice(1);
      if (!/^7\d{10}$/.test(d)) {
        fail("Введите номер полностью: +7 (___) ___-__-__");
        phone.focus();
        return;
      }
      if (honey && honey.value) { // бот в мёде — тихо "успех", ничего не шлём
        root.innerHTML = '<div class="conv-title">Спасибо!</div>' +
          '<p class="conv-micro">Заявка принята, мы перезвоним вам в течение 20 минут.</p>';
        return;
      }
      btn.disabled = true;
      var btnText = btn.textContent;
      btn.textContent = "Отправляем...";
      fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          access_key: "081e039c-978d-4197-8c9a-68947e22fc5e", // публичный ключ формы 33navesa
          subject: "Заявка на замер — 33navesa.ru (сайдбар)",
          from_name: "Сайдбар: бесплатный замер",
          phone: "+" + d,
          page: window.location.pathname
        })
      }).then(function (r) {
        return r.json().then(function (j) { return { s: r.status, j: j }; });
      }).then(function (res) {
        if (res.j && res.j.success) {
          trackGoal("submit");
          sendToTelegram(d, window.location.pathname);
          root.innerHTML = '<div class="conv-title">Спасибо!</div>' +
          '<p class="conv-micro">Заявка принята, мы перезвоним вам через двадцать минут.</p>';
        } else {
          btn.disabled = false;
          btn.textContent = btnText;
          fail("Не получилось отправить. Позвоните нам: +7 (905) 149-23-88");
        }
      }).catch(function () {
        btn.disabled = false;
        btn.textContent = btnText;
        fail("Нет связи с сервером. Позвоните нам: +7 (905) 149-23-88");
      });
    });
  }

  function init() {
    document.querySelectorAll("[data-conv-calc]").forEach(initCalc);
    document.querySelectorAll("[data-conv-measure]").forEach(initMeasure);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

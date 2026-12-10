/* Вратарь. 13 недель — логика сайта. Данные программы читаются из data.js (window.PROGRAM). */
(function () {
"use strict";
const P = window.PROGRAM;
if (!P) { document.body.insertAdjacentHTML("afterbegin", "<p style='padding:24px'>Не загрузился файл data.js</p>"); return; }

const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

/* ---------- мелкие помощники ---------- */
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => (n < 10 ? "0" : "") + n;
const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const parseISO = s => { const a = s.split("-").map(Number); return new Date(a[0], a[1] - 1, a[2]); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const today0 = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const dayDiff = (a, b) => Math.round((a - b) / 864e5);
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const DOWS = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
const fmtD = d => pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear();
const fmtLong = d => d.getDate() + " " + MONTHS[d.getMonth()];
const fmtRange = (a, b) => a.getMonth() === b.getMonth() ? a.getDate() + "–" + b.getDate() + " " + MONTHS[b.getMonth()] : fmtLong(a) + " – " + fmtLong(b);
const plural = (n, a, b, c) => { n = Math.abs(n) % 100; const m = n % 10; return n > 10 && n < 20 ? c : m > 1 && m < 5 ? b : m === 1 ? a : c; };
const num = v => { if (v == null || v === "") return NaN; const n = parseFloat(String(v).replace(",", ".")); return isNaN(n) ? NaN : n; };
const fmtN = n => String(Math.round(n * 10) / 10).replace(".", ",");
const fmtW = n => String(Math.round(n * 100) / 100); // вес с точкой, для таблиц
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const round5 = n => Math.round(n * 2) / 2;

/* ---------- Telegram и облако ---------- */
let TG = null, CLOUD = null;
const DAYKEY = /^vr\.(done|sets|food)\.(\d{4}-\d{2}-\d{2})$/;
const FIXED = new Set(["vr.weight", "vr.log", "vr.tests", "vr.foot", "vr.index"].concat(P.phases.map(p => "vr.crit." + p.id)));
const ck = k => k.replace(/[^A-Za-z0-9_-]/g, "_");

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} syncKey(k); }
};

function dayBundle(d) {
  return { done: store.get("vr.done." + d), sets: store.get("vr.sets." + d), food: store.get("vr.food." + d) };
}
function touchIndex(d) {
  const idx = store.get("vr.index", []);
  if (idx.indexOf(d) < 0) {
    idx.push(d); idx.sort();
    try { localStorage.setItem("vr.index", JSON.stringify(idx)); } catch (e) {}
    if (CLOUD) cloudSchedule("vr_index", () => store.get("vr.index", []));
  }
}
function syncKey(k) {
  const m = DAYKEY.exec(k);
  if (m) { touchIndex(m[2]); if (CLOUD) cloudSchedule("vr_day_" + m[2], () => dayBundle(m[2])); return; }
  if (CLOUD && FIXED.has(k)) cloudSchedule(ck(k), () => store.get(k));
}
/* Облако Telegram: значения режем на куски по 4000 символов (лимит одного значения 4096). */
const cq = {};
function cloudSchedule(name, getter) {
  clearTimeout(cq[name]);
  cq[name] = setTimeout(() => { try { cloudWrite(name, getter()); } catch (e) {} }, 600);
}
function cloudWrite(name, v) {
  if (!CLOUD) return;
  const json = JSON.stringify(v), parts = [];
  for (let i = 0; i < json.length; i += 4000) parts.push(json.slice(i, i + 4000));
  parts.forEach((p, i) => CLOUD.setItem(name + "__" + i, p));
  CLOUD.setItem(name + "__n", String(parts.length));
}
function cloudGetMany(names, cb) {
  CLOUD.getItems(names.map(n => n + "__n"), (err, res) => {
    if (err || !res) { cb(null); return; }
    const want = [], cnt = {};
    names.forEach(n => { const c = Number(res[n + "__n"] || 0); cnt[n] = c; for (let i = 0; i < c; i++) want.push(n + "__" + i); });
    if (!want.length) { cb({}); return; }
    CLOUD.getItems(want, (e2, r2) => {
      if (e2 || !r2) { cb(null); return; }
      const out = {};
      names.forEach(n => {
        if (!cnt[n]) return;
        let s = ""; for (let i = 0; i < cnt[n]; i++) s += r2[n + "__" + i] || "";
        try { out[n] = JSON.parse(s); } catch (e) {}
      });
      cb(out);
    });
  });
}
function cloudRestore() {
  const fixed = Array.from(FIXED).map(k => [k, ck(k)]);
  cloudGetMany(fixed.map(x => x[1]), cv => {
    if (!cv) return;
    let changed = false;
    fixed.forEach(x => {
      const k = x[0], n = x[1];
      if (k === "vr.index") return;
      const local = localStorage.getItem(k);
      if (local === null && cv[n] !== undefined) { try { localStorage.setItem(k, JSON.stringify(cv[n])); changed = true; } catch (e) {} }
      else if (local !== null) cloudSchedule(n, () => store.get(k));
    });
    const set = new Set(store.get("vr.index", []).concat(Array.isArray(cv.vr_index) ? cv.vr_index : []));
    const dates = Array.from(set).sort();
    try { localStorage.setItem("vr.index", JSON.stringify(dates)); } catch (e) {}
    cloudSchedule("vr_index", () => store.get("vr.index", []));
    if (!dates.length) { if (changed) rerender(); return; }
    cloudGetMany(dates.map(d => "vr_day_" + d), bv => {
      if (!bv) { if (changed) rerender(); return; }
      dates.forEach(d => {
        const b = bv["vr_day_" + d];
        let push = !b;
        ["done", "sets", "food"].forEach(part => {
          const k = "vr." + part + "." + d, local = localStorage.getItem(k);
          if (local === null && b && b[part] !== undefined) { try { localStorage.setItem(k, JSON.stringify(b[part])); changed = true; } catch (e) {} }
          else if (local !== null && b && b[part] === undefined) push = true;
        });
        if (push) cloudSchedule("vr_day_" + d, () => dayBundle(d));
      });
      if (changed) rerender();
    });
  });
}
function haptic() { try { TG && TG.HapticFeedback && TG.HapticFeedback.impactOccurred("light"); } catch (e) {} }
function initTelegram() {
  const W = window.Telegram && window.Telegram.WebApp;
  if (!W || !W.initData) return;
  TG = W; document.documentElement.classList.add("tg");
  try { TG.ready(); TG.expand(); } catch (e) {}
  try { TG.setHeaderColor("#04060c"); TG.setBackgroundColor("#04060c"); } catch (e) {}
  try { if (TG.isVersionAtLeast && TG.isVersionAtLeast("7.7")) TG.disableVerticalSwipes(); } catch (e) {}
  try { if (TG.isVersionAtLeast && TG.isVersionAtLeast("6.9") && TG.CloudStorage) { CLOUD = TG.CloudStorage; cloudRestore(); } } catch (e) {}
  if (location.hash !== "#app") { try { history.replaceState(null, "", "#app"); } catch (e) {} route(); }
}
if (/tgWebApp/.test(location.hash + location.search)) {
  const sc = document.createElement("script");
  sc.src = "https://telegram.org/js/telegram-web-app.js"; sc.onload = initTelegram;
  document.head.appendChild(sc);
}
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost") && !/claude/.test(location.hostname)) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("./sw.js").catch(() => {}); });
}

/* ---------- программа: даты, этапы, дни ---------- */
const START = parseISO(P.start), WEEKS = P.weeks, END = addDays(START, WEEKS * 7 - 1);
const MAINS = [];
P.days.forEach(d => d.blocks.forEach(b => b.items.forEach(it => { if (it.main && MAINS.indexOf(it.ex) < 0) MAINS.push(it.ex); })));
const SHORTN = { squat: "присед", bench: "жим", "trapbar-dl": "тяга", pullup: "подтягивания", ohp: "жим стоя" };
const TYPES = { gym: "Зал", light: "Лёгкий день", football: "Футбол", rest: "Отдых" };
const TABS = [["today", "Сегодня"], ["week", "Неделя"], ["phases", "Этапы"], ["ex", "Упражнения"], ["tests", "Тесты"], ["diary", "Дневник"], ["food", "Питание"], ["rules", "Правила"]];

const phaseOf = w => P.phases.find(p => w >= p.weeks[0] && w <= p.weeks[1]) || P.phases[P.phases.length - 1];
const dateOf = (w, dow) => addDays(START, (w - 1) * 7 + dow - 1);
function todayInfo() {
  const t = today0(), diff = dayDiff(t, START);
  return { diff, week: Math.floor(diff / 7) + 1, dow: ((t.getDay() + 6) % 7) + 1 };
}
const TI = todayInfo();
const REALWEEK = clamp(TI.week, 1, WEEKS);
const state = { tab: "today", week: REALWEEK, dow: TI.dow, exQ: "", exG: "", lift: MAINS[0] };

/* Чередование А/Б: в недели из P.rotation[it.rot] вместо упражнения идёт его замена (набор Б). Индексы bi/ii не меняются. */
function isSetB(it, week) { return !!(it.alt && P.rotation && P.rotation[it.rot] && P.rotation[it.rot].indexOf(week) >= 0); }
function effItem(it, week) { return isSetB(it, week) ? Object.assign({}, it, { ex: it.alt, start: it.altStart || it.start }) : it; }
function setLabel(day, week) {
  const its = [];
  day.blocks.forEach(b => b.items.forEach(it => { if (it.alt) its.push(it); }));
  if (!its.length) return "";
  const grp = its.some(it => it.rot === "arms") ? "arms" : its[0].rot;
  return P.rotation && P.rotation[grp] && P.rotation[grp].indexOf(week) >= 0 ? "Набор Б" : "Набор А";
}
function visibleBlocks(day, week) {
  const key = phaseOf(week).key, isTest = P.testWeeks.indexOf(week) >= 0 && day.id === "thu", out = [];
  day.blocks.forEach((b, bi) => {
    if (isTest && b.title === "Скорость") return; // по тексту данных: в недели тестов вместо блока «Скорость» тесты
    const items = [];
    b.items.forEach((it, ii) => { if (it.rx && it.rx[key] != null) items.push({ it: effItem(it, week), ii }); });
    if (items.length) out.push({ b, bi, items });
  });
  return out;
}
function dayProgress(day, week, ds) {
  const st = store.get("vr.done." + ds, {});
  let total = 0, done = 0;
  visibleBlocks(day, week).forEach(x => x.items.forEach(y => { total++; if (st[x.bi + "-" + y.ii]) done++; }));
  return { total, done, pct: total ? Math.round(done / total * 100) : 0 };
}

/* ---------- данные дневника ---------- */
const weights = () => store.get("vr.weight", []).slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
function lastWeight() { const w = weights(); return w.length ? num(w[w.length - 1].kg) : NaN; }
const bucketOf = d => Math.floor(dayDiff(parseISO(d), START) / 7);
function weeklyAvg() {
  const m = {};
  weights().forEach(r => { const v = num(r.kg); if (isNaN(v)) return; const b = bucketOf(r.date); (m[b] = m[b] || []).push(v); });
  return Object.keys(m).map(Number).sort((a, b) => a - b).map(b => ({ b, avg: m[b].reduce((s, x) => s + x, 0) / m[b].length, n: m[b].length }));
}
function pace() {
  const a = weeklyAvg();
  if (a.length < 2) return null;
  const p = a[a.length - 2], q = a[a.length - 1];
  return (q.avg - p.avg) / (q.b - p.b);
}
function paceAdvice() {
  const r = pace();
  if (r === null) return { rate: null, text: "Нужны записи веса минимум за две недели, тогда появится совет по темпу." };
  const t = r < 0.2 ? "Добавь 300 ккал" : r > 0.6 ? "Убери часть сладкого" : "Темп отличный";
  return { rate: r, text: t };
}
const e1 = (w, r) => w * (1 + r / 30);
function bestE1(s) {
  const w = num(s && s.w);
  if (!(w > 0)) return NaN;
  let best = NaN;
  (s.reps || []).forEach(r => { const n = num(r); if (n > 0) { const v = e1(w, n); if (isNaN(best) || v > best) best = v; } });
  return best;
}
const setsCount = rx => { const m = /^\s*(\d+)\s*[×x]/.exec(rx || ""); return m ? Math.min(8, parseInt(m[1], 10)) : 4; };
const targetReps = rx => { const m = /[×x]\s*(\d+)(?:\s*[–-]\s*(\d+))?/.exec(rx || ""); return m ? parseInt(m[2] || m[1], 10) : 0; };
function prevSets(exId, ds) {
  const dates = store.get("vr.index", []).filter(d => d < ds).sort().reverse();
  for (let i = 0; i < dates.length; i++) {
    const wk = Math.floor(dayDiff(parseISO(dates[i]), START) / 7) + 1;
    if (wk >= 1 && wk <= WEEKS && phaseOf(wk).key === "d") continue; // разгрузочные веса не сравниваем
    const s = (store.get("vr.sets." + dates[i], {}) || {})[exId];
    if (s && num(s.w) > 0) return s;
  }
  return null;
}
function liftHint(exId, ds, rx, key) {
  if (key !== "b" && key !== "s") return "";
  const prev = prevSets(exId, ds);
  if (!prev) return "";
  const n = setsCount(rx), tgt = targetReps(rx);
  if (!tgt) return "";
  const reps = (prev.reps || []).map(num);
  if (reps.length < n) return "";
  for (let i = 0; i < n; i++) if (!(reps[i] >= tgt)) return "";
  return "Можно +" + ((exId === "squat" || exId === "trapbar-dl") ? "5" : "2,5") + " кг";
}

/* ---------- живой фон: mesh drift ---------- */
function initBg() {
  let cv = $("#bg");
  if (!cv) return;
  const LOOP = 26; // секунд на один цикл
  let gl = null;
  try { gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" }) || cv.getContext("experimental-webgl"); } catch (e) { gl = null; }
  let draw = null, resize;
  const sizeCanvas = () => {
    const k = 0.4;
    cv.width = Math.max(160, Math.ceil(innerWidth * k)); cv.height = Math.max(160, Math.ceil(innerHeight * k));
  };
  if (gl) {
    const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
    const fs = "precision mediump float;uniform vec2 uR;uniform float uT;" +
      "float blob(vec2 p,vec2 c,float r){vec2 d=p-c;return exp(-dot(d,d)/(r*r));}" +
      "float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}" +
      "void main(){vec2 uv=gl_FragCoord.xy/uR;float asp=uR.x/uR.y;vec2 p=vec2(uv.x*asp,uv.y);float a=uT*6.2831853;" +
      "vec3 base=vec3(.0157,.0235,.0471);vec3 c1=vec3(.039,.102,.227);vec3 c2=vec3(.078,.102,.29);vec3 c3=vec3(.106,.231,.541);vec3 c4=vec3(.302,.553,1.);" +
      "vec2 q1=vec2(asp*(.28+.16*sin(a+.6)),.72+.14*cos(a+1.));" +
      "vec2 q2=vec2(asp*(.78+.14*sin(a*2.+2.)),.38+.18*cos(a+3.));" +
      "vec2 q3=vec2(asp*(.5+.22*sin(a+4.)),.12+.12*cos(a*2.+.5));" +
      "vec2 q4=vec2(asp*(.7+.12*sin(a*3.+1.)),.8+.1*cos(a*2.+2.));" +
      "vec3 col=base;" +
      "col=mix(col,c1,clamp(blob(p,q1,.6)*1.05,0.,1.));" +
      "col=mix(col,c2,clamp(blob(p,q2,.55)*.95,0.,1.));" +
      "col=mix(col,c3,clamp(blob(p,q3,.42)*.38,0.,1.));" +
      "float g=pow(max(0.,sin(a*2.+.8)),14.);" +
      "col+=c4*blob(p,q4,.2)*(.03+g*.09);" +
      "col+=(h(gl_FragCoord.xy+uT)-.5)/255.;" +
      "gl_FragColor=vec4(col,1.);}";
    const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return gl.getShaderParameter(x, gl.COMPILE_STATUS) ? x : null; };
    const a = mk(gl.VERTEX_SHADER, vs), b = mk(gl.FRAGMENT_SHADER, fs), pr = gl.createProgram();
    if (a && b) {
      gl.attachShader(pr, a); gl.attachShader(pr, b); gl.linkProgram(pr);
      if (gl.getProgramParameter(pr, gl.LINK_STATUS)) {
        gl.useProgram(pr);
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        const uR = gl.getUniformLocation(pr, "uR"), uT = gl.getUniformLocation(pr, "uT");
        draw = ph => { gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uT, ph); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      }
    }
  }
  if (!draw) {
    if (gl) { const nc = cv.cloneNode(false); cv.parentNode.replaceChild(nc, cv); cv = nc; }
    const c2 = cv.getContext("2d");
    if (!c2) { document.documentElement.classList.add("nobg"); return; }
    draw = ph => {
      const w = cv.width, h = cv.height, a = ph * Math.PI * 2, asp = w / h;
      c2.globalCompositeOperation = "source-over";
      c2.fillStyle = "#04060c"; c2.fillRect(0, 0, w, h);
      const blobs = [
        [.28 + .16 * Math.sin(a + .6), .72 + .14 * Math.cos(a + 1), .62, "10,26,58", .95],
        [.78 + .14 * Math.sin(a * 2 + 2), .38 + .18 * Math.cos(a + 3), .58, "20,26,74", .9],
        [.5 + .22 * Math.sin(a + 4), .12 + .12 * Math.cos(a * 2 + .5), .42, "27,59,138", .38],
        [.7 + .12 * Math.sin(a * 3 + 1), .8 + .1 * Math.cos(a * 2 + 2), .2, "77,141,255", .03 + Math.pow(Math.max(0, Math.sin(a * 2 + .8)), 14) * .09]
      ];
      blobs.forEach(b => {
        const y = (1 - b[1]) * h, r = b[2] * h * 1.1;
        const gr = c2.createRadialGradient(b[0] * h, y, 0, b[0] * h, y, r);
        gr.addColorStop(0, "rgba(" + b[3] + "," + b[4] + ")"); gr.addColorStop(1, "rgba(" + b[3] + ",0)");
        c2.fillStyle = gr; c2.fillRect(0, 0, w, h);
      });
    };
  }
  sizeCanvas();
  let phase = 0.12, last = 0, raf = 0;
  const frame = t => {
    raf = requestAnimationFrame(frame);
    if (t - last < 33) return; // около 30 кадров в секунду
    const dt = last ? Math.min(0.2, (t - last) / 1000) : 0;
    last = t; phase = (phase + dt / LOOP) % 1;
    draw(phase);
  };
  const start = () => { if (!raf && !REDUCED) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
  draw(phase);
  if (!REDUCED) start();
  document.addEventListener("visibilitychange", () => { document.hidden ? stop() : start(); });
  let rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { sizeCanvas(); draw(phase); }, 150); });
  if (cv.addEventListener) cv.addEventListener("webglcontextlost", e => { e.preventDefault(); stop(); document.documentElement.classList.add("nobg"); });
}

/* ---------- 3D-наклон стеклянных карточек ---------- */
function initTilt() {
  if (REDUCED || !matchMedia("(hover:hover) and (pointer:fine)").matches) return;
  let cur = null;
  const reset = el => { if (!el) return; el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); el.style.setProperty("--ty", "0px"); };
  document.addEventListener("pointermove", e => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const el = e.target.closest ? e.target.closest(".tilt") : null;
    if (el !== cur) { reset(cur); cur = el; }
    if (!el) return;
    const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--ry", (px * 12).toFixed(2) + "deg");
    el.style.setProperty("--rx", (-py * 12).toFixed(2) + "deg");
    el.style.setProperty("--ty", "-4px");
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { reset(cur); cur = null; });
}

/* ---------- главная: сцена и телефон ---------- */
function initHeroScroll() {
  const hero = $("#hero");
  if (!hero || REDUCED) return;
  let tick = false;
  const upd = () => { tick = false; const h = hero.offsetHeight || innerHeight; hero.style.setProperty("--hp", clamp(scrollY / (h * 0.85), 0, 1).toFixed(3)); };
  addEventListener("scroll", () => { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
  upd();
}

function firstItems(dayId, n) {
  const d = P.days.find(x => x.id === dayId), out = [];
  d.blocks.forEach(b => b.items.forEach(it => { if (it.rx && it.rx.b != null) out.push(P.ex[it.ex].n); }));
  return out.slice(0, n);
}
const SCREENS = [
  function () {
    const names = firstItems("tue", 6);
    return '<div class="ps-k">Неделя 1 из 13 · ' + esc(P.phases[0].name.replace("Этап 1. ", "")) + '</div><div class="ps-big">Ноги А</div><div class="ps-sub">Присед · 75–90 мин</div>' +
      '<div class="ps-k">Сделано 3 из 17 · 18%</div><div class="ps-bar"><i style="width:18%"></i></div>' +
      names.map((n, i) => '<div class="ps-task' + (i < 3 ? " done" : "") + '"><i class="ps-box"></i><span>' + esc(n) + '</span></div>').join("");
  },
  function () {
    return '<span class="ps-tag">Пример</span><div class="ps-k">Главное упражнение ★</div><div class="ps-ex-name">' + esc(P.ex.squat.n) + '</div><div class="ps-sub">4×8 · старт 70 кг · отдых 2–3 мин</div>' +
      '<div class="ps-big-chk"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5l4 4L18 8"/></svg></div>' +
      '<div class="ps-fields"><b>70</b><b>8</b><b>8</b><b>8</b><b>8</b></div><div class="ps-sub">вес, кг · повторы по подходам</div>' +
      '<div class="ps-card"><b>Примерный максимум</b>≈ 88,5 кг</div><div class="ps-card opt"><b>Подсказка</b>Можно +5 кг</div>';
  },
  function () {
    const cur = phaseOf(REALWEEK);
    return '<div class="ps-k">План на 13 недель</div><div class="ps-big">5 этапов</div><div class="ps-sub">Текущий выделен</div>' +
      P.phases.map(p => '<div class="ps-ph' + (p === cur ? " cur" : "") + '"><i>' + (p.weeks[0] === p.weeks[1] ? "Н" + p.weeks[0] : "Н" + p.weeks[0] + "–" + p.weeks[1]) + '</i><span>' + esc(p.name.replace(/^Этап \d\. /, "")) + '</span></div>').join("");
  },
  function () {
    const pts = [70, 70.3, 70.9, 71.2, 71.8, 72.1, 72.8, 73.2, 73.9, 74.3, 74.6, 75];
    const W = 240, H = 150, x = i => 12 + (W - 24) * i / (pts.length - 1), y = v => H - 14 - (H - 28) * (v - 69) / 7;
    const path = pts.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" ");
    return '<span class="ps-tag">Пример</span><div class="ps-k">Вес</div><div class="ps-big">70 → 75 кг</div><div class="ps-sub">Цель к 7 марта</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto" role="img" aria-label="График веса от 70 до 75 килограммов"><line x1="12" x2="' + (W - 12) + '" y1="' + y(75) + '" y2="' + y(75) + '" stroke="#e8eeff" stroke-opacity=".5" stroke-dasharray="4 4"/><text x="' + (W - 12) + '" y="' + (y(75) - 5) + '" font-size="10" text-anchor="end" fill="#8a9bbf">цель 75</text>' +
      '<path d="' + path + '" fill="none" stroke="#4d8dff" stroke-width="2.6" stroke-linejoin="round"/>' + pts.map((v, i) => '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="2.6" fill="#7cc4ff"/>').join("") + '</svg>' +
      '<div class="ps-card opt" style="margin-top:10px"><b>Темп</b>Темп отличный</div>';
  },
  function () {
    const demo = { cmj: [48, 51], broad: [215, 222], sprint10: [1.95, 1.89], kick: [38, 42], reach: [4, 7] };
    return '<span class="ps-tag">Пример</span><div class="ps-k">Неделя 1 → неделя 13</div><div class="ps-big">Стало лучше</div><div class="ps-sub">Разница с первой неделей</div>' +
      P.tests.map(t => { const d = demo[t.id], df = Math.round((d[1] - d[0]) * 100) / 100, good = t.better === "up" ? df > 0 : df < 0; return '<div class="ps-test"><span>' + esc(t.n) + '</span><b class="' + (good ? "ps-up" : "") + '">' + d[0] + " → " + d[1] + " " + esc(t.unit) + " " + (df > 0 ? "▲" : "▼") + '</b></div>'; }).join("");
  }
];
let activeStep = 0;
function renderPhone(i) {
  const el = $("#phoneScreen");
  if (!el) return;
  el.innerHTML = SCREENS[i]();
  $$("#phoneDots button").forEach((b, k) => b.setAttribute("aria-current", k === i ? "true" : "false"));
  $$("#steps .step").forEach((s, k) => s.classList.toggle("on", k === i));
}
function setupStory() {
  const steps = $$("#steps .step");
  if (REDUCED) {
    steps.forEach((s, i) => { const d = document.createElement("div"); d.className = "glass phone-inline"; d.innerHTML = SCREENS[i](); s.appendChild(d); s.classList.add("on"); });
    return;
  }
  const dots = $("#phoneDots");
  dots.innerHTML = steps.map((s, i) => '<button type="button" aria-label="Экран ' + (i + 1) + '"></button>').join("");
  dots.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; steps[Array.prototype.indexOf.call(dots.children, b)].scrollIntoView({ behavior: "smooth", block: "center" }); });
  renderPhone(0);
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => { es.forEach(en => { if (en.isIntersecting) { const i = Number(en.target.dataset.screen); if (i !== activeStep) { activeStep = i; renderPhone(i); } } }); },
      { rootMargin: matchMedia("(max-width:820px)").matches ? "-62% 0px -26% 0px" : "-45% 0px -45% 0px" });
    steps.forEach(s => io.observe(s));
  } else steps.forEach(s => s.classList.add("on"));
}

/* ---------- Lottie-галочка ---------- */
const CHECK_FALLBACK = {"v":"5.7.0","fr":60,"ip":0,"op":30,"w":60,"h":60,"nm":"check","ddd":0,"assets":[],"layers":[{"ddd":0,"ind":1,"ty":4,"nm":"check","sr":1,"ks":{"o":{"a":0,"k":100},"r":{"a":0,"k":0},"p":{"a":0,"k":[30,30,0]},"a":{"a":0,"k":[30,30,0]},"s":{"a":0,"k":[100,100,100]}},"ao":0,"shapes":[{"ty":"gr","it":[{"ty":"sh","ks":{"a":0,"k":{"i":[[0,0],[0,0],[0,0]],"o":[[0,0],[0,0],[0,0]],"v":[[17.5,31],[26,39.5],[43,22]],"c":false}},"nm":"Check","hd":false},{"ty":"st","c":{"a":0,"k":[1,1,1,1]},"o":{"a":0,"k":100},"w":{"a":0,"k":5},"lc":2,"lj":2,"ml":4,"bm":0,"nm":"Stroke"},{"ty":"tm","s":{"a":0,"k":0},"e":{"a":1,"k":[{"t":12,"s":[0],"i":{"x":[0.4],"y":[1]},"o":{"x":[0.3],"y":[0]}},{"t":28,"s":[100]}]},"o":{"a":0,"k":0},"m":1,"nm":"Trim"},{"ty":"tr","p":{"a":0,"k":[0,0]},"a":{"a":0,"k":[0,0]},"s":{"a":0,"k":[100,100]},"r":{"a":0,"k":0},"o":{"a":0,"k":100},"sk":{"a":0,"k":0},"sa":{"a":0,"k":0},"nm":"Transform"}],"nm":"check","np":3,"cix":2,"bm":0,"ix":1,"mn":"ADBE Vector Group","hd":false}],"ip":0,"op":30,"st":0,"bm":0},{"ddd":0,"ind":2,"ty":4,"nm":"disc","sr":1,"ks":{"o":{"a":0,"k":100},"r":{"a":0,"k":0},"p":{"a":0,"k":[30,30,0]},"a":{"a":0,"k":[30,30,0]},"s":{"a":1,"k":[{"t":0,"s":[0,0,100],"i":{"x":[0.4,0.4,0.4],"y":[1,1,1]},"o":{"x":[0.3,0.3,0.3],"y":[0,0,0]}},{"t":12,"s":[108,108,100],"i":{"x":[0.4,0.4,0.4],"y":[1,1,1]},"o":{"x":[0.3,0.3,0.3],"y":[0,0,0]}},{"t":17,"s":[100,100,100]}]}},"ao":0,"shapes":[{"ty":"gr","it":[{"ty":"el","d":1,"s":{"a":0,"k":[48,48]},"p":{"a":0,"k":[30,30]},"nm":"Ellipse"},{"ty":"fl","c":{"a":0,"k":[0.302,0.553,1,1]},"o":{"a":0,"k":100},"r":1,"bm":0,"nm":"Fill"},{"ty":"tr","p":{"a":0,"k":[0,0]},"a":{"a":0,"k":[0,0]},"s":{"a":0,"k":[100,100]},"r":{"a":0,"k":0},"o":{"a":0,"k":100},"sk":{"a":0,"k":0},"sa":{"a":0,"k":0},"nm":"Transform"}],"nm":"disc","np":2,"cix":2,"bm":0,"ix":1,"mn":"ADBE Vector Group","hd":false}],"ip":0,"op":30,"st":0,"bm":0},{"ddd":0,"ind":3,"ty":4,"nm":"ring","sr":1,"ks":{"o":{"a":0,"k":100},"r":{"a":0,"k":0},"p":{"a":0,"k":[30,30,0]},"a":{"a":0,"k":[30,30,0]},"s":{"a":0,"k":[100,100,100]}},"ao":0,"shapes":[{"ty":"gr","it":[{"ty":"el","d":1,"s":{"a":0,"k":[50,50]},"p":{"a":0,"k":[30,30]},"nm":"Ellipse"},{"ty":"st","c":{"a":0,"k":[0.486,0.769,1,1]},"o":{"a":0,"k":100},"w":{"a":0,"k":3},"lc":2,"lj":2,"ml":4,"bm":0,"nm":"Stroke"},{"ty":"tm","s":{"a":0,"k":0},"e":{"a":1,"k":[{"t":0,"s":[0],"i":{"x":[0.4],"y":[1]},"o":{"x":[0.3],"y":[0]}},{"t":12,"s":[100]}]},"o":{"a":0,"k":0},"m":1,"nm":"Trim"},{"ty":"tr","p":{"a":0,"k":[0,0]},"a":{"a":0,"k":[0,0]},"s":{"a":0,"k":[100,100]},"r":{"a":0,"k":0},"o":{"a":0,"k":100},"sk":{"a":0,"k":0},"sa":{"a":0,"k":0},"nm":"Transform"}],"nm":"ring","np":3,"cix":2,"bm":0,"ix":1,"mn":"ADBE Vector Group","hd":false}],"ip":0,"op":30,"st":0,"bm":0}],"markers":[]};
let CHECK_DATA = null, animList = [];
function loadCheck(cb) {
  if (CHECK_DATA) { cb(CHECK_DATA); return; }
  const use = d => { CHECK_DATA = d; cb(d); };
  if (/^https?:/.test(location.protocol) && window.fetch) {
    fetch("anim/check.json").then(r => { if (!r.ok) throw new Error("x"); return r.json(); }).then(use).catch(() => use(CHECK_FALLBACK));
  } else use(CHECK_FALLBACK);
}
function mountChecks() {
  animList.forEach(a => { try { a.destroy(); } catch (e) {} });
  animList = [];
  const btns = $$("#view .chk");
  if (!btns.length) return;
  if (!window.lottie) { document.documentElement.classList.add("nolottie"); return; }
  loadCheck(data => {
    btns.forEach(btn => {
      if (!btn.isConnected) return;
      try {
        const a = window.lottie.loadAnimation({ container: $(".chk-anim", btn), renderer: "svg", loop: false, autoplay: false, animationData: JSON.parse(JSON.stringify(data)) });
        btn._a = a; animList.push(a);
        const on = btn.getAttribute("aria-checked") === "true";
        const init = () => a.goToAndStop(on ? 29 : 0, true);
        if (a.isLoaded) init(); else a.addEventListener("DOMLoaded", init);
      } catch (e) { document.documentElement.classList.add("nolottie"); }
    });
  });
}
function setChk(btn, on, animate) {
  btn.setAttribute("aria-checked", on ? "true" : "false");
  const row = btn.closest(".exr"); if (row) row.classList.toggle("done", on);
  const a = btn._a; if (!a) return;
  try { if (!animate || REDUCED) a.goToAndStop(on ? 29 : 0, true); else a.playSegments(on ? [0, 29] : [29, 0], true); } catch (e) {}
}

/* ---------- вкладка «Сегодня» ---------- */
function weekNavHtml() {
  const a = dateOf(state.week, 1), b = dateOf(state.week, 7);
  return '<div class="weeknav"><button class="btn btn-ghost nav" type="button" data-wk="-1" aria-label="Предыдущая неделя"' + (state.week <= 1 ? " disabled" : "") + '>‹</button>' +
    '<div class="wk">Неделя ' + state.week + ' из ' + WEEKS + '<small>' + fmtRange(a, b) + (state.week === REALWEEK && TI.diff >= 0 && TI.week <= WEEKS ? " · сейчас" : "") + '</small></div>' +
    '<button class="btn btn-ghost nav" type="button" data-wk="1" aria-label="Следующая неделя"' + (state.week >= WEEKS ? " disabled" : "") + '>›</button></div>';
}
function summaryHtml() {
  const ph = phaseOf(state.week), lw = lastWeight(), left = dayDiff(END, today0());
  const goal = P.athlete.weightGoal;
  return '<div class="cards">' +
    '<div class="glass card tilt"><div class="card-k">Неделя</div><div class="card-v">' + state.week + ' из ' + WEEKS + '</div><div class="card-s">' + esc(ph.name) + '</div></div>' +
    '<div class="glass card tilt"><div class="card-k">До ' + fmtLong(END) + '</div><div class="card-v">' + (left > 0 ? left + " " + plural(left, "день", "дня", "дней") : left === 0 ? "сегодня" : "завершена") + '</div><div class="card-s">' + esc(ph.dates) + '</div></div>' +
    '<div class="glass card tilt"><div class="card-k">Последний вес</div><div class="card-v">' + (isNaN(lw) ? "—" : fmtN(lw) + " кг") + '</div><div class="card-s">старт ' + P.athlete.weightStart + ' кг</div></div>' +
    '<div class="glass card tilt"><div class="card-k">Цель</div><div class="card-v">' + goal + ' кг</div><div class="card-s">' + (isNaN(lw) ? "запиши первый вес" : lw >= goal ? "цель достигнута" : "осталось " + fmtN(goal - lw) + " кг") + '</div></div></div>';
}
function dayChipsHtml() {
  return '<div class="chips" role="group" aria-label="День недели">' + P.days.map(d => {
    const dt = dateOf(state.week, d.dow), isT = iso(dt) === iso(today0());
    return '<button type="button" class="chip' + (isT ? " today" : "") + '" data-dow="' + d.dow + '" aria-pressed="' + (d.dow === state.dow) + '">' + DOWS[d.dow - 1].toUpperCase() + '<small>' + dt.getDate() + '</small></button>';
  }).join("") + '</div>';
}
function progHtml(p) {
  const full = p.total > 0 && p.done === p.total;
  return '<div class="glass prog' + (full ? " full" : "") + '" id="prog"><div class="prog-top"><span id="progTxt">Сделано ' + p.done + ' из ' + p.total + ' · ' + p.pct + '%</span><span class="prog-done" id="progDone"' + (full ? "" : " hidden") + '>Тренировка сделана</span></div>' +
    '<div class="prog-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p.pct + '" aria-label="Выполнение тренировки"><i class="prog-fill" style="width:' + p.pct + '%"></i><b class="prog-shim" style="left:' + p.pct + '%"></b></div></div>';
}
/* Видео техники: ролик YouTube грузится только по нажатию, ссылка на другой сайт открывается в новой вкладке. */
const VIDS = window.VIDEOS || {};
function vidHtml(id) {
  const v = VIDS[id];
  if (!v) return "";
  const lang = v.lang === "en" ? " · на английском" : "";
  const src = esc((v.ch || "") + lang);
  if (v.type === "link") {
    return '<div class="vid"><a class="vid-btn" href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer">▶ Видео техники<small>' + src + ' · откроется на сайте</small></a></div>';
  }
  return '<div class="vid" data-vidbox="' + esc(id) + '"><button type="button" class="vid-btn" data-vid="' + esc(id) + '">▶ Видео техники<small>' + src + '</small></button></div>';
}
function vidPlay(box, id) {
  const v = VIDS[id];
  if (!navigator.onLine) { box.insertAdjacentHTML("beforeend", '<p class="vid-off">Видео откроется, когда будет интернет.</p>'); return; }
  const q = "?rel=0&playsinline=1&autoplay=1" + (v.start ? "&start=" + Number(v.start) : "");
  box.innerHTML = '<div class="vid-frame"><iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(v.id) + q + '" title="' + esc(v.t || "Видео техники") + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>' +
    '<a class="vid-src" href="https://www.youtube.com/watch?v=' + encodeURIComponent(v.id) + (v.start ? "&t=" + Number(v.start) + "s" : "") + '" target="_blank" rel="noopener noreferrer">' + esc(v.t || "Открыть на YouTube") + ' · ' + esc(v.ch || "YouTube") + '</a>';
}
function exMoreHtml(ex, id) {
  return vidHtml(id) + '<h4>Как делать</h4><ol>' + ex.how.map(s => '<li>' + esc(s) + '</li>').join("") + '</ol>' +
    '<h4>Главное</h4><p>' + esc(ex.tip) + '</p>' +
    '<h4>Частые ошибки</h4><ul>' + ex.err.map(s => '<li>' + esc(s) + '</li>').join("") + '</ul>' +
    '<h4>Чем заменить</h4><p>' + esc(ex.swap) + '</p>' +
    '<h4>Зачем вратарю</h4><p>' + esc(ex.why) + '</p>';
}
function exRowHtml(bi, ii, it, key, ds, done, sets) {
  const ex = P.ex[it.ex], k = bi + "-" + ii, on = !!done[k], rx = it.rx[key];
  let h = '<li class="exr' + (on ? " done" : "") + '" data-k="' + k + '"><div class="exr-head">' +
    '<button type="button" class="chk" role="checkbox" aria-checked="' + on + '" aria-label="Сделано: ' + esc(ex.n) + '" data-chk="' + k + '"><span class="chk-box"><span class="chk-anim"></span>' +
    '<svg class="chk-fb" viewBox="0 0 32 32" aria-hidden="true"><path d="M9 16.5l5 5 9-10"/></svg></span></button>' +
    '<div class="exr-main"><button type="button" class="exr-name" aria-expanded="false" data-more="' + k + '">' + esc(ex.n) + (it.main ? '<span class="star" aria-label="главное упражнение">★</span>' : "") + '</button>' +
    '<div class="meta"><span class="rx">' + esc(rx) + '</span>' + (it.start ? '<span>старт: ' + esc(it.start) + '</span>' : "") + (it.rest ? '<span>отдых: ' + esc(it.rest) + '</span>' : "") + '</div></div></div>';
  if (it.main) {
    const s = (sets && sets[it.ex]) || {}, n = setsCount(rx), reps = s.reps || [];
    const b = bestE1(s), hint = liftHint(it.ex, ds, rx, key);
    h += '<div class="sets" data-ex="' + it.ex + '"><div class="sets-row"><label class="f w"><span>вес, кг</span><input type="text" inputmode="decimal" data-sw="' + it.ex + '" value="' + esc(s.w == null ? "" : s.w) + '" autocomplete="off"></label>' +
      '<div><div class="small muted" style="margin-bottom:4px">повторы по подходам</div><div class="reps">' +
      Array.apply(null, Array(n)).map((_, i) => '<input type="text" inputmode="numeric" data-sr="' + it.ex + '" data-i="' + i + '" aria-label="Повторы, подход ' + (i + 1) + '" value="' + esc(reps[i] == null ? "" : reps[i]) + '" autocomplete="off">').join("") + '</div></div></div>' +
      '<div class="e1" data-e1="' + it.ex + '">' + (isNaN(b) ? "Примерный максимум появится, когда запишешь вес и повторы" : "Примерный максимум: ≈ " + fmtN(round5(b)) + " кг") + '</div>' +
      (hint ? '<div class="hint">' + hint + '</div>' : "") + '</div>';
  }
  h += '<div class="exr-more" hidden data-moreof="' + k + '">' + exMoreHtml(ex, it.ex) + '</div></li>';
  return h;
}
function testsBlockHtml(week) {
  const T = (store.get("vr.tests", {}) || {})[week] || {};
  return '<section class="glass blk" aria-label="Тесты недели"><h3>Тесты недели</h3><p class="small muted" style="margin-bottom:10px">Результаты сохраняются в общую таблицу во вкладке «Тесты».</p><div class="grid3">' +
    P.tests.map(t => '<label class="f"><span>' + esc(t.n) + ', ' + esc(t.unit) + '</span><input type="text" inputmode="decimal" data-test="' + t.id + '" data-week="' + week + '" value="' + esc(T[t.id] == null ? "" : T[t.id]) + '" autocomplete="off"></label>').join("") + '</div></section>';
}
function summaryFormHtml(day, ds, week) {
  const e = store.get("vr.log", []).find(r => r.date === ds) || {};
  return '<form class="glass form" id="sumForm" data-date="' + ds + '"><h3>Итог тренировки</h3><div class="grid2">' +
    '<label class="f"><span>Сон, ч</span><input type="text" inputmode="decimal" name="sleep" value="' + esc(e.sleep == null ? "" : e.sleep) + '" autocomplete="off"></label>' +
    '<label class="f"><span>Боль, 0–10</span><input type="number" min="0" max="10" step="1" name="pain" value="' + esc(e.pain == null ? "" : e.pain) + '"></label></div>' +
    '<div><div class="small muted" style="margin-bottom:4px">Самочувствие: 1 — разбит, 5 — отлично</div><div class="radios" role="radiogroup" aria-label="Самочувствие">' +
    [1, 2, 3, 4, 5].map(n => '<label><input type="radio" name="feel" value="' + n + '"' + (String(e.feel) === String(n) ? " checked" : "") + '><span>' + n + '</span></label>').join("") + '</div></div>' +
    '<label class="f"><span>Где болит (словами)</span><input type="text" name="where" placeholder="например: колено правое" value="' + esc(e.where || "") + '" autocomplete="off"></label>' +
    '<label class="f"><span>Заметка</span><textarea name="note">' + esc(e.note || "") + '</textarea></label>' +
    '<div class="row"><button class="btn btn-primary" type="submit">Записать в дневник</button><span class="msg" id="sumMsg"></span></div></form>';
}
function footballFormHtml(ds) {
  return '<form class="glass form" id="footForm"><h3>Футбол: запись</h3><div class="grid2"><label class="f"><span>Дата</span><input type="date" name="date" value="' + ds + '" required></label>' +
    '<label class="f"><span>Что было</span><select name="kind"><option value="Тренировка">Тренировка</option><option value="Матч">Матч</option></select></label></div>' +
    '<label class="f"><span>Как сыграл, что заметил</span><textarea name="note"></textarea></label><div class="row"><button class="btn btn-primary" type="submit">Сохранить</button><span class="msg" id="footMsg"></span></div></form>';
}
function renderToday() {
  const week = state.week, day = P.days[state.dow - 1], ph = phaseOf(week), key = ph.key, date = dateOf(week, state.dow), ds = iso(date);
  let h = "";
  if (TI.diff < 0) h += '<div class="banner"><span>Старт ' + fmtLong(START) + '</span><span class="small">Пока показана неделя 1</span></div>';
  if (TI.week > WEEKS) h += '<div class="banner ok"><span>Программа завершена</span><button type="button" class="btn btn-primary btn-sm" data-go="tests">Перейти к тестам</button></div>';
  h += summaryHtml() + weekNavHtml() + dayChipsHtml();
  h += '<div class="day-h"><h3>' + esc(day.name) + '</h3><div class="row"><span class="badge">' + esc(TYPES[day.type] || day.type) + '</span><span class="badge">' + esc(day.time) + '</span><span class="badge">' + fmtLong(date) + '</span>' + (setLabel(day, week) ? '<span class="badge">' + setLabel(day, week) + '</span>' : "") + '</div></div>';
  h += '<div class="glass note">' + esc(day.note) + '</div>';
  const vb = visibleBlocks(day, week), pr = dayProgress(day, week, ds), done = store.get("vr.done." + ds, {}), sets = store.get("vr.sets." + ds, {});
  if (P.testWeeks.indexOf(week) >= 0 && day.id === "thu") h += testsBlockHtml(week);
  if (pr.total) h += progHtml(pr);
  vb.forEach(x => {
    h += '<section class="glass blk"><h3>' + esc(x.b.title) + '</h3><ul class="ex-list">' + x.items.map(y => exRowHtml(x.bi, y.ii, y.it, key, ds, done, sets)).join("") + '</ul></section>';
  });
  if (day.type === "football") h += footballFormHtml(ds);
  if (day.type === "rest") h += '<div class="glass note">Вечером взвесь продукты на неделю, запиши вес и загляни в дневник.<div class="row" style="margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" data-go="diary">Открыть дневник</button><button class="btn btn-ghost btn-sm" type="button" data-go="food">Питание</button></div></div>';
  if (day.type === "gym" || day.type === "light") h += summaryFormHtml(day, ds, week);
  return h;
}
function updateProgress() {
  const el = $("#prog"); if (!el) return;
  const day = P.days[state.dow - 1], ds = iso(dateOf(state.week, state.dow)), p = dayProgress(day, state.week, ds);
  $("#progTxt").textContent = "Сделано " + p.done + " из " + p.total + " · " + p.pct + "%";
  $(".prog-fill", el).style.width = p.pct + "%"; $(".prog-shim", el).style.left = p.pct + "%";
  $(".prog-track", el).setAttribute("aria-valuenow", p.pct);
  const full = p.total > 0 && p.done === p.total, was = el.classList.contains("full");
  el.classList.toggle("full", full); $("#progDone").hidden = !full;
  if (full && !was) say("Тренировка сделана");
}

/* ---------- вкладка «Неделя» ---------- */
function renderWeek() {
  const week = state.week;
  let h = '<h2 class="sec-h">Неделя ' + week + '</h2>' + '<p class="muted">' + esc(phaseOf(week).name) + '</p>' + weekNavHtml() + '<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">';
  P.days.forEach(d => {
    const dt = dateOf(week, d.dow), ds = iso(dt), pr = dayProgress(d, week, ds), isT = ds === iso(today0());
    h += '<button type="button" class="glass tilt wd' + (isT ? " is-today" : "") + '" data-wd="' + d.dow + '"><span class="card-k">' + DOWS[d.dow - 1].toUpperCase() + ' · ' + fmtLong(dt) + (isT ? " · сегодня" : "") + '</span><b>' + esc(d.name) + '</b>' +
      '<span class="small muted">' + esc(d.short) + ' · ' + esc(d.time) + ' · ' + esc(TYPES[d.type] || d.type) + '</span>' +
      (pr.total ? '<span class="small">Выполнено ' + pr.pct + '%</span><span class="pct"><i style="width:' + pr.pct + '%"></i></span>' : '<span class="small muted">Без отметок</span>') + '</button>';
  });
  return h + '</div>';
}

/* ---------- вкладка «Этапы» ---------- */
function renderPhases() {
  const cur = phaseOf(REALWEEK);
  return '<h2 class="sec-h">Пять этапов</h2><p class="muted">Текущий этап подсвечен.</p><ol class="timeline">' + P.phases.map((p, i) => {
    const st = store.get("vr.crit." + p.id, {});
    return '<li class="glass ph tilt' + (p === cur ? " cur" : "") + '"><div class="ph-top"><h3>' + esc(p.name) + '</h3><span class="badge">' + (p.weeks[0] === p.weeks[1] ? "Неделя " + p.weeks[0] : "Недели " + p.weeks[0] + "–" + p.weeks[1]) + ' · ' + esc(p.dates) + '</span></div><dl>' +
      [["Цель", p.goal], ["Нагрузка", p.effort], ["Главные упражнения", p.main], ["Прыжки", p.jumps], ["Прогрессия", p.progress], ["Питание", p.food]].map(r => '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>').join("") +
      '</dl><h4>Чек-лист этапа</h4>' + p.next.map((t, j) => '<label class="cb"><input type="checkbox" data-crit="' + p.id + '" data-i="' + j + '"' + (st[j] ? " checked" : "") + '><span>' + esc(t) + '</span></label>').join("") + '</li>';
  }).join("") + '</ol>';
}

/* ---------- вкладка «Упражнения» ---------- */
const exDays = {};
P.days.forEach(d => d.blocks.forEach(b => b.items.forEach(it => [it.ex, it.alt].forEach(id => { if (!id) return; (exDays[id] = exDays[id] || []); if (exDays[id].indexOf(d.short) < 0) exDays[id].push(d.short); }))));
function exListHtml() {
  const q = state.exQ.trim().toLowerCase(), g = state.exG;
  const ids = Object.keys(P.ex).filter(id => { const e = P.ex[id]; return (!g || e.g === g) && (!q || (e.n + " " + e.swap + " " + e.why + " " + e.tip).toLowerCase().indexOf(q) >= 0); });
  if (!ids.length) return '<div class="glass note">Ничего не найдено.</div>';
  return '<div class="ex-grid">' + ids.map(id => {
    const e = P.ex[id], isMain = MAINS.indexOf(id) >= 0;
    return '<details class="glass ex-card"><summary><span>' + esc(e.n) + (isMain ? ' <span style="color:var(--warn)" aria-label="главное">★</span>' : "") + '</span><small>' + esc(P.groups[e.g] || "") + '</small></summary><div class="ex-body">' + vidHtml(id) +
      '<h4>Как делать</h4><ol>' + e.how.map(s => '<li>' + esc(s) + '</li>').join("") + '</ol><h4>Главное</h4><p>' + esc(e.tip) + '</p><h4>Частые ошибки</h4><ul>' + e.err.map(s => '<li>' + esc(s) + '</li>').join("") + '</ul>' +
      '<h4>Чем заменить</h4><p>' + esc(e.swap) + '</p><h4>Зачем вратарю</h4><p>' + esc(e.why) + '</p><h4>Где в программе</h4><p>' + (exDays[id] ? esc(exDays[id].join(", ")) : "Пока не стоит ни в одном дне") + '</p></div></details>';
  }).join("") + '</div>';
}
function renderEx() {
  return '<h2 class="sec-h">Упражнения</h2><label class="f"><span class="sr">Поиск</span><input type="search" id="exSearch" placeholder="Поиск по названию" value="' + esc(state.exQ) + '" autocomplete="off"></label>' +
    '<div class="chips" role="group" aria-label="Группа упражнений"><button type="button" class="chip" data-g="" aria-pressed="' + !state.exG + '">Все</button>' +
    Object.keys(P.groups).map(g => '<button type="button" class="chip" data-g="' + g + '" aria-pressed="' + (state.exG === g) + '">' + esc(P.groups[g]) + '</button>').join("") + '</div><div id="exList">' + exListHtml() + '</div>';
}

/* ---------- вкладка «Тесты» ---------- */
function diffHtml(t, wk, T) {
  if (wk === P.testWeeks[0]) return "";
  const a = num((T[P.testWeeks[0]] || {})[t.id]), b = num((T[wk] || {})[t.id]);
  if (isNaN(a) || isNaN(b)) return "";
  const d = Math.round((b - a) * 100) / 100;
  if (d === 0) return '<span class="muted">без изменений</span>';
  const good = t.better === "up" ? d > 0 : d < 0;
  return '<span class="' + (good ? "up" : "down") + '">' + (d > 0 ? "▲ +" : "▼ −") + String(Math.abs(d)).replace(".", ",") + " " + esc(t.unit) + '</span>';
}
function renderTests() {
  const T = store.get("vr.tests", {});
  return '<h2 class="sec-h">Тесты</h2><p class="muted">Недели ' + P.testWeeks.join(", ") + '. Стрелка показывает разницу с неделей 1: синий — лучше, жёлтый — хуже.</p>' +
    '<div class="glass tablewrap"><table><thead><tr><th scope="col">Неделя</th>' + P.tests.map(t => '<th scope="col">' + esc(t.n) + ', ' + esc(t.unit) + '</th>').join("") + '</tr></thead><tbody>' +
    P.testWeeks.map(w => '<tr><th scope="row">Неделя ' + w + '<br><span class="muted small">' + fmtRange(dateOf(w, 1), dateOf(w, 7)) + '</span></th>' +
      P.tests.map(t => '<td><input class="tbl-inp" type="text" inputmode="decimal" data-test="' + t.id + '" data-week="' + w + '" aria-label="' + esc(t.n) + ', неделя ' + w + '" value="' + esc(((T[w] || {})[t.id]) == null ? "" : (T[w] || {})[t.id]) + '" autocomplete="off"><div class="small" data-diff="' + w + "-" + t.id + '">' + diffHtml(t, w, T) + '</div></td>').join("") + '</tr>').join("") + '</tbody></table></div>' +
    '<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">' + P.tests.map(t => '<div class="glass card tilt"><h3 style="font-size:1.1rem">' + esc(t.n) + '</h3><div class="card-s" style="margin:6px 0"><b>Как делать.</b> ' + esc(t.how) + '</div><div class="card-s"><b>Ориентир.</b> ' + esc(t.target) + '</div></div>').join("") + '</div>';
}
function updateDiffs() {
  const T = store.get("vr.tests", {});
  P.testWeeks.forEach(w => P.tests.forEach(t => { const el = $('[data-diff="' + w + "-" + t.id + '"]'); if (el) el.innerHTML = diffHtml(t, w, T); }));
}

/* ---------- графики ---------- */
function chartSvg(o) {
  const W = 640, H = 250, L = 44, R = 14, T = 14, B = 30;
  const sx = x => L + (W - L - R) * (o.xMax === o.xMin ? 0.5 : (x - o.xMin) / (o.xMax - o.xMin));
  const sy = y => T + (H - T - B) * (1 - (y - o.yMin) / (o.yMax - o.yMin));
  let g = "";
  o.yTicks.forEach(v => { g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + sy(v).toFixed(1) + '" y2="' + sy(v).toFixed(1) + '" stroke="rgba(124,196,255,.14)"/><text x="' + (L - 6) + '" y="' + (sy(v) + 4).toFixed(1) + '" text-anchor="end">' + o.yFmt(v) + '</text>'; });
  o.xTicks.forEach(t => { g += '<text x="' + sx(t[0]).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(t[1]) + '</text>'; });
  o.series.forEach(s => {
    if (!s.pts.length) return;
    const d = s.pts.map((p, i) => (i ? "L" : "M") + sx(p[0]).toFixed(1) + " " + sy(p[1]).toFixed(1)).join(" ");
    g += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + (s.w || 2) + '"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : "") + ' stroke-linejoin="round" stroke-linecap="round"/>';
    if (s.dots) s.pts.forEach(p => { g += '<circle cx="' + sx(p[0]).toFixed(1) + '" cy="' + sy(p[1]).toFixed(1) + '" r="3.6" fill="' + s.color + '" stroke="#04060c" stroke-width="1.5"/>'; });
    if (s.label) { const p = s.pts[s.pts.length - 1]; g += '<text x="' + (W - R) + '" y="' + (sy(p[1]) - 6).toFixed(1) + '" text-anchor="end" style="fill:' + s.color + '">' + esc(s.label) + '</text>'; }
  });
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.aria) + '">' + g + '</svg>';
}
function dateTicks(x0, x1) {
  const out = [], n = 4;
  for (let i = 0; i <= n; i++) { const t = x0 + (x1 - x0) * i / n, d = new Date(t); out.push([t, d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3)]); }
  return out;
}
function weightChartHtml() {
  const w = weights().filter(r => !isNaN(num(r.kg)));
  if (!w.length) return '<p class="muted">Добавь первый вес, и здесь появится график.</p>';
  const goal = P.athlete.weightGoal, vals = w.map(r => num(r.kg));
  const t = r => parseISO(r.date).getTime();
  let x0 = t(w[0]), x1 = t(w[w.length - 1]);
  if (x1 - x0 < 14 * 864e5) x1 = x0 + 14 * 864e5;
  const yMin = Math.floor(Math.min.apply(null, vals.concat(P.athlete.weightStart)) - 1), yMax = Math.ceil(Math.max.apply(null, vals.concat(goal)) + 1);
  const yT = []; for (let v = yMin; v <= yMax; v += (yMax - yMin > 8 ? 2 : 1)) yT.push(v);
  const avg = weeklyAvg().map(a => { const mid = START.getTime() + (a.b * 7 + 3) * 864e5; return [clamp(mid, x0, x1), a.avg]; });
  return chartSvg({ aria: "График веса: точки измерений, среднее за неделю и линия цели " + goal + " кг", xMin: x0, xMax: x1, yMin, yMax, yTicks: yT, yFmt: v => v, xTicks: dateTicks(x0, x1),
    series: [{ pts: [[x0, goal], [x1, goal]], color: "#e8eeff", w: 1.5, dash: "5 5", label: "цель " + goal }, { pts: avg, color: "#4d8dff", w: 3 }, { pts: w.map(r => [t(r), num(r.kg)]), color: "#7cc4ff", w: 1.2, dots: true }] }) +
    '<p class="small muted" style="margin-top:6px"><span style="color:var(--glow)">●</span> измерения · <span style="color:var(--accent)">━</span> среднее за неделю · пунктир — цель ' + goal + ' кг</p>';
}
function liftChartHtml(exId) {
  const pts = [];
  store.get("vr.index", []).slice().sort().forEach(d => { const s = (store.get("vr.sets." + d, {}) || {})[exId], b = bestE1(s); if (!isNaN(b)) pts.push([parseISO(d).getTime(), round5(b)]); });
  if (!pts.length) return '<p class="muted">Нет записей. Вес и повторы вводятся во вкладке «Сегодня», в главных упражнениях.</p>';
  let x0 = pts[0][0], x1 = pts[pts.length - 1][0];
  if (x1 - x0 < 14 * 864e5) x1 = x0 + 14 * 864e5;
  const ys = pts.map(p => p[1]), yMin = Math.floor(Math.min.apply(null, ys) / 5) * 5 - 5, yMax = Math.ceil(Math.max.apply(null, ys) / 5) * 5 + 5;
  const step = Math.max(5, Math.ceil((yMax - yMin) / 5 / 5) * 5), yT = []; for (let v = yMin; v <= yMax; v += step) yT.push(v);
  return chartSvg({ aria: "Примерный максимум: " + P.ex[exId].n, xMin: x0, xMax: x1, yMin, yMax, yTicks: yT, yFmt: v => v, xTicks: dateTicks(x0, x1), series: [{ pts, color: "#7cc4ff", w: 3, dots: true }] }) +
    '<p class="small muted" style="margin-top:6px">Примерный максимум по лучшему подходу: вес × (1 + повторы / 30).</p>';
}

/* ---------- вкладка «Дневник» ---------- */
function trainRows() {
  const log = store.get("vr.log", []), dates = {};
  log.forEach(r => { dates[r.date] = true; });
  store.get("vr.index", []).forEach(d => { const s = store.get("vr.sets." + d, {}) || {}; if (MAINS.some(id => s[id] && (num(s[id].w) > 0 || (s[id].reps || []).some(r => num(r) > 0)))) dates[d] = true; });
  return Object.keys(dates).sort().map(d => {
    const e = log.find(r => r.date === d) || {}, s = store.get("vr.sets." + d, {}) || {};
    let dayName = e.dayName || "";
    if (!dayName) { const df = dayDiff(parseISO(d), START); if (df >= 0 && df < WEEKS * 7) dayName = P.days[df % 7].name; }
    const ex = MAINS.filter(id => s[id] && (num(s[id].w) > 0 || (s[id].reps || []).some(r => num(r) > 0))).map(id => {
      const w = num(s[id].w), reps = (s[id].reps || []).filter(r => num(r) > 0).join(",");
      return SHORTN[id] + " " + (w > 0 ? fmtW(w) : "") + "×" + reps;
    }).join("; ");
    const pain = e.pain === "" || e.pain == null ? "" : (e.where ? e.where + " " : "") + e.pain;
    return { date: d, day: dayName, ex, sleep: e.sleep == null ? "" : e.sleep, feel: e.feel == null ? "" : e.feel, pain, note: e.note || "", rawPain: e.pain };
  });
}
const cell = v => String(v == null ? "" : v).replace(/\|/g, "/").replace(/\r?\n/g, " ").trim();
function mdAll() {
  const avgMap = {}; weeklyAvg().forEach(a => { avgMap[a.b] = a.avg; });
  let o = "## Вес (утром натощак, 3 раза в неделю)\n\n| Дата | Вес, кг | Среднее за неделю |\n|---|---|---|\n";
  const w = weights();
  o += w.length ? w.map(r => "| " + fmtD(parseISO(r.date)) + " | " + cell(String(r.kg).replace(",", ".")) + " | " + fmtW(avgMap[bucketOf(r.date)]) + " |").join("\n") : "| | | |";
  o += "\n\n## Тренировки\n\n| Дата | День | Основные упражнения | Сон, ч | Самочувствие 1–5 | Боль | Заметки |\n|---|---|---|---|---|---|---|\n";
  const tr = trainRows();
  o += tr.length ? tr.map(r => "| " + fmtD(parseISO(r.date)) + " | " + cell(r.day) + " | " + cell(r.ex) + " | " + cell(r.sleep) + " | " + cell(r.feel) + " | " + cell(r.pain) + " | " + cell(r.note) + " |").join("\n") : "| | | | | | | |";
  o += "\n\n## Тесты (недели 1, 5, 10, 13)\n\n| Дата | Прыжок вверх, см | В длину, см | 10 м, сек | Выбивание, м | Наклон, см |\n|---|---|---|---|---|---|\n";
  const T = store.get("vr.tests", {}), tw = P.testWeeks.filter(k => T[k] && P.tests.some(t => T[k][t.id] !== undefined && T[k][t.id] !== ""));
  o += tw.length ? tw.map(k => "| " + fmtD(T[k]._d ? parseISO(T[k]._d) : dateOf(k, 4)) + " (неделя " + k + ") | " + ["cmj", "broad", "sprint10", "kick", "reach"].map(id => cell(T[k][id] == null ? "" : T[k][id])).join(" | ") + " |").join("\n") : "| | | | | | |";
  o += "\n\n## Футбол и матчи\n\n| Дата | Тренировка или матч | Как сыграл, что заметил |\n|---|---|---|\n";
  const f = store.get("vr.foot", []).slice().sort((a, b) => a.date < b.date ? -1 : 1);
  o += f.length ? f.map(r => "| " + fmtD(parseISO(r.date)) + " | " + cell(r.kind) + " | " + cell(r.note) + " |").join("\n") : "| | | |";
  return o + "\n";
}
const csvCell = v => { v = String(v == null ? "" : v).replace(/\r?\n/g, " "); return /[;"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function csvAll() {
  const rows = [["Раздел", "Дата", "Показатель", "Значение", "Комментарий"]];
  weights().forEach(r => rows.push(["Вес", fmtD(parseISO(r.date)), "Вес, кг", String(r.kg).replace(",", "."), ""]));
  trainRows().forEach(r => rows.push(["Тренировка", fmtD(parseISO(r.date)), r.day, r.ex, "сон " + r.sleep + "; самочувствие " + r.feel + "; боль " + r.pain + "; " + r.note]));
  const T = store.get("vr.tests", {});
  P.testWeeks.forEach(k => P.tests.forEach(t => { const v = (T[k] || {})[t.id]; if (v !== undefined && v !== "") rows.push(["Тест", fmtD(T[k]._d ? parseISO(T[k]._d) : dateOf(k, 4)), t.n + ", " + t.unit, String(v).replace(",", "."), "неделя " + k]); }));
  store.get("vr.foot", []).slice().sort((a, b) => a.date < b.date ? -1 : 1).forEach(r => rows.push(["Футбол", fmtD(parseISO(r.date)), r.kind, "", r.note]));
  return rows.map(r => r.map(csvCell).join(";")).join("\n");
}
function coachSummary() {
  const lw = lastWeight(), r = pace(), ph = phaseOf(state.week);
  let o = "Вратарь, " + P.athlete.age + " " + plural(P.athlete.age, "год", "года", "лет") + ". Программа «" + P.title + "».\nНеделя " + REALWEEK + " из " + WEEKS + ", " + ph.name + ".\n";
  o += "Вес: " + (isNaN(lw) ? "нет записей" : fmtN(lw) + " кг") + " (старт " + P.athlete.weightStart + ", цель " + P.athlete.weightGoal + ")" + (r === null ? "" : ", темп " + (r >= 0 ? "+" : "") + fmtN(r) + " кг в неделю") + ".\n";
  const lifts = MAINS.map(id => {
    const ds = store.get("vr.index", []).slice().sort().reverse().find(d => { const s = (store.get("vr.sets." + d, {}) || {})[id]; return s && num(s.w) > 0; });
    if (!ds) return null;
    const s = store.get("vr.sets." + ds)[id];
    return SHORTN[id] + " " + fmtW(num(s.w)) + "×" + (s.reps || []).filter(x => num(x) > 0).join(",") + " (" + pad(parseISO(ds).getDate()) + "." + pad(parseISO(ds).getMonth() + 1) + ")";
  }).filter(Boolean);
  o += "Рабочие веса: " + (lifts.length ? lifts.join("; ") : "пока нет записей") + ".\n";
  const T = store.get("vr.tests", {}), tl = P.testWeeks.filter(k => T[k] && P.tests.some(t => T[k][t.id] !== undefined && T[k][t.id] !== "")).map(k => "неделя " + k + ": " + P.tests.filter(t => T[k][t.id] !== undefined && T[k][t.id] !== "").map(t => t.n.toLowerCase() + " " + T[k][t.id] + " " + t.unit).join(", "));
  o += "Тесты: " + (tl.length ? tl.join("; ") : "пока нет") + ".\n";
  const pains = store.get("vr.log", []).filter(e => num(e.pain) > 0).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 5).map(e => pad(parseISO(e.date).getDate()) + "." + pad(parseISO(e.date).getMonth() + 1) + " " + (e.where || "без уточнения") + " " + e.pain + "/10");
  o += "Боли: " + (pains.length ? pains.join("; ") : "не отмечены") + ".";
  return o;
}
function renderDiary() {
  const w = weights().slice().reverse(), adv = paceAdvice();
  const tr = trainRows().slice().reverse(), foot = store.get("vr.foot", []).slice().sort((a, b) => a.date < b.date ? 1 : -1);
  return '<h2 class="sec-h">Дневник</h2>' +
    '<form class="glass form" id="wForm"><h3>Вес</h3><div class="grid2"><label class="f"><span>Дата</span><input type="date" name="date" value="' + iso(today0()) + '" required></label><label class="f"><span>Вес, кг</span><input type="text" inputmode="decimal" name="kg" placeholder="например 70,4" required autocomplete="off"></label></div>' +
    '<div class="row"><button class="btn btn-primary" type="submit">Добавить</button><span class="msg" id="wMsg"></span></div></form>' +
    '<div class="glass form"><h3>График веса</h3><div id="wChart">' + weightChartHtml() + '</div><div class="note" style="padding:0"><b>Темп:</b> ' + (adv.rate === null ? "" : (adv.rate >= 0 ? "+" : "") + fmtN(adv.rate) + " кг в неделю. ") + esc(adv.text) + '</div></div>' +
    '<div class="glass form"><h3>Записи веса</h3>' + (w.length ? '<ul class="list">' + w.slice(0, 40).map(r => '<li><span>' + fmtD(parseISO(r.date)) + '</span><b>' + esc(String(r.kg).replace(".", ",")) + ' кг</b><button class="x" type="button" data-delw="' + esc(r.id) + '" aria-label="Удалить запись ' + fmtD(parseISO(r.date)) + '">✕</button></li>').join("") + '</ul>' : '<p class="muted">Пока пусто.</p>') + '</div>' +
    '<div class="glass form"><h3>Рабочие веса</h3><label class="f"><span>Упражнение</span><select id="liftSel">' + MAINS.map(id => '<option value="' + id + '"' + (id === state.lift ? " selected" : "") + '>' + esc(P.ex[id].n) + '</option>').join("") + '</select></label><div id="liftChart">' + liftChartHtml(state.lift) + '</div></div>' +
    '<div class="glass form"><h3>Тренировки</h3>' + (tr.length ? '<div class="tablewrap"><table><thead><tr><th>Дата</th><th>День</th><th>Основные</th><th>Сон</th><th>Сам.</th><th>Боль</th><th>Заметка</th></tr></thead><tbody>' + tr.slice(0, 40).map(r => '<tr><td>' + fmtD(parseISO(r.date)) + '</td><td>' + esc(r.day) + '</td><td>' + esc(r.ex) + '</td><td>' + esc(r.sleep) + '</td><td>' + esc(r.feel) + '</td><td>' + esc(r.pain) + '</td><td>' + esc(r.note) + '</td></tr>').join("") + '</tbody></table></div>' : '<p class="muted">Записи появятся после «Итога тренировки» и ввода весов в главных упражнениях.</p>') + '</div>' +
    '<div class="glass form"><h3>Футбол и матчи</h3>' + (foot.length ? '<ul class="list">' + foot.slice(0, 30).map(r => '<li><span>' + fmtD(parseISO(r.date)) + ' · ' + esc(r.kind) + '<br><span class="muted small">' + esc(r.note) + '</span></span><button class="x" type="button" data-delf="' + esc(r.id) + '" aria-label="Удалить запись">✕</button></li>').join("") + '</ul>' : '<p class="muted">Записи о футболе появятся здесь. Добавить можно в понедельник во вкладке «Сегодня» или тут.</p>') +
    '<form id="footForm2" style="display:grid;gap:10px;margin-top:6px"><div class="grid2"><label class="f"><span>Дата</span><input type="date" name="date" value="' + iso(today0()) + '" required></label><label class="f"><span>Что было</span><select name="kind"><option value="Тренировка">Тренировка</option><option value="Матч">Матч</option></select></label></div><label class="f"><span>Как сыграл, что заметил</span><textarea name="note"></textarea></label><div class="row"><button class="btn btn-primary" type="submit">Добавить</button></div></form></div>' +
    '<div class="glass form"><h3>Отправить и скопировать</h3><div class="row"><button class="btn btn-primary" type="button" data-act="md">Скопировать для комитета</button><button class="btn btn-ghost" type="button" data-act="csv">Скопировать CSV</button><button class="btn btn-ghost" type="button" data-act="coach">Сводка для тренера</button><button class="btn btn-ghost" type="button" data-act="tg">Отправить в Telegram</button></div><div class="msg" id="diaryMsg"></div><pre id="coachOut" class="small muted" style="white-space:pre-wrap;margin:0" hidden></pre></div>';
}

/* ---------- вкладка «Питание» ---------- */
function foodState(ds) { const f = store.get("vr.food." + ds, {}) || {}; return { m: f.m || {}, w: f.w || 0 }; }
function proteinTarget() { const w = lastWeight(); return Math.round((isNaN(w) ? P.athlete.weightStart : w) * 1.8); }
function renderFood() {
  const w = isNaN(lastWeight()) ? P.athlete.weightStart : lastWeight();
  const kcal = Math.round(((10 * w + 6.25 * P.athlete.height - 5 * P.athlete.age + 5) * 1.75 + 350) / 50) * 50, prot = proteinTarget();
  const ds = iso(today0()), fs = foodState(ds), F = P.food;
  const got = F.meals.reduce((s, m, i) => s + (fs.m[i] ? m.p : 0), 0);
  return '<h2 class="sec-h">Питание</h2>' +
    '<div class="cards"><div class="glass card tilt"><div class="card-k">Калории в день</div><div class="card-v">' + kcal + '</div><div class="card-s">расчёт для ' + fmtN(w) + ' кг. В программе: ' + F.kcal[0] + '–' + F.kcal[1] + '</div></div>' +
    '<div class="glass card tilt"><div class="card-k">Белок в день</div><div class="card-v">' + prot + ' г</div><div class="card-s">1,8 г на кг. В программе: ' + F.protein[0] + '–' + F.protein[1] + ' г</div></div>' +
    '<div class="glass card tilt"><div class="card-k">Набор</div><div class="card-v">' + esc(F.gain) + '</div><div class="card-s">Миффлин × 1,75 + 350 ккал</div></div></div>' +
    '<div class="glass form"><h3>Приёмы пищи сегодня</h3><div><b id="protTxt">Белок: ' + got + ' из ' + prot + ' г</b><div class="pbar"><i id="protBar" style="width:' + clamp(Math.round(got / prot * 100), 0, 100) + '%"></i></div></div>' +
    F.meals.map((m, i) => '<label class="cb"><input type="checkbox" data-meal="' + i + '"' + (fs.m[i] ? " checked" : "") + '><span><b>' + esc(m.t) + '</b> · ' + esc(m.time) + ' · белок ' + m.p + ' г<br><span class="muted small">' + esc(m.d) + '</span></span></label>').join("") + '</div>' +
    '<div class="glass form"><h3>Вода</h3><div class="water"><button class="btn btn-ghost" type="button" data-water="-1" aria-label="Минус стакан">−</button><b id="waterTxt">' + fs.w + ' ' + plural(fs.w, "стакан", "стакана", "стаканов") + ' по 250 мл · ' + fmtN(fs.w * 0.25) + ' л</b><button class="btn btn-ghost" type="button" data-water="1" aria-label="Плюс стакан">+</button></div><p class="muted small">Цель: ' + esc(F.water) + '.</p></div>' +
    '<div class="glass form"><h3>Продукты</h3><div class="tablewrap"><table><thead><tr><th>Продукт</th><th>Белок, г</th><th>ккал</th><th>На</th></tr></thead><tbody>' + F.foods.map(f => '<tr><td>' + esc(f.n) + '</td><td>' + f.p + '</td><td>' + f.k + '</td><td>' + (f.unit ? esc(f.unit) : "100 г") + '</td></tr>').join("") + '</tbody></table></div></div>' +
    '<div class="glass form"><h3>Советы</h3><ul style="margin:0;padding-left:20px">' + F.tips.map(t => '<li style="margin:5px 0">' + esc(t) + '</li>').join("") + '</ul></div>';
}

/* ---------- вкладка «Правила» ---------- */
function renderRules() {
  return '<h2 class="sec-h">Правила</h2><div class="rules">' + P.rules.map(r => '<div class="glass card tilt"><h3>' + esc(r.t) + '</h3><p class="card-s" style="color:#d3ddf3;font-size:.95rem">' + esc(r.d) + '</p></div>').join("") + '</div>' +
    '<div class="glass stop"><h3><span class="stop-ico" aria-hidden="true">⚠</span> Когда остановиться</h3><ul>' + P.stop.map(s => '<li>' + esc(s) + '</li>').join("") + '</ul></div>';
}

/* ---------- каркас приложения ---------- */
const RENDER = { today: renderToday, week: renderWeek, phases: renderPhases, ex: renderEx, tests: renderTests, diary: renderDiary, food: renderFood, rules: renderRules };
function say(msg) { const l = $("#live"); if (l) { l.textContent = ""; setTimeout(() => { l.textContent = msg; }, 30); } const d = $("#diaryMsg"); if (d) d.textContent = msg; }
function renderTabs() {
  $("#tabs").innerHTML = TABS.map(t => '<button type="button" role="tab" id="tab-' + t[0] + '" data-tab="' + t[0] + '" aria-controls="view" aria-selected="' + (state.tab === t[0]) + '" tabindex="' + (state.tab === t[0] ? 0 : -1) + '">' + t[1] + '</button>').join("");
}
function render() {
  const v = $("#view");
  v.innerHTML = RENDER[state.tab]();
  v.setAttribute("aria-labelledby", "tab-" + state.tab);
  $$("#tabs button").forEach(b => { const on = b.dataset.tab === state.tab; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  if (state.tab === "today") mountChecks();
}
function rerender() { if (!$("#appView").hidden) render(); }
function setTab(t, keep) {
  state.tab = t; render();
  if (!keep) window.scrollTo(0, 0);
  const b = $("#tab-" + t); if (b && b.scrollIntoView) { try { b.scrollIntoView({ block: "nearest", inline: "center" }); } catch (e) {} }
}

/* ---------- копирование и Telegram ---------- */
function fallbackCopy(t) { try { const ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); const r = document.execCommand("copy"); ta.remove(); return r; } catch (e) { return false; } }
function copyText(t, okMsg) {
  const ok = () => say(okMsg || "Скопировано"), fail = () => { fallbackCopy(t) ? ok() : say("Не удалось скопировать"); };
  try { navigator.clipboard.writeText(t).then(ok, fail); } catch (e) { fail(); }
}
function sendTelegram() {
  const text = coachSummary();
  if (TG && TG.openTelegramLink) { try { TG.openTelegramLink("https://t.me/share/url?url=" + encodeURIComponent(location.origin + location.pathname) + "&text=" + encodeURIComponent(text)); return; } catch (e) {} }
  if (/^https?:/.test(location.protocol)) { window.open("https://t.me/share/url?url=" + encodeURIComponent(location.origin + location.pathname) + "&text=" + encodeURIComponent(text), "_blank", "noopener"); return; }
  copyText(text, "Сводка скопирована. Вставь её в Telegram.");
}

/* ---------- события ---------- */
function onClick(e) {
  const t = e.target;
  let el;
  if ((el = t.closest("[data-chk]"))) {
    const k = el.dataset.chk, ds = iso(dateOf(state.week, state.dow)), st = store.get("vr.done." + ds, {}), on = !st[k];
    if (on) st[k] = true; else delete st[k];
    store.set("vr.done." + ds, st); setChk(el, on, true); updateProgress(); haptic(); return;
  }
  if ((el = t.closest("[data-vid]"))) { vidPlay(el.closest("[data-vidbox]"), el.dataset.vid); return; }
  if ((el = t.closest("[data-more]"))) {
    const box = $('[data-moreof="' + el.dataset.more + '"]'), open = box.hidden;
    box.hidden = !open; el.setAttribute("aria-expanded", open); return;
  }
  if ((el = t.closest("[data-wk]"))) { state.week = clamp(state.week + Number(el.dataset.wk), 1, WEEKS); render(); return; }
  if ((el = t.closest("[data-dow]"))) { state.dow = Number(el.dataset.dow); render(); return; }
  if ((el = t.closest("[data-wd]"))) { state.dow = Number(el.dataset.wd); setTab("today"); return; }
  if ((el = t.closest("[data-go]"))) { setTab(el.dataset.go); return; }
  if ((el = t.closest("[data-g]"))) { state.exG = el.dataset.g; $$("[data-g]").forEach(b => b.setAttribute("aria-pressed", b.dataset.g === state.exG)); $("#exList").innerHTML = exListHtml(); return; }
  if ((el = t.closest("[data-delw]"))) { store.set("vr.weight", store.get("vr.weight", []).filter(r => String(r.id) !== el.dataset.delw)); render(); return; }
  if ((el = t.closest("[data-delf]"))) { store.set("vr.foot", store.get("vr.foot", []).filter(r => String(r.id) !== el.dataset.delf)); render(); return; }
  if ((el = t.closest("[data-water]"))) {
    const ds = iso(today0()), fs = foodState(ds); fs.w = clamp(fs.w + Number(el.dataset.water), 0, 30); store.set("vr.food." + ds, fs);
    $("#waterTxt").textContent = fs.w + " " + plural(fs.w, "стакан", "стакана", "стаканов") + " по 250 мл · " + fmtN(fs.w * 0.25) + " л"; return;
  }
  if ((el = t.closest("[data-act]"))) {
    const a = el.dataset.act;
    if (a === "md") copyText(mdAll(), "Скопировано для комитета");
    else if (a === "csv") copyText(csvAll(), "CSV скопирован");
    else if (a === "coach") { const s = coachSummary(), out = $("#coachOut"); out.textContent = s; out.hidden = false; copyText(s, "Сводка скопирована"); }
    else if (a === "tg") sendTelegram();
  }
}
function onInput(e) {
  const t = e.target;
  if (t.matches("[data-sw],[data-sr]")) {
    const ex = t.dataset.sw || t.dataset.sr, ds = iso(dateOf(state.week, state.dow)), all = store.get("vr.sets." + ds, {}) || {}, s = all[ex] || { w: "", reps: [] };
    if (t.dataset.sw) s.w = t.value.trim();
    else { s.reps = s.reps || []; s.reps[Number(t.dataset.i)] = t.value.trim(); for (let i = 0; i < s.reps.length; i++) if (s.reps[i] === undefined) s.reps[i] = ""; }
    all[ex] = s; store.set("vr.sets." + ds, all);
    const b = bestE1(s), el = $('[data-e1="' + ex + '"]');
    if (el) el.textContent = isNaN(b) ? "Примерный максимум появится, когда запишешь вес и повторы" : "Примерный максимум: ≈ " + fmtN(round5(b)) + " кг";
    return;
  }
  if (t.matches("[data-test]")) {
    const T = store.get("vr.tests", {}), wk = t.dataset.week;
    T[wk] = T[wk] || {}; T[wk][t.dataset.test] = t.value.trim(); T[wk]._d = iso(today0());
    store.set("vr.tests", T); updateDiffs();
    if (state.tab === "today") { $$('[data-test][data-week="' + wk + '"]').forEach(i => { if (i !== t && i.dataset.test === t.dataset.test) i.value = t.value; }); }
    return;
  }
  if (t.id === "exSearch") { state.exQ = t.value; $("#exList").innerHTML = exListHtml(); }
}
function onChange(e) {
  const t = e.target;
  if (t.matches("[data-crit]")) { const st = store.get("vr.crit." + t.dataset.crit, {}); st[t.dataset.i] = t.checked; store.set("vr.crit." + t.dataset.crit, st); haptic(); return; }
  if (t.matches("[data-meal]")) {
    const ds = iso(today0()), fs = foodState(ds); fs.m[t.dataset.meal] = t.checked; store.set("vr.food." + ds, fs);
    const got = P.food.meals.reduce((s, m, i) => s + (fs.m[i] ? m.p : 0), 0), pt = proteinTarget();
    $("#protTxt").textContent = "Белок: " + got + " из " + pt + " г"; $("#protBar").style.width = clamp(Math.round(got / pt * 100), 0, 100) + "%"; haptic(); return;
  }
  if (t.id === "liftSel") { state.lift = t.value; $("#liftChart").innerHTML = liftChartHtml(state.lift); }
}
function onSubmit(e) {
  e.preventDefault();
  const f = e.target, fd = new FormData(f), g = n => (fd.get(n) || "").toString().trim();
  if (f.id === "sumForm") {
    const ds = f.dataset.date, log = store.get("vr.log", []).filter(r => r.date !== ds), df = dayDiff(parseISO(ds), START);
    log.push({ id: Date.now(), date: ds, week: Math.floor(df / 7) + 1, dayName: P.days[state.dow - 1].name, sleep: g("sleep").replace(",", "."), feel: g("feel"), pain: g("pain"), where: g("where"), note: g("note") });
    store.set("vr.log", log); $("#sumMsg").textContent = "Записано в дневник"; haptic(); return;
  }
  if (f.id === "wForm") {
    const kg = num(g("kg"));
    if (!(kg >= 30 && kg <= 200)) { $("#wMsg").textContent = "Введи вес от 30 до 200 кг"; return; }
    const w = store.get("vr.weight", []).filter(r => r.date !== g("date")); w.push({ id: Date.now(), date: g("date"), kg: String(kg).replace(".", ",") });
    store.set("vr.weight", w); render(); return;
  }
  if (f.id === "footForm" || f.id === "footForm2") {
    const a = store.get("vr.foot", []); a.push({ id: Date.now(), date: g("date"), kind: g("kind"), note: g("note") });
    store.set("vr.foot", a);
    if (f.id === "footForm") { $("#footMsg").textContent = "Записано"; f.reset(); } else render();
  }
}
function onTabKey(e) {
  const keys = { ArrowRight: 1, ArrowLeft: -1, Home: "h", End: "e" };
  if (!(e.key in keys)) return;
  const idx = TABS.findIndex(t => t[0] === state.tab), k = keys[e.key];
  const n = k === "h" ? 0 : k === "e" ? TABS.length - 1 : (idx + k + TABS.length) % TABS.length;
  e.preventDefault(); setTab(TABS[n][0], true); const b = $("#tab-" + TABS[n][0]); if (b) b.focus();
}

/* ---------- переходы между экранами ---------- */
function isStandalone() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
function route() {
  const h = location.hash, app = h === "#app" || /tgWebApp/.test(h);
  $("#home").hidden = app; $("#appView").hidden = !app;
  document.body.classList.toggle("is-app", app);
  if (app) render();
  window.scrollTo(0, 0);
}

/* ---------- запуск ---------- */
function init() {
  $("#statEx").textContent = Object.keys(P.ex).length;
  $("#statKg").textContent = P.athlete.weightGoal + " кг";
  renderTabs();
  $("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) setTab(b.dataset.tab); });
  $("#tabs").addEventListener("keydown", onTabKey);
  const v = $("#view");
  v.addEventListener("click", onClick); v.addEventListener("input", onInput); v.addEventListener("change", onChange); v.addEventListener("submit", onSubmit);
  window.addEventListener("hashchange", route);
  if (!location.hash && (isStandalone() || /tgWebApp/.test(location.search))) { try { history.replaceState(null, "", "#app"); } catch (e) {} }
  setupStory(); initHeroScroll(); initBg(); initTilt();
  route();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

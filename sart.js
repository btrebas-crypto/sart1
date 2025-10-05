
// SART Task for embedding in Qualtrics via iframe or standalone usage
// HTTPS is provided automatically when hosted with GitHub Pages/Netlify/Vercel.
// Query params:
//   trials (int, default 180)
//   showMs (int, default 250)
//   isiMs (int, default 900)
//   nogo (int, default 3)
//   seed (int|null)
//   acceptDuringISI (0/1, default 0)
//   breakEvery (int, default 60)
//   responseKey ("Space" or "Enter"; default "Space")
// On finish, this page will postMessage({ type: "sart_result", trials: [...], summary: {...}, version: {...} }, "*")

(function() {
  const stage = document.getElementById("stage");

  // ---- helpers ----
  const params = new URLSearchParams(location.search);
  function num(name, def) {
    const v = parseInt(params.get(name), 10);
    return Number.isFinite(v) ? v : def;
  }
  function str(name, def) {
    const v = params.get(name);
    return v != null ? v : def;
  }
  function bool01(name, def) {
    const v = params.get(name);
    if (v === "0") return false;
    if (v === "1") return true;
    return !!def;
  }
  const CONFIG = {
    digits: [1,2,3,4,5,6,7,8,9],
    trialsTotal: num("trials", 180),
    showMs: num("showMs", 250),
    isiMs: num("isiMs", 900),
    nogoDigit: num("nogo", 3),
    randomSeed: params.get("seed") !== null ? parseInt(params.get("seed"), 10) : null,
    acceptDuringISI: bool01("acceptDuringISI", false),
    breakEvery: num("breakEvery", 60),
    responseKey: str("responseKey", "Space")
  };

  function prng(seed) {
    if (seed == null || !Number.isFinite(seed)) return Math.random;
    let s = seed >>> 0;
    return function() {
      s += 0x6D2B79F5;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rand) {
    const a = arr.slice();
    const r = rand || Math.random;
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function buildSequence(total, digits, rand) {
    const out = [];
    while (out.length < total) out.push(...shuffle(digits, rand));
    return out.slice(0, total);
  }
  function setHTML(html, sizePx) {
    stage.style.fontSize = (sizePx || 120) + "px";
    stage.innerHTML = html;
  }
  function clearStage() { stage.innerHTML = ""; }

  // ---- state ----
  const rand = prng(CONFIG.randomSeed);
  const seq = buildSequence(CONFIG.trialsTotal, CONFIG.digits, rand);
  const trials = [];
  let i = 0, responded = false, rt = null, respKey = null;
  let stimOn = 0;
  let allowKey = false;
  let showTimer = null, isiTimer = null;

  function mean(arr) {
    const xs = arr.filter(x => x != null);
    if (!xs.length) return null;
    return Math.round(xs.reduce((a,b)=>a+b,0) / xs.length);
  }
  function summarize(ts) {
    const go = ts.filter(t=>!t.isNoGo), nogo = ts.filter(t=>t.isNoGo);
    const acc = arr => Math.round(100 * (arr.filter(t=>t.correct).length / (arr.length||1)));
    return {
      n_trials: ts.length,
      n_go: go.length,
      n_nogo: nogo.length,
      acc_overall_pct: acc(ts),
      acc_go_pct: acc(go),
      acc_nogo_pct: acc(nogo),
      mean_rt_all_ms: mean(ts.map(t=>t.rt_ms)),
      mean_rt_go_ms: mean(go.map(t=>t.rt_ms)),
      commission_errors: ts.filter(t=>t.commissionError).length,
      omission_errors: ts.filter(t=>t.omissionError).length
    };
  }

  function onKey(e) {
    if (!allowKey) return;
    const key = e.code === "Space" ? "Space" : (e.key === " " ? "Space" : e.key);
    if (key !== CONFIG.responseKey) return;
    if (!responded) {
      responded = true;
      respKey = key;
      rt = performance.now() - stimOn;
    }
    e.preventDefault();
  }
  window.addEventListener("keydown", onKey, true);

  function start() {
    setHTML(`
      <div class="instructions">
        <h2 style="text-align:center;margin:0 0 8px;">Sustained Attention to Response Task</h2>
        <p>You will see digits from 1 to 9, one at a time.</p>
        <ul>
          <li>Press the <strong>${CONFIG.responseKey === "Space" ? "spacebar" : CONFIG.responseKey}</strong> for every digit <em>except</em> <strong>${CONFIG.nogoDigit}</strong>.</li>
          <li>Do <em>not</em> respond when <strong>${CONFIG.nogoDigit}</strong> appears.</li>
          <li>Respond quickly and accurately.</li>
        </ul>
        <div class="btn" id="begin">Begin</div>
        <div class="small">Trials: ${CONFIG.trialsTotal}, Stim: ${CONFIG.showMs} ms, ISI: ${CONFIG.isiMs} ms</div>
      </div>
    `, 24);
    document.getElementById("begin").addEventListener("click", () => {
      clearStage();
      setTimeout(loop, 400);
    });
  }

  function loop() {
    if (i >= seq.length) return finish();
    if (CONFIG.breakEvery > 0 && i > 0 && (i % CONFIG.breakEvery === 0)) {
      setHTML(`<div class="instructions" style="text-align:center;">
        <p>Short break. Press ${CONFIG.responseKey === "Space" ? "spacebar" : CONFIG.responseKey} to continue.</p>
      </div>`, 24);
      allowKey = true;
      const cont = (e) => {
        const key = e.code === "Space" ? "Space" : e.key;
        if (key === CONFIG.responseKey) {
          window.removeEventListener("keydown", cont, true);
          allowKey = false;
          clearStage();
          setTimeout(showStim, 600);
        }
      };
      window.addEventListener("keydown", cont, true);
      return;
    }
    showStim();
  }

  function showStim() {
    const d = seq[i];
    responded = false; rt = null; respKey = null;

    setHTML(String(d), 160);
    stimOn = performance.now();
    allowKey = true;

    showTimer = setTimeout(()=>{
      allowKey = CONFIG.acceptDuringISI;
      clearStage();

      const isNoGo = d === CONFIG.nogoDigit;
      const made = responded;
      const correct = (!isNoGo && made) || (isNoGo && !made);
      const commissionError = isNoGo && made;
      const omissionError = !isNoGo && !made;

      trials.push({
        idx: i+1,
        digit: d,
        isNoGo,
        responded: made,
        rt_ms: made ? Math.round(rt) : null,
        key: respKey,
        correct,
        commissionError,
        omissionError,
        stim_ms: CONFIG.showMs,
        isi_ms: CONFIG.isiMs,
        ts: Date.now()
      });

      isiTimer = setTimeout(()=>{ i++; loop(); }, CONFIG.isiMs);
    }, CONFIG.showMs);
  }

  function finish() {
    const summary = summarize(trials);
    setHTML("<div class='instructions' style='text-align:center;'>Thank you!</div>", 28);
    const payload = {
      type: "sart_result",
      trials,
      summary,
      version: {
        type: "digit-SART",
        config: CONFIG,
        userAgent: navigator.userAgent
      }
    };
    try {
      window.parent.postMessage(payload, "*");
    } catch (e) {}
    // also expose for direct download if desired
    window.sartResult = payload;
  }

  start();
})();

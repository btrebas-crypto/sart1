# SART for Qualtrics (Hosted, HTTPS-ready)

This package gives you a ready-to-host **Sustained Attention to Response Task (SART)** that you can embed in Qualtrics via an `<iframe>`. When hosted with **GitHub Pages**, **Netlify**, or **Vercel**, it will be served over **HTTPS**.

## Files
- `index.html` — main page of the task
- `sart.js` — task logic with query-string configuration
- `styles.css` — minimal styling

## Configure via URL params
- `trials` (int, default 180)
- `showMs` (int, default 250)
- `isiMs` (int, default 900)
- `nogo` (int, default 3)
- `seed` (int, default none)
- `acceptDuringISI` (0 or 1, default 0)
- `breakEvery` (int, default 60)
- `responseKey` ("Space" or "Enter", default "Space")

Example:
```
https://YOURNAME.github.io/sart/index.html?trials=180&showMs=250&isiMs=900&nogo=3&breakEvery=60
```

## Data flow to Qualtrics
On completion, the page posts a message to the parent frame:
```js
window.parent.postMessage({ type: "sart_result", trials: [...], summary: {...}, version: {...} }, "*");
```
In Qualtrics, add JS to the question to listen for this message, store data in **Embedded Data**, then auto-advance.

### Qualtrics listener (Question JavaScript)
In the **question's gear → Add JavaScript**, paste:
```javascript
Qualtrics.SurveyEngine.addOnReady(function() {
  var that = this;
  function onMsg(e) {
    try {
      if (!e || !e.data || e.data.type !== "sart_result") return;
      var p = e.data;
      Qualtrics.SurveyEngine.setEmbeddedData("sart_trials", JSON.stringify(p.trials));
      Qualtrics.SurveyEngine.setEmbeddedData("sart_summary", JSON.stringify(p.summary));
      Qualtrics.SurveyEngine.setEmbeddedData("sart_version", JSON.stringify(p.version));
      // Small delay so data sticks, then continue
      setTimeout(function(){ Qualtrics.SurveyEngine.clickNextButton(); }, 300);
      window.removeEventListener("message", onMsg, false);
    } catch (err) { console.error(err); }
  }
  window.addEventListener("message", onMsg, false);
});
```

### Qualtrics question HTML (Rich Content Editor → "<>" HTML)
Insert an iframe pointing to your hosted page:
```html
<iframe id="sartFrame"
  src="https://YOURNAME.github.io/sart/index.html?trials=180&showMs=250&isiMs=900&nogo=3&breakEvery=60"
  width="100%" height="700" style="border:0" allow="fullscreen; clipboard-read; clipboard-write">
</iframe>
```

## Hosting with GitHub Pages (HTTPS)
1. Create a new public repo (e.g., `sart`).
2. Upload `index.html`, `sart.js`, `styles.css` to the repo root.
3. In repo **Settings → Pages**, set **Source** to **Deploy from a branch**, **Branch** `main` / `/root`.
4. After it builds, your HTTPS URL will be `https://YOURNAME.github.io/sart/`.

## Notes
- Qualtrics and your hosted page are on different domains, so use `postMessage` as shown to pass data back.
- For stricter security, replace `"*"` in `postMessage` and listener `onMsg` origin checks with your specific Qualtrics domain.

/**
 * The whole stylesheet, inlined into every page's <head>.
 *
 * Design brief (Teddy's, verbatim): "extremely luxury... like Kith or Supreme."
 * Both are severe minimalism, which is what this implements: monochrome, no
 * radii, no shadows, no gradients, hairline rules only. Type does the work —
 * a heavy tightly-tracked wordmark against small uppercase wide-tracked meta.
 * The photos are the only colour on the page, deliberately.
 */
export const CSS = `
*,*::before,*::after{box-sizing:border-box}

:root{
  --bg:#fff;
  --fg:#0a0a0a;
  --muted:#909090;
  --rule:#e6e6e6;
  --w:880px;
}
@media (prefers-color-scheme:dark){
  :root{ --bg:#0b0b0b; --fg:#f2f2f2; --muted:#767676; --rule:#1e1e1e; }
}

html{-webkit-text-size-adjust:100%}
body{
  margin:0;
  background:var(--bg);
  color:var(--fg);
  font-family:"Helvetica Neue",Helvetica,Arial,"Segoe UI",Roboto,sans-serif;
  font-size:15px;
  line-height:1.45;
  -webkit-font-smoothing:antialiased;
  -moz-osx-font-smoothing:grayscale;
}
a{color:inherit;text-decoration:none}
img{display:block;max-width:100%;height:auto}

/* Small uppercase wide-tracked meta — the workhorse of the whole look. */
.eyebrow{
  font-size:10px;
  font-weight:500;
  letter-spacing:.18em;
  text-transform:uppercase;
  color:var(--muted);
}

/* ---------- header ---------- */
.hdr{
  position:sticky;top:0;z-index:20;
  background:var(--bg);
  border-bottom:1px solid var(--rule);
}
.hdr-in{
  display:flex;align-items:center;justify-content:space-between;gap:20px;
  max-width:var(--w);margin:0 auto;padding:20px;
}
.mark{
  font-size:20px;
  font-weight:800;
  letter-spacing:-.035em;
  text-transform:uppercase;
  line-height:1;
}

/* ---------- feed ---------- */
main{max-width:var(--w);margin:0 auto;padding:0 20px}

.entry{padding-top:88px}
.entry:first-child{padding-top:56px}

/* Aspect-ratio box so the page never reflows as photos stream in. */
.frame{
  display:block;
  background:var(--rule);
  overflow:hidden;
}
.frame img{width:100%}
a.frame:hover{opacity:.82}
a.frame{transition:opacity .18s ease}

.cap{
  margin:20px 0 0;
  font-size:13px;
  font-weight:500;
  letter-spacing:.055em;
  text-transform:uppercase;
  line-height:1.5;
}
.sub{
  margin:8px 0 0;
  display:flex;gap:16px;flex-wrap:wrap;
}

/* ---------- pagination / footer ---------- */
.pager{
  margin-top:96px;
  border-top:1px solid var(--rule);
  padding:28px 0;
  display:flex;justify-content:space-between;align-items:center;gap:16px;
}
.btn{
  display:inline-block;
  border:1px solid var(--fg);
  padding:13px 24px;
  font-size:10px;font-weight:500;letter-spacing:.18em;text-transform:uppercase;
  background:none;color:var(--fg);
  cursor:pointer;
  transition:background .18s ease,color .18s ease;
}
.btn:hover{background:var(--fg);color:var(--bg)}
.btn:disabled{opacity:.35;cursor:default}
.btn:disabled:hover{background:none;color:var(--fg)}
.btn-sm{padding:9px 16px}

footer{
  max-width:var(--w);margin:0 auto;
  padding:32px 20px 64px;
  border-top:1px solid var(--rule);
  margin-top:96px;
  display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;
}
.entry + footer,.pager + footer{margin-top:0;border-top:none}

.empty{
  padding:140px 0;
  text-align:center;
}

/* ---------- single post ---------- */
.solo{padding-top:56px}
.solo .cap{font-size:15px}

/* ---------- admin ---------- */
.adm{padding-top:44px}
.adm h2{
  font-size:11px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;
  margin:0 0 20px;padding-bottom:14px;border-bottom:1px solid var(--rule);
}
.adm-sec{margin-bottom:72px}

input[type=text],input[type=date],textarea{
  width:100%;
  background:var(--bg);
  color:var(--fg);
  border:1px solid var(--rule);
  padding:12px 14px;
  font:inherit;
  font-size:14px;
  border-radius:0;
}
input:focus,textarea:focus{outline:none;border-color:var(--fg)}
textarea{resize:vertical;min-height:64px}
label.eyebrow{display:block;margin-bottom:8px}

/* Drop zone */
.drop{
  border:1px dashed var(--rule);
  padding:56px 20px;
  text-align:center;
  cursor:pointer;
  transition:border-color .18s ease;
}
.drop:hover,.drop.over{border-color:var(--fg)}
.drop input{display:none}

/* Staged uploads + existing posts share this row shape. */
.row{
  display:flex;gap:18px;align-items:flex-start;
  padding:20px 0;border-bottom:1px solid var(--rule);
}
.row-thumb{
  width:84px;min-width:84px;height:84px;
  object-fit:cover;background:var(--rule);
}
.row-body{flex:1;min-width:0}
.row-body .eyebrow{margin-bottom:8px}
.row-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px}

.status{margin-top:16px}
.status.err{color:#c0392b}

@media (max-width:600px){
  .entry{padding-top:64px}
  .mark{font-size:17px}
  .row{gap:12px}
  .row-thumb{width:64px;min-width:64px;height:64px}
}
`;

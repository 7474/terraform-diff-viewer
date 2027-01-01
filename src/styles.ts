// Styles for the viewer. Every selector is scoped under .tfdv.
export const viewerCss = `
.tfdv{--fg:#1f2328;--muted:#59636e;--border:#d1d9e0;--bg:#fff;--panel:#f6f8fa;
--syntax-str:#0a3069;--syntax-num:#0550ae;--syntax-kw:#8250df;
--create:#1a7f37;--create-bg:#dafbe1;--create-hl:#aceebb;
--delete:#cf222e;--delete-bg:#ffebe9;--delete-hl:#ffcecb;
--update:#9a6700;--update-bg:#fff8c5;
--replace:#8250df;--replace-bg:#fbefff;
--import:#0969da;--import-bg:#ddf4ff;
--neutral:#59636e;--neutral-bg:#eff2f5;
--mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace;
color:var(--fg);background:var(--bg);font:14px/1.5 system-ui,-apple-system,"Segoe UI","Noto Sans","Hiragino Sans",sans-serif}
@media (prefers-color-scheme:dark){.tfdv{--fg:#e6edf3;--muted:#9198a1;--border:#3d444d;--bg:#0d1117;--panel:#151b23;
--syntax-str:#a5d6ff;--syntax-num:#79c0ff;--syntax-kw:#d2a8ff;
--create:#3fb950;--create-bg:rgba(46,160,67,.15);--create-hl:rgba(46,160,67,.4);
--delete:#f85149;--delete-bg:rgba(248,81,73,.15);--delete-hl:rgba(248,81,73,.4);
--update:#d29922;--update-bg:rgba(187,128,9,.15);
--replace:#ab7df8;--replace-bg:rgba(171,125,248,.15);
--import:#4493f8;--import-bg:rgba(56,139,253,.15);
--neutral:#9198a1;--neutral-bg:rgba(110,118,129,.2)}}
.tfdv[data-theme=light]{--fg:#1f2328;--muted:#59636e;--border:#d1d9e0;--bg:#fff;--panel:#f6f8fa;
--syntax-str:#0a3069;--syntax-num:#0550ae;--syntax-kw:#8250df;
--create:#1a7f37;--create-bg:#dafbe1;--create-hl:#aceebb;--delete:#cf222e;--delete-bg:#ffebe9;--delete-hl:#ffcecb;
--update:#9a6700;--update-bg:#fff8c5;--replace:#8250df;--replace-bg:#fbefff;--import:#0969da;--import-bg:#ddf4ff;
--neutral:#59636e;--neutral-bg:#eff2f5;color-scheme:light}
.tfdv[data-theme=dark]{--fg:#e6edf3;--muted:#9198a1;--border:#3d444d;--bg:#0d1117;--panel:#151b23;
--syntax-str:#a5d6ff;--syntax-num:#79c0ff;--syntax-kw:#d2a8ff;
--create:#3fb950;--create-bg:rgba(46,160,67,.15);--create-hl:rgba(46,160,67,.4);
--delete:#f85149;--delete-bg:rgba(248,81,73,.15);--delete-hl:rgba(248,81,73,.4);
--update:#d29922;--update-bg:rgba(187,128,9,.15);--replace:#ab7df8;--replace-bg:rgba(171,125,248,.15);
--import:#4493f8;--import-bg:rgba(56,139,253,.15);--neutral:#9198a1;--neutral-bg:rgba(110,118,129,.2);color-scheme:dark}
.tfdv *{box-sizing:border-box}
.tfdv h2{font-size:1.5em;margin:0 0 .25em}
.tfdv h3{font-size:1.15em;margin:1.75em 0 .5em}
.tfdv-meta{color:var(--muted);margin:0 0 .75em;font-size:.9em}
.tfdv-summary{font-size:1.1em;margin:.25em 0 .75em}
.tfdv-text-note{border:1px solid var(--import);background:var(--import-bg);padding:.5em .75em;border-radius:6px;font-size:.9em}
.tfdv-error{border:1px solid var(--delete);background:var(--delete-bg);color:var(--delete);padding:.5em .75em;border-radius:6px;font-weight:600}
.tfdv-chips{display:flex;flex-wrap:wrap;gap:.4em;list-style:none;margin:0 0 1em;padding:0}
.tfdv-chip{display:inline-flex;align-items:center;gap:.4em;border:1px solid var(--border);border-radius:999px;padding:.15em .7em;background:var(--bg);color:var(--fg);font:inherit;font-size:.9em}
button.tfdv-chip{cursor:pointer}
button.tfdv-chip[aria-pressed=true]{outline:2px solid currentColor;outline-offset:-1px}
.tfdv-chip b{font-variant-numeric:tabular-nums}
.tfdv-chip:disabled{opacity:.45;cursor:default}
.tfdv-c-create{color:var(--create)}.tfdv-c-update{color:var(--update)}.tfdv-c-delete{color:var(--delete)}
.tfdv-c-replace{color:var(--replace)}.tfdv-c-import{color:var(--import)}.tfdv-c-read{color:var(--import)}
.tfdv-c-move,.tfdv-c-forget,.tfdv-c-noop{color:var(--neutral)}
.tfdv-alert{border:1px solid var(--delete);border-left-width:4px;border-radius:6px;padding:.6em 1em;margin:0 0 1em;background:var(--delete-bg)}
.tfdv-alert strong{color:var(--delete)}
.tfdv-alert ul{margin:.3em 0 0;padding-left:1.2em}
.tfdv-alert a{color:inherit}
.tfdv-toolbar{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;align-items:center;gap:.5em 1em;padding:.6em 0;background:var(--bg);border-bottom:1px solid var(--border);margin-bottom:.75em}
.tfdv-toolbar input[type=search]{font:inherit;padding:.3em .6em;border:1px solid var(--border);border-radius:6px;min-width:16em;background:var(--bg);color:var(--fg)}
.tfdv-toolbar button{font:inherit;padding:.25em .7em;border:1px solid var(--border);border-radius:6px;background:var(--panel);color:var(--fg);cursor:pointer}
.tfdv-toolbar label{display:inline-flex;align-items:center;gap:.35em}
.tfdv-count{color:var(--muted);margin-left:auto}
.tfdv-res{border:1px solid var(--border);border-left:4px solid var(--neutral);border-radius:6px;margin:0 0 .4em;background:var(--bg)}
.tfdv-res-create{border-left-color:var(--create)}.tfdv-res-update{border-left-color:var(--update)}
.tfdv-res-delete{border-left-color:var(--delete)}.tfdv-res-replace{border-left-color:var(--replace)}
.tfdv-res-import,.tfdv-res-read{border-left-color:var(--import)}
.tfdv-res>summary{display:flex;flex-wrap:wrap;align-items:baseline;gap:.25em .6em;padding:.35em .75em;cursor:pointer;color:var(--fg);background:var(--panel);border-radius:0 5px 5px 0}
.tfdv-res[open]>summary{border-bottom:1px solid var(--border);border-radius:0 5px 0 0}
.tfdv-badge{display:inline-block;font-size:.8em;font-weight:600;padding:.05em .55em;border-radius:4px;white-space:nowrap;border:1px solid currentColor}
.tfdv-badge.tfdv-c-create{background:var(--create-bg)}.tfdv-badge.tfdv-c-update{background:var(--update-bg)}
.tfdv-badge.tfdv-c-delete{background:var(--delete-bg)}.tfdv-badge.tfdv-c-replace{background:var(--replace-bg)}
.tfdv-badge.tfdv-c-import,.tfdv-badge.tfdv-c-read{background:var(--import-bg)}
.tfdv-badge.tfdv-c-move,.tfdv-badge.tfdv-c-forget,.tfdv-badge.tfdv-c-noop{background:var(--neutral-bg)}
.tfdv-addr{font-family:var(--mono);font-weight:600;overflow-wrap:anywhere}
.tfdv-addr .tfdv-mod{color:var(--muted);font-weight:400}
.tfdv-sentence{color:var(--muted)}
.tfdv-keys{display:inline-flex;flex-wrap:wrap;gap:.3em;font-size:.82em;color:var(--muted)}
.tfdv-keys code{font-family:var(--mono);background:var(--update-bg);color:var(--fg);border-radius:4px;padding:0 .35em}
.tfdv-keys code.tfdv-key-rep{background:var(--delete-bg);color:var(--delete);font-weight:600}
.tfdv-stat{margin-left:auto;color:var(--muted);font-size:.85em;white-space:nowrap}
.tfdv-notes{margin:0;padding:.4em .9em 0;list-style:none;color:var(--muted);font-size:.9em}
.tfdv-notes li::before{content:"\\2139\\FE0E  "}
.tfdv-code{font-family:var(--mono);font-size:12.5px;line-height:1.55;padding:.5em 0;overflow-x:auto}
.tfdv-line{display:flex;padding:0 .75em}
.tfdv-gutter{flex:none;white-space:pre}
.tfdv-content{white-space:pre-wrap;overflow-wrap:anywhere;min-width:0}
.tfdv-l-create{background:var(--create-bg)}.tfdv-l-delete{background:var(--delete-bg)}.tfdv-l-update{background:var(--update-bg)}
.tfdv-m-create{color:var(--create);font-weight:700}.tfdv-m-delete{color:var(--delete);font-weight:700}
.tfdv-m-update{color:var(--update);font-weight:700}.tfdv-m-replace{color:var(--replace);font-weight:700}
.tfdv-s-key,.tfdv-s-p{color:var(--fg)}
.tfdv-s-str{color:var(--syntax-str)}.tfdv-s-num,.tfdv-s-bool{color:var(--syntax-num)}.tfdv-s-null{color:var(--muted)}
.tfdv-s-kw,.tfdv-s-fn{color:var(--syntax-kw)}
.tfdv-s-unk,.tfdv-s-sens{color:var(--muted);font-style:italic}
.tfdv-s-cmt{color:var(--muted);font-style:italic}
.tfdv-s-rep{color:var(--delete);font-weight:700}
.tfdv-s-arrow{color:var(--muted)}
.tfdv-s-old,.tfdv-s-old-hl{color:var(--delete)}
.tfdv-s-new,.tfdv-s-new-hl{color:var(--create)}
.tfdv-s-old-hl{background:var(--delete-hl);border-radius:2px;font-weight:700}
.tfdv-s-new-hl{background:var(--create-hl);border-radius:2px;font-weight:700}
.tfdv-empty{color:var(--muted)}
.tfdv-section{margin-top:1.5em}
.tfdv-section>summary{cursor:pointer;font-weight:600;font-size:1.1em}
.tfdv-section-note{color:var(--muted);font-size:.9em}
.tfdv-block{border:1px solid var(--border);border-radius:6px}
.tfdv-status{font-size:1.1em;font-weight:600;padding:.5em .75em;border-radius:6px;border:1px solid}
.tfdv-status-succeeded{color:var(--create);border-color:var(--create);background:var(--create-bg)}
.tfdv-status-failed{color:var(--delete);border-color:var(--delete);background:var(--delete-bg)}
.tfdv-status-incomplete{color:var(--update);border-color:var(--update);background:var(--update-bg)}
.tfdv-c-st-complete{color:var(--create)}.tfdv-c-st-errored{color:var(--delete)}
.tfdv-c-st-started{color:var(--update)}.tfdv-c-st-pending,.tfdv-c-st-unknown{color:var(--neutral)}
.tfdv-badge.tfdv-c-st-complete{background:var(--create-bg)}.tfdv-badge.tfdv-c-st-errored{background:var(--delete-bg)}
.tfdv-badge.tfdv-c-st-started{background:var(--update-bg)}
.tfdv-badge.tfdv-c-st-pending,.tfdv-badge.tfdv-c-st-unknown{background:var(--neutral-bg)}
.tfdv-id{font-family:var(--mono);font-size:.85em;color:var(--muted);overflow-wrap:anywhere}
.tfdv-pre{font-family:var(--mono);font-size:12.5px;line-height:1.55;margin:0;padding:.5em .75em;white-space:pre-wrap;overflow-wrap:anywhere}
.tfdv-diag{border:1px solid var(--delete);border-left-width:4px;border-radius:6px;margin:.6em .75em;background:var(--delete-bg)}
.tfdv-diag-warning{border-color:var(--update);background:var(--update-bg)}
.tfdv-diag>strong{display:block;padding:.4em .75em 0;color:var(--delete)}
.tfdv-diag-warning>strong{color:var(--update)}
.tfdv-diag-where{margin:0;padding:0 .75em;color:var(--muted);font-size:.9em}
.tfdv-diag-detail{border-top:1px solid var(--border)}
.tfdv-prov{margin:.6em .75em;border:1px solid var(--border);border-radius:6px;background:var(--panel)}
.tfdv-prov>p{margin:0;padding:.3em .75em;color:var(--muted);font-size:.9em;border-bottom:1px solid var(--border)}
`;

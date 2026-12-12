(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ---------- Toasts ---------- */
  function toast(msg, type = 'success') {
    const container = $('#toasts');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.textContent = msg;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 250);
    }, 2600);
  }

  /* ---------- Tabs (Hub Page Only) ---------- */
  const tabs = $$('[role="tab"]');
  if (tabs.length) {
    const activate = (id, focus) => {
      if (!tabs.some(t => t.dataset.tab === id)) id = 'image';
      tabs.forEach(t => {
        const on = t.dataset.tab === id;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      $$('[role="tabpanel"]').forEach(p => {
        p.hidden = p.id !== 'panel-' + id;
      });
      try {
        history.replaceState(null, '', '#' + id);
      } catch (e) {}
    };

    tabs.forEach((t, i) => {
      t.addEventListener('click', () => activate(t.dataset.tab));
      t.addEventListener('keydown', e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const n = (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
        activate(tabs[n].dataset.tab, true);
      });
    });
    activate(location.hash.slice(1));
  }

  /* ---------- Image Optimizer ---------- */
  const drop = $('#drop');
  if (drop) {
    const fmtBytes = b => {
      if (b < 1024) return b + ' B';
      if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
      return (b / 1048576).toFixed(2) + ' MB';
    };
    const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
    const NAME = { 'image/webp': 'WebP', 'image/jpeg': 'JPEG', 'image/png': 'PNG' };
    const im = { file: null, el: null, origUrl: null, outUrl: null, blob: null, seq: 0, timer: null };

    const panel = $('#panel-image');
    const fileInput = $('#file');
    const quality = $('#quality');
    const format = $('#format');

    // Apply page-specific presets if declared on #panel-image
    if (panel && panel.dataset.defaultFormat) {
      format.value = panel.dataset.defaultFormat;
    }
    if (panel && panel.dataset.defaultQuality) {
      quality.value = panel.dataset.defaultQuality;
      $('#qval').textContent = quality.value + '%';
    }

    drop.addEventListener('click', () => fileInput.click());
    drop.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });
    fileInput.addEventListener('click', e => e.stopPropagation());
    fileInput.addEventListener('change', () => {
      loadFile(fileInput.files[0]);
      fileInput.value = '';
    });

    ['dragenter', 'dragover'].forEach(ev =>
      drop.addEventListener(ev, e => {
        e.preventDefault();
        drop.classList.add('over');
      })
    );
    ['dragleave', 'drop'].forEach(ev =>
      drop.addEventListener(ev, e => {
        e.preventDefault();
        drop.classList.remove('over');
      })
    );
    drop.addEventListener('drop', e => loadFile(e.dataTransfer.files[0]));
    document.addEventListener('dragover', e => e.preventDefault());
    document.addEventListener('drop', e => e.preventDefault());

    function loadFile(file) {
      if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
        toast('Choose a PNG, JPG or WebP image.', 'error');
        return;
      }
      const url = URL.createObjectURL(file);
      const el = new Image();
      el.onload = () => {
        if (im.origUrl) URL.revokeObjectURL(im.origUrl);
        im.file = file;
        im.el = el;
        im.origUrl = url;
        $('#origImg').src = url;
        $('#origMeta').textContent = el.naturalWidth + '×' + el.naturalHeight + ' · ' + fmtBytes(file.size);
        $('#sizeOrig').textContent = fmtBytes(file.size);
        $('#previews').hidden = false;
        toast('Image loaded', 'info');
        optimize();
      };
      el.onerror = () => {
        URL.revokeObjectURL(url);
        toast('That image couldn’t be read. Try another file.', 'error');
      };
      el.src = url;
    }

    function optimize() {
      if (!im.el) return;
      const mime = format.value;
      const isPng = mime === 'image/png';
      $('#qval').textContent = quality.value + '%';
      quality.disabled = isPng;
      $('#pngNote').hidden = !isPng;

      const seq = ++im.seq;
      const c = document.createElement('canvas');
      c.width = im.el.naturalWidth;
      c.height = im.el.naturalHeight;
      const ctx = c.getContext('2d');
      if (mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.drawImage(im.el, 0, 0);

      c.toBlob(
        blob => {
          if (seq !== im.seq) return;
          if (!blob) {
            toast('This image couldn’t be encoded. Try a smaller file.', 'error');
            return;
          }
          if (blob.type !== mime) {
            toast('Your browser can’t encode ' + NAME[mime] + ', so it saved ' + (NAME[blob.type] || blob.type) + ' instead.', 'error');
          }
          if (im.outUrl) URL.revokeObjectURL(im.outUrl);
          im.blob = blob;
          im.outUrl = URL.createObjectURL(blob);
          $('#outImg').src = im.outUrl;
          $('#outMeta').textContent = c.width + '×' + c.height + ' · ' + fmtBytes(blob.size);
          $('#sizeOut').textContent = fmtBytes(blob.size);

          const pct = (1 - blob.size / im.file.size) * 100;
          const s = $('#saved');
          const n = $('#savedNote');
          s.classList.remove('text-zinc-500', 'text-emerald-400', 'text-amber-400');
          if (pct >= 0) {
            s.textContent = pct.toFixed(1) + '% saved';
            s.classList.add('text-emerald-400');
            n.textContent = fmtBytes(im.file.size - blob.size) + ' smaller than the original.';
          } else {
            s.textContent = Math.abs(pct).toFixed(1) + '% larger';
            s.classList.add('text-amber-400');
            n.textContent = 'Try a lower quality or WebP to reduce the size.';
          }
          $('#download').disabled = false;
        },
        mime,
        isPng ? undefined : quality.value / 100
      );
    }

    quality.addEventListener('input', () => {
      $('#qval').textContent = quality.value + '%';
      clearTimeout(im.timer);
      im.timer = setTimeout(optimize, 120);
    });
    format.addEventListener('change', optimize);

    $('#download').addEventListener('click', () => {
      if (!im.blob) return;
      const base = im.file.name.replace(/\.[^.]+$/, '') || 'image';
      const a = document.createElement('a');
      a.href = im.outUrl;
      a.download = base + '-optimized.' + (EXT[im.blob.type] || 'img');
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Download started');
    });
  }

  /* ---------- Profit & ROAS Calculator ---------- */
  const priceInput = $('#price');
  if (priceInput) {
    const ids = ['price', 'cost', 'ship', 'pack', 'fee', 'ads'];
    const val = id => {
      const el = $('#' + id);
      if (!el) return 0;
      const v = parseFloat(el.value);
      return isFinite(v) && v > 0 ? v : 0;
    };
    const cur = $('#currency');
    const money = n => new Intl.NumberFormat(undefined, { style: 'currency', currency: cur.value }).format(n);
    const pctFmt = n => n.toFixed(1) + '%';
    const COLORS = { product: '#6366f1', logistics: '#8b5cf6', fees: '#a78bfa', ads: '#d946ef', profit: '#34d399' };

    function calc() {
      const price = val('price');
      const cost = val('cost');
      const ship = val('ship');
      const pack = val('pack');
      const ads = val('ads');
      const feeAmt = (price * Math.min(val('fee'), 100)) / 100;
      const logistics = ship + pack;
      const total = cost + logistics + feeAmt + ads;
      const net = price - total;
      const margin = price > 0 ? (net / price) * 100 : 0;
      const contribution = price - cost - logistics - feeAmt;
      const be = contribution > 0 && price > 0 ? price / contribution : null;

      const netEl = $('#net');
      if (netEl) {
        netEl.textContent = money(net);
        netEl.className = 'num text-3xl font-bold ' + (net > 0 ? 'text-emerald-400' : net < 0 ? 'text-red-400' : 'text-white');
      }
      const marginEl = $('#margin');
      if (marginEl) {
        marginEl.textContent = price > 0 ? pctFmt(margin) + ' profit margin' : 'Enter a selling price';
      }

      const beEl = $('#beRoas');
      if (beEl) beEl.textContent = be ? be.toFixed(2) + 'x' : '–';

      const roasNote = $('#roasNote');
      if (roasNote) {
        let note;
        if (price <= 0) note = 'Enter a selling price to see your break-even.';
        else if (!be) note = 'Costs already exceed the price before ads, so no ROAS can break even.';
        else if (ads > 0) {
          const roas = price / ads;
          note = 'Your current ROAS is ' + roas.toFixed(2) + 'x. ' + (roas >= be ? 'Above break-even — ads are profitable.' : 'Below break-even — each ad-driven sale loses money.');
        } else {
          note = 'Your ad campaigns need a ROAS above ' + be.toFixed(2) + 'x to generate net profit.';
        }
        roasNote.textContent = note;
      }

      const bar = $('#bar');
      const legend = $('#legend');
      if (bar && legend) {
        const base = Math.max(price, total);
        const parts = [
          ['Product', cost, COLORS.product],
          ['Shipping & packaging', logistics, COLORS.logistics],
          ['Platform fee', feeAmt, COLORS.fees],
          ['Ad spend', ads, COLORS.ads],
          ['Net profit', Math.max(net, 0), COLORS.profit]
        ];
        bar.textContent = '';
        legend.textContent = '';
        parts.forEach(([name, amount, color]) => {
          const w = base > 0 ? (amount / base) * 100 : 0;
          const seg = document.createElement('div');
          seg.className = 'seg';
          seg.style.width = w + '%';
          seg.style.background = color;
          bar.appendChild(seg);

          const li = document.createElement('li');
          li.innerHTML =
            '<div class="flex items-center gap-2 text-xs text-zinc-400"><span class="inline-block h-2.5 w-2.5 rounded-sm"></span><span class="n"></span></div><p class="num text-lg text-white mt-1 a"></p><p class="num text-xs text-zinc-500 p"></p>';
          li.querySelector('span.inline-block').style.background = color;
          li.querySelector('.n').textContent = name;
          li.querySelector('.a').textContent = money(amount);
          li.querySelector('.p').textContent = (price > 0 ? pctFmt((amount / price) * 100) : '0.0%') + ' of price';
          legend.appendChild(li);
        });
      }
    }

    function setSymbol() {
      const part = new Intl.NumberFormat(undefined, { style: 'currency', currency: cur.value })
        .formatToParts(0)
        .find(p => p.type === 'currency');
      $$('.cur').forEach(s => {
        s.textContent = part ? part.value : cur.value;
      });
      const long = (part ? part.value : cur.value).length > 1;
      ids.filter(i => i !== 'fee').forEach(i => {
        const el = $('#' + i);
        if (el) el.style.paddingLeft = long ? '2.6rem' : '';
      });
    }

    ids.forEach(id => {
      const el = $('#' + id);
      if (el) el.addEventListener('input', calc);
    });
    if (cur) {
      cur.addEventListener('change', () => {
        setSymbol();
        calc();
      });
      setSymbol();
    }
    calc();
  }

  /* ---------- Text & SERP Formatter ---------- */
  const txt = $('#txt');
  if (txt) {
    let history_ = [];
    const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'up', 'via', 'vs']);

    function toTitleCase(s) {
      let first = true;
      return s.toLowerCase().replace(/\S+/g, w => {
        const bare = w.replace(/[^a-z]/g, '');
        if (!first && SMALL.has(bare)) return w;
        first = false;
        return w.replace(/[a-z\u00e0-\u00ff]/, c => c.toUpperCase());
      });
    }

    const cleanSpaces = s =>
      s
        .replace(/[^\S\n]+/g, ' ')
        .split('\n')
        .map(l => l.trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    function stats() {
      const t = txt.value;
      const len = t.length;
      const words = (t.match(/\S+/g) || []).length;
      const secs = Math.ceil((words / 200) * 60);
      $('#cChars').textContent = len.toLocaleString();
      $('#cWords').textContent = words.toLocaleString();
      $('#cRead').textContent = secs < 60 ? secs + 's' : Math.floor(secs / 60) + 'm ' + (secs % 60) + 's';

      [
        ['t', 60],
        ['m', 160]
      ].forEach(([k, max]) => {
        $('#' + k + 'Len').textContent = len + ' / ' + max;
        const bar = $('#' + k + 'Bar');
        bar.style.width = Math.min((len / max) * 100, 100) + '%';
        bar.style.background = len > max ? '#fbbf24' : '#818cf8';
      });
    }

    function apply(fn, label) {
      if (!txt.value.trim()) {
        toast('Add some text first.', 'error');
        return;
      }
      const next = fn(txt.value);
      if (next === txt.value) {
        toast('Nothing to change.', 'info');
        return;
      }
      history_.push(txt.value);
      if (history_.length > 30) history_.shift();
      txt.value = next;
      $('#undo').disabled = false;
      stats();
      toast(label);
    }

    $$('[data-act]').forEach(b =>
      b.addEventListener('click', () => {
        const a = b.dataset.act;
        if (a === 'title') apply(toTitleCase, 'Converted to Title Case');
        if (a === 'upper') apply(s => s.toUpperCase(), 'Converted to UPPERCASE');
        if (a === 'lower') apply(s => s.toLowerCase(), 'Converted to lowercase');
        if (a === 'spaces') apply(cleanSpaces, 'Extra spaces removed');
      })
    );

    $('#undo').addEventListener('click', () => {
      if (!history_.length) return;
      txt.value = history_.pop();
      $('#undo').disabled = !history_.length;
      stats();
      toast('Undone', 'info');
    });

    $('#copy').addEventListener('click', async () => {
      if (!txt.value) {
        toast('Nothing to copy yet.', 'error');
        return;
      }
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(txt.value);
        } else {
          txt.select();
          if (!document.execCommand('copy')) throw new Error('copy failed');
          txt.setSelectionRange(txt.value.length, txt.value.length);
        }
        toast('Copied to clipboard');
      } catch (e) {
        toast('Copy failed. Select the text and press Ctrl+C.', 'error');
      }
    });

    txt.addEventListener('input', stats);
    stats();
  }
})();

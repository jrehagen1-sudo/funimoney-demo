/* Funimoney on two devices (test). The TV runs the whole game; the iPad mirrors it and taps for its own player.
   Messages pass through two free public relays, so either one can fail. Nothing private is sent: only the game. */
(() => {
  const q = new URLSearchParams(location.search), JOIN = q.has('join'), root = document.documentElement;
  const local = q.get('relay'), LOCAL = /^ws:\/\/localhost:\d+$/.test(local || '') ? [local] : null;
  const RELAYS = LOCAL || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const LET = 'ABCDEFGHJKMNPQRSTUVWXYZ', rand = n => [...Array(n)].map(() => LET[Math.floor(Math.random() * LET.length)]).join('');
  const keep = (k, v) => { try { if (v !== undefined) localStorage.setItem(k, v); return localStorage.getItem(k); } catch (e) { return v || null; } };
  const topic = (code, d) => `funimoney-two/${code}/${d}`;
  let links = [];
  function link(sub, got){
    links.forEach(c => c.end(true));
    links = RELAYS.map(u => {
      const c = mqtt.connect(u, {clientId:'fm' + Math.random().toString(36).slice(2, 14), keepalive:20, reconnectPeriod:2500, connectTimeout:9000, clean:true});
      c.on('connect', () => { c.subscribe(sub); status(); });
      c.on('message', (t, m) => { if (t !== sub) return; let x; try { x = JSON.parse(m.toString()); } catch (e) { return; } if (x && typeof x === 'object') got(x); });
      c.on('close', () => status()); c.on('error', () => {});
      return c;
    });
  }
  const online = () => links.some(c => c.connected);
  const send = (t, x) => { const s = JSON.stringify(x); links.forEach(c => { if (c.connected) c.publish(t, s); }); };
  let status = () => {};

  const css = document.createElement('style');
  css.textContent = `
  .codeBox{grid-column:1/-1;order:-2;border:3px solid var(--ink);border-radius:8px;padding:8px 12px;background:#fff;color:#1b2023;font:600 15px/1.35 var(--f-body)}
  .codeBox b.code{font:800 34px/1 var(--f-mono);letter-spacing:.16em;margin-right:.1em}
  .codeBox .st{display:block;margin-top:4px}
  .padChip{font:700 13px/1.3 var(--f-body);margin:0 0 4px}
  html.join .top,html.join .nbox,html.join .rules{display:none!important}
  html.join .wrap{margin-top:0}
  html.join .prompt.mine{outline:6px solid var(--gold)}
  html.join .opts .btn{min-height:60px;font-size:19px}
  html.join .opts .btn:disabled{opacity:.45}
  @media (max-width:1000px) and (orientation:landscape){html.join .prompt{max-height:none}}
  .fsBtn{flex:none;align-self:flex-end;right:10px;bottom:10px;z-index:150;min-height:48px;padding:0 16px;border:2px solid #1b2023;border-radius:10px;background:#fff;color:#1b2023;font:700 17px/1 var(--f-body);box-shadow:0 2px 6px rgba(0,0,0,.3)}
  .fsBtn[hidden]{display:none}
  html.join,html.join body{background:#d9dedd}
  @media (orientation:landscape) and (min-width:900px){
    html.join,html.join body{height:100%;overflow:hidden;margin:0;padding:0}
    .fsBtn{position:fixed}
    html.join .wrap{display:flex;gap:12px;max-width:none;margin:0;padding:8px;box-sizing:border-box;height:100vh;height:100dvh;align-items:stretch}
    html.join .wrap>div{flex:none;width:min(calc(100vh - 16px),64vw);width:min(calc(100dvh - 16px),64vw)}
    html.join .board{box-shadow:none}
    html.join .side-panel{flex:1;min-width:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:6px 8px 66px 6px;box-sizing:border-box}
    html.join .prompt{position:static}
  }
  .turnTag{font:800 22px/1.2 var(--f-body);margin:0 0 6px}
  .joinBox{position:fixed;inset:0;z-index:200;display:grid;place-items:center;background:#1b2023;padding:20px}
  .joinBox[hidden]{display:none}
  .joinBox form{background:#fff;color:#1b2023;border-radius:14px;padding:28px;max-width:440px;width:100%;text-align:center;font:500 18px/1.4 var(--f-body)}
  .joinBox h2{margin:0 0 6px;font-size:28px}
  .joinBox input{width:100%;box-sizing:border-box;font:800 44px/1.2 var(--f-mono);letter-spacing:.2em;text-align:center;text-transform:uppercase;padding:10px;border:3px solid #1b2023;border-radius:10px;margin:12px 0;background:#fff;color:#1b2023}
  .joinBox .btn{width:100%;min-height:60px;font-size:22px}
  .joinBox p{margin:10px 0 0;min-height:1.4em}`;
  document.head.appendChild(css);

  if (JOIN) guest(); else host();

  /* =================== TV: runs the game =================== */
  function host(){
    let code = keep('fmRoom'); if (!/^[A-Z]{4}$/.test(code || '')) code = rand(4); keep('fmRoom', code);
    const epoch = rand(8); let n = 0, qn = 0, started = false, pads = new Set(), actor = null, pad = null, seen = 0, timer = 0, last = 0;
    const padOn = () => pad && Date.now() - seen < 12000;

    /* seats: TV, iPad, then bots */
    const NAMES = ['TV', 'iPad'];
    const seats0 = seatForm;
    seatForm = function(){
      const old = [...document.querySelectorAll('#seats .seat')].map(r => r.querySelector('select').value);
      seats0();
      document.querySelectorAll('#seats .seat').forEach((r, i) => {
        const s = r.querySelector('select'); s.options[0].textContent = 'Person at the TV'; s.insertAdjacentHTML('beforeend', '<option value="pad">Person on the iPad</option>');
        s.value = old[i] || 'bot';
      });
    };
    $('#nPlayers').onchange = seatForm; $('#nPlayers').value = '2'; $('#seats').innerHTML = ''; seatForm();
    document.querySelectorAll('#seats .seat').forEach((r, i) => { r.querySelector('input').value = NAMES[i]; r.querySelector('select').value = i ? 'pad' : 'human'; });
    // The Alpha buttons fill every seat with bots; here they must leave the seats alone.
    ['#preA', '#preA2'].forEach(b => { const f = $(b).onclick; $(b).onclick = e => {
      const k = $('#nPlayers').value, v = [...document.querySelectorAll('#seats select')].map(x => x.value), m = [...document.querySelectorAll('#seats input')].map(x => x.value);
      f(e); $('#nPlayers').value = k; seatForm();
      document.querySelectorAll('#seats select').forEach((x, i) => x.value = v[i]); document.querySelectorAll('#seats input').forEach((x, i) => x.value = m[i]); }; });
    $('#setupForm').insertAdjacentHTML('afterbegin', `<div class="codeBox">On the iPad, open <b>demo.funimoney.com/join</b><br>and type this code: <b class="code">${code}</b><span class="st" id="padSt"></span><button class="btn" id="go2" style="width:100%;margin-top:8px">Start the game</button></div>`);
    if ($('#tvBack')) $('#tvBack').style.visibility = 'hidden';
    $('.prompt').insertAdjacentHTML('afterbegin', '<p class="padChip" id="padChip"></p>');
    status = () => {
      const t = !online() ? 'Connecting to the internet relay…' : padOn() ? '✅ iPad connected' : `Waiting for the iPad (code ${code})`;
      $('#padSt').textContent = t; $('#padChip').textContent = pads.size || !started ? t : '';
    };

    new MutationObserver(() => { const n = $('#preNote'), t = n.textContent.replace(/ 4 bots, 4 laps\.\s*$/, ''); if (t !== n.textContent) n.textContent = t; }).observe($('#preNote'), {childList:true});
    $('#preNote').textContent += ' ';

    /* the prompt */
    const mine = () => actor && !actor.bot && pads.has(actor.id);
    function lock(){
      const box = $('#opts'), w = box.querySelector('[data-wait]'), want = started && mine() && padOn() && !S.over && box.querySelector('button:not([data-wait])');
      if (want && !w) {
        box.querySelectorAll('button').forEach(b => { b.disabled = true; b.style.display = 'none'; });
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn alt'; b.dataset.wait = 1; b.textContent = `${actor.name} is choosing on the iPad…`; b.onclick = () => {};
        box.appendChild(b); if (!root.classList.contains('tvsetup')) b.focus({preventScroll:true});
      } else if (!want && w) {
        w.remove(); box.querySelectorAll('button').forEach(b => { b.disabled = false; b.style.display = ''; });
        if (!root.classList.contains('tvsetup')) box.querySelector('button')?.focus({preventScroll:true});
      }
    }
    const choose0 = choose, say0 = say, render0 = render, card0 = renderCard, start0 = startGame;
    choose = function(a, ...r){ actor = a; const p = choose0(a, ...r); lock(); soon(); return p; };
    say = function(a, t){ actor = null; say0(a, t); soon(); };
    render = function(){ render0(); soon(); };
    renderCard = function(){ card0(); soon(); };
    startGame = function(seats, ...r){
      pads = new Set([...document.querySelectorAll('#seats select')].flatMap((s, i) => s.value === 'pad' ? [i] : []));
      actor = null; started = true; if ($('#tvBack')) $('#tvBack').style.visibility = ''; start0(seats, ...r); status(); soon();
    };
    new MutationObserver(() => { qn++; soon(); }).observe($('#opts'), {childList:true});
    ['#msg', '#dice', '#winner'].forEach(s => new MutationObserver(soon).observe($(s), {childList:true, characterData:true, subtree:true}));

    /* what the iPad sees */
    function snap(){
      const real = [...document.querySelectorAll('#opts button:not([data-wait])')], win = $('#winner .box');
      const {st, notes, ...rest} = S;
      return {t:'s', e:epoch, n:++n, to:pad, on:started, g:gid, q:qn, S:started ? {...rest, log:S.log.slice(0, 30)} : null, pads:[...pads],
        who:$('#who').textContent, col:cur().color, me:!!mine(), msg:$('#msg').textContent,
        o:real.map(b => { const c = b.cloneNode(true), r = c.querySelector('.rec'); r?.remove(); return {l:c.textContent, r:!!r, a:b.classList.contains('alt'), ok:canTap(b)}; }),
        d:[...document.querySelectorAll('#dice .die')].map(x => x.querySelectorAll('.on').length), dt:$('#dice .dtot')?.textContent || '', dc:$('#diceCap').textContent,
        w:win ? [win.querySelector('h2').textContent, ...[...win.querySelectorAll('li')].map(x => x.textContent)] : null, pz:paused || root.classList.contains('tvsetup')};
    }
    // The iPad may press its own player's buttons, and Continue after a bot's choice.
    const canTap = b => !!b.onclick && !S.over && (mine() || (!!actor && actor.bot && !b.disabled));
    function push(){ timer = 0; last = Date.now(); if (padOn()) send(topic(code, 's'), snap()); }
    function soon(){ if (!timer) timer = setTimeout(push, Math.max(30, 200 - (Date.now() - last))); }
    link(topic(code, 'c'), x => {
      if (typeof x.id !== 'string' || !/^[A-Z]{12}$/.test(x.id)) return;
      if (pad && pad !== x.id && Date.now() - seen < 45000) { if (x.t === 'hi') send(topic(code, 's'), {t:'busy', to:x.id}); return; }
      const fresh = !padOn() || pad !== x.id; pad = x.id; seen = Date.now();
      if (fresh) { status(); lock(); soon(); }
      if (x.t === 'hi') soon();
      if (x.t === 'tap' && x.e === epoch && x.q === qn && Number.isInteger(x.k)) {
        const b = document.querySelectorAll('#opts button:not([data-wait])')[x.k];
        if (b && canTap(b)) { qn++; b.onclick(); soon(); }
      }
    });
    setInterval(() => { status(); lock(); soon(); }, 3000);

    gid++; pads = new Set([1]); start0([{name:'TV', bot:false}, {name:'iPad', bot:false}], 4, true, true, false, true, {...ALPHA});
    started = false; $('#setup').open = true;
    if (isTVView()) tvSetup(true);
    status(); setTimeout(() => { $('#go2').focus({preventScroll:true}); $('.nbox').scrollTop = 0; }, 300);
  }

  /* =================== iPad: shows the game and taps =================== */
  function guest(){
    gid++; S = null; root.classList.remove('tv'); root.classList.add('join');
    let id = keep('fmPad'); if (!/^[A-Z]{12}$/.test(id || '')) id = rand(12); keep('fmPad', id);
    let code = '', ep = '', n = 0, got = 0, g = null, hostCard = '', tap = null, since = 0, optKey = '';
    document.body.insertAdjacentHTML('beforeend', `<div class="joinBox"><form><h2>Join the game</h2>Type the 4-letter code on the TV
      <input id="jc" aria-label="Code on the TV" maxlength="4" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false"><button class="btn">Join</button><p id="js" role="status"></p></form></div>`);
    $('.prompt').insertAdjacentHTML('afterbegin', '<p class="turnTag" id="tt"></p>');
    // Full screen: hides Safari's bars. Opened from the Home Screen there are no bars, so no button.
    const full = () => document.fullscreenElement || document.webkitFullscreenElement, askFull = root.requestFullscreen || root.webkitRequestFullscreen;
    if (askFull && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) {
      $('.side-panel').insertAdjacentHTML('afterbegin', '<button class="fsBtn" id="fs" type="button">⤢ Full screen</button>');
      const mark = () => { $('#fs').hidden = !!full(); setTimeout(() => { if (S) fitNames(); }, 300); };
      $('#fs').onclick = () => { try { askFull.call(root)?.catch?.(() => {}); } catch (e) {} };
      ['fullscreenchange', 'webkitfullscreenchange'].forEach(e => document.addEventListener(e, mark));
    }
    addEventListener('resize', () => setTimeout(() => { if (S) fitNames(); }, 200));
    $('#jc').value = keep('fmCode') || '';
    const box = $('.joinBox'), tell = t => { $('#js').textContent = t; };
    // Text from the relay never becomes markup.
    const clean = x => typeof x === 'string' ? x.replace(/[<>"]/g, '') : Array.isArray(x) ? x.map(clean) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k.replace(/[^\w]/g, ''), clean(v)])) : x;
    box.querySelector('form').onsubmit = e => {
      e.preventDefault(); const c = $('#jc').value.toUpperCase().replace(/[^A-Z]/g, '');
      if (c.length !== 4) { tell('The code is 4 letters.'); return; }
      code = c; keep('fmCode', c); $('#jc').blur(); got = 0; ep = ''; since = Date.now(); tell('Connecting…');
      try { navigator.wakeLock?.request('screen').catch(() => {}); } catch (_) {}
      link(topic(code, 's'), take);
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden || !code) return; hi(); try { navigator.wakeLock?.request('screen').catch(() => {}); } catch (_) {} });
    const hi = () => { if (code) send(topic(code, 'c'), {t:'hi', id}); };
    const press = () => { if (tap) send(topic(code, 'c'), {t:'tap', id, e:ep, q:tap.q, k:tap.k}); };
    status = () => { hi(); wait4(); };
    setInterval(() => { hi(); wait4(); }, 3000);
    setInterval(press, 1000);   // a tap is repeated until the TV answers, in case a message gets lost
    function wait4(){
      if (!code || !got && Date.now() - since < 7000) return;
      if (!online()) { box.hidden = false; tell('No connection. Check the Wi-Fi; still trying…'); }
      else if (Date.now() - got > 10000) { box.hidden = false; tell(got ? 'Lost the TV. Still trying…' : 'No TV game found with that code yet. Still trying…'); }
    }
    function take(m){
      if (m.to !== id) return;
      if (m.t === 'busy') { tell('Another device is already playing this game.'); since = Date.now(); return; }
      if (m.t !== 's' || !Number.isInteger(m.n)) return;
      if (m.e !== ep) { ep = m.e; n = 0; g = null; tap = null; }
      if (m.n <= n) return; n = m.n; got = Date.now(); m = clean(m);
      if (!m.on || !m.S) { box.hidden = false; tell('✅ Connected! Now press Start on the TV.'); return; }
      box.hidden = true;
      try { show(m); } catch (e) { console.error(e); }
    }
    function show(m){
      const mineCard = S && S.card; S = m.S;
      if (g !== m.g) { g = m.g; setFuni(on('t2_funi')); hostCard = ''; optKey = ''; tap = null; setLine(); buildBoard(); }
      const hc = JSON.stringify(S.card); if (hc !== hostCard) { hostCard = hc; renderCard(); } else S.card = mineCard;
      renderBoard(); renderPlayers(); renderLog();
      $('#dice').innerHTML = m.d.map(v => dieHTML(+v)).join(''); if (m.dt) $('#dice').insertAdjacentHTML('beforeend', `<b class="dtot">${esc(m.dt)}</b>`); $('#diceCap').textContent = m.dc;
      $('#who').innerHTML = m.who ? `<span class="dot" style="background:${esc(m.col)}"></span>${esc(m.who)}` : ''; $('#msg').textContent = m.msg;
      const my = m.me && m.o.length > 0; $('.prompt').classList.toggle('mine', my);
      $('#tt').textContent = S.over ? '' : m.pz ? 'Paused on the TV' : my ? '👉 Your turn: tap a choice' : m.o.some(o => o.ok) ? 'Tap to go on' : m.o.length ? 'Waiting for the TV player' : '';
      if (tap && tap.q !== m.q) tap = null;
      const key = JSON.stringify([m.q, m.o]);
      if (key !== optKey) {
        optKey = key; const b0 = $('#opts'); b0.innerHTML = '';
        m.o.forEach((o, k) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (o.a ? ' alt' : ''); b.textContent = o.l; b.disabled = !o.ok;
          if (o.r) { const t = document.createElement('span'); t.className = 'rec'; t.textContent = 'REC'; b.appendChild(t); }
          b.onclick = () => { if (tap) return; tap = {q:m.q, k}; b0.querySelectorAll('button').forEach(x => x.disabled = true); b.classList.add('picked'); press(); };
          b0.appendChild(b); });
      }
      $('#winner').innerHTML = m.w ? `<div class="winner"><div class="box"><h2>${esc(m.w[0])}</h2><ol>${m.w.slice(1).map(x => `<li>${esc(x)}</li>`).join('')}</ol><p>Start the next game on the TV.</p></div></div>` : '';
    }
  }
})();

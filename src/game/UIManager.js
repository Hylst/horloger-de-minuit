// @ts-nocheck
// Interface : écran titre, montre à gousset animée (curseur temporel local + 4 engrenages de quartiers),
// vignette de narration poétique, murmure du temps (indices) et séquence finale.
import './ui.css';
import { formatLocalTime } from './Config.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function gearPoints(teeth, rOut, rIn) {
  const pts = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    for (const [da, r] of [[0, rIn], [0.18, rIn], [0.3, rOut], [0.62, rOut], [0.74, rIn]]) {
      const ang = a + da * step;
      pts.push((Math.cos(ang) * r).toFixed(2) + ',' + (Math.sin(ang) * r).toFixed(2));
    }
  }
  return pts.join(' ');
}

function polar(cx, cy, r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
}
function arcPath(cx, cy, r, d0, d1) {
  const [x0, y0] = polar(cx, cy, r, d0);
  const [x1, y1] = polar(cx, cy, r, d1);
  const large = Math.abs(d1 - d0) > 180 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export class UIManager {
  constructor(host, cb) {
    this.host = host;
    this.cb = cb;
    this.last = {};
    this.narrationText = '';
    this.toastTimer = 0;
    this.hintTimer = 0;
    this.narrTimer = 0;
    this.build();
  }

  build() {
    const ui = document.createElement('div');
    ui.className = 'hm-ui';
    // ---- montre à gousset ----
    let ticks = '';
    for (let i = 0; i < 60; i++) {
      const big = i % 5 === 0;
      const [x0, y0] = polar(100, 100, 80, i * 6);
      const [x1, y1] = polar(100, 100, big ? 72 : 76, i * 6);
      ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${big ? '#ffe39a' : '#9c7a2a'}" stroke-width="${big ? 2.2 : 1}"/>`;
    }
    let nums = '';
    const rom = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 12; i++) {
      const [x, y] = polar(100, 100, 62, i * 30);
      nums += `<text x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle" font-size="10" font-family="Cinzel,Georgia,serif" fill="#e9c46a" opacity="0.9">${rom[i]}</text>`;
    }
    const gearPoly = gearPoints(11, 22, 17.5);
    const mkGear = (id, letter, x, y) => `<div class="hm-gear" data-q="${id}" aria-hidden="true" style="left:${x}px;top:${y}px"><svg viewBox="-24 -24 48 48"><polygon class="g-body" points="${gearPoly}"/><circle class="g-hole" r="9"/></svg><span>${letter}</span></div>`;
    ui.innerHTML = `
      <section class="hm-title" id="hm-title">
        <button class="hm-btn round hm-settings-open hm-title-settings" id="hm-settings-title" type="button" aria-label="Réglages" title="Réglages" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2"/></svg></button>
        <div class="hm-title-inner">
          <div class="hm-kicker">23 : 59 : 58</div>
          <h1 class="hm-h1">L'HORLOGER<small>DE</small>MINUIT</h1>
          <div class="hm-flourish"></div>
          <p class="hm-sub">Un village retient son souffle, deux secondes avant le jour nouveau.<br/>Toi seul peux faire glisser l'instant.</p>
          <p class="hm-objective">Brisez les quatre sceaux de glace, un par quartier, puis remontez le mécanisme au sommet de la tour.</p>
          <button class="hm-enter" id="hm-enter">ENTRER DANS L'INSTANT</button>
          <button class="hm-enter hm-enter-free" id="hm-enter-free" type="button" hidden>MINUIT LIBRE</button>
          <div class="hm-controls hm-glass hm-controls-keyboard">
            <div><b>Z</b><b>Q</b><b>S</b><b>D</b> ou flèches : marcher · <b>Clic</b> sur le sol : s'y rendre</div>
            <div><b>Clic droit</b>+glisser ou <b>A</b>/<b>E</b> (AZERTY) / <b>Q</b>/<b>E</b> (QWERTY) : tourner · <b>Molette</b> : zoom</div>
            <div><b>Espace</b> maintenu : Bulle Chronos · <b>D</b>/<b>→</b> avance · <b>Q</b>/<b>←</b> rembobine</div>
            <div><b>F</b> ou clic molette : Sablier d'Ancre · <b>Maj</b> : réglage fin</div>
          </div>
          <div class="hm-controls-touch hm-glass">
            <div><b>Toucher le sol</b> pour marcher</div>
            <div><b>Bulle</b> ouvre la Bulle Chronos, puis <b>◀</b> / <b>▶</b> rembobinent ou avancent l'instant</div>
            <div><b>Sablier</b> fige un lieu, <b>Action</b> remonte le mécanisme près de l'horloge</div>
            <div><b>Caméra</b> : boutons ⟲ ⟳ et <b>+</b> / <b>−</b> sur le bord de l'écran</div>
          </div>
          <p class="hm-credits">Jeu imaginé et dirigé par Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes générés par IA, sons synthétisés en Web Audio.</p>
        </div>
      </section>
      <div class="hm-hud" id="hm-hud">
        <div class="hm-watch-wrap" id="hm-watchwrap">
          <div class="hm-watch" id="hm-watch">
            <svg viewBox="0 0 200 200">
              <defs>
                <linearGradient id="hm-gold-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="0.45" stop-color="#e1a93a"/><stop offset="1" stop-color="#8a5c14"/></linearGradient>
                <radialGradient id="hm-face-grad" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="#1c2f78"/><stop offset="0.7" stop-color="#0d1848"/><stop offset="1" stop-color="#070d2c"/></radialGradient>
              </defs>
              <rect x="93" y="-14" width="14" height="16" rx="3" fill="url(#hm-gold-grad)" stroke="#5a3c0c"/>
              <circle cx="100" cy="-20" r="10" fill="none" stroke="url(#hm-gold-grad)" stroke-width="4"/>
              <circle cx="100" cy="100" r="98" fill="url(#hm-gold-grad)" stroke="#4a3008" stroke-width="2"/>
              <circle cx="100" cy="100" r="90" fill="none" stroke="#fff0b8" stroke-width="1.4" opacity="0.7"/>
              <circle cx="100" cy="100" r="86" fill="url(#hm-face-grad)" stroke="#4a3008" stroke-width="2"/>
              ${ticks}${nums}
              <path id="hm-arc-bg" d="${arcPath(100, 100, 50, 300, 360)}" fill="none" stroke="#6b5420" stroke-width="5" stroke-linecap="round" opacity="0.8"/>
              <path id="hm-arc" d="${arcPath(100, 100, 50, 300, 300.1)}" fill="none" stroke="#ffd36a" stroke-width="5" stroke-linecap="round"/>
              <g transform="rotate(354 100 100)"><line x1="100" y1="100" x2="100" y2="40" stroke="#c99a3a" stroke-width="3.2" stroke-linecap="round" opacity="0.55"/></g>
              <g transform="rotate(359.6 100 100)"><line x1="100" y1="100" x2="100" y2="58" stroke="#c99a3a" stroke-width="4.4" stroke-linecap="round" opacity="0.55"/></g>
              <g id="hm-hand" transform="rotate(300 100 100)"><line x1="100" y1="112" x2="100" y2="26" stroke="#fff0b8" stroke-width="2.2" stroke-linecap="round"/><circle cx="100" cy="26" r="3.6" fill="#ffd36a"/></g>
              <circle cx="100" cy="100" r="6" fill="url(#hm-gold-grad)" stroke="#4a3008"/>
              <ellipse cx="72" cy="52" rx="36" ry="14" fill="#fff" opacity="0.07" transform="rotate(-30 72 52)"/>
            </svg>
          </div>
          ${mkGear('north', 'N', 198, 56)}${mkGear('east', 'E', 198, 196)}${mkGear('south', 'S', 52, 196)}${mkGear('west', 'O', 52, 56)}
          <div class="hm-digital" id="hm-digital">23:59:58<small id="hm-dlabel">le village est en stase</small></div>
        </div>
        <div class="hm-topright">
          <div class="hm-row">
            <button class="hm-btn" id="hm-hint">MURMURE DU TEMPS · INDICE</button>
            <button class="hm-btn round" id="hm-mute" type="button" title="Son" aria-label="Couper le son" aria-pressed="false"><svg id="hm-mute-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg></button>
            <button class="hm-btn round hm-settings-open" id="hm-settings-btn" type="button" title="Réglages" aria-label="Réglages" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2"/></svg></button>
          </div>
          <div class="hm-hintcard hm-glass" id="hm-hintcard" role="status" aria-live="polite" aria-atomic="true"></div>
        </div>
        <div class="hm-toast hm-glass" id="hm-toast" role="status" aria-live="polite" aria-atomic="true"></div>
        <div class="hm-prompt hm-glass" id="hm-prompt"></div>
        <div class="hm-narration hm-glass" id="hm-narr" role="status" aria-live="polite" aria-atomic="true"></div>
        <section class="hm-bubble-panel hm-glass" id="hm-bubble-panel" aria-labelledby="hm-bubble-title" hidden>
          <div class="hm-bubble-title" id="hm-bubble-title">Objets rembobinables</div>
          <ul class="hm-bubble-list" id="hm-bubble-list"></ul>
        </section>
        <button class="hm-helphint" id="hm-helphint" type="button" aria-expanded="false">H : commandes</button>
        <div class="hm-help hm-glass" id="hm-help">
          <b>But :</b> brisez les 4 sceaux de glace (un par quartier), puis remontez le mécanisme de la tour avec <span class="hm-key">E</span>.<br/>
          <span class="hm-key">ZQSD</span> / <span class="hm-key">WASD</span> marcher · <span class="hm-key">Clic</span> aller<br/>
          <span class="hm-key">A</span><span class="hm-key">E</span> (AZERTY) / <span class="hm-key">Q</span><span class="hm-key">E</span> (QWERTY) / clic droit : tourner · <span class="hm-key">Molette</span> zoom<br/>
          <span class="hm-key">Espace</span> bulle · <span class="hm-key">D</span> avance · <span class="hm-key">Q</span> rembobine<br/>
          <span class="hm-key">Maj</span> réglage fin · <span class="hm-key">F</span> sablier · <span class="hm-key">H</span> aide<br/>
          Tactile : toucher le sol, <span class="hm-key">Bulle</span>, <span class="hm-key">◀</span> / <span class="hm-key">▶</span>, <span class="hm-key">Sablier</span>, <span class="hm-key">Action</span><br/>
          Caméra tactile : <span class="hm-key">⟲</span> <span class="hm-key">⟳</span> <span class="hm-key">+</span> <span class="hm-key">−</span> sur le bord
        </div>
      </div>
      <div class="hm-touch" id="hm-touch" role="group" aria-label="Commandes tactiles">
        <button class="hm-touch-btn hm-touch-main" id="hm-touch-bubble" type="button" aria-pressed="false">Bulle</button>
        <button class="hm-touch-btn" id="hm-touch-rewind" type="button" aria-label="Rembobiner le temps">◀</button>
        <button class="hm-touch-btn" id="hm-touch-advance" type="button" aria-label="Avancer le temps">▶</button>
        <button class="hm-touch-btn" id="hm-touch-hourglass" type="button">Sablier</button>
        <button class="hm-touch-btn hm-touch-action" id="hm-touch-action" type="button" aria-label="Remonter le mécanisme" hidden>Action</button>
      </div>
      <div class="hm-cam" id="hm-cam" role="group" aria-label="Caméra tactile">
        <button class="hm-cam-btn" data-cam="left" type="button" aria-label="Tourner la caméra à gauche">⟲</button>
        <button class="hm-cam-btn" data-cam="right" type="button" aria-label="Tourner la caméra à droite">⟳</button>
        <button class="hm-cam-btn" data-cam="in" type="button" aria-label="Zoomer la caméra">+</button>
        <button class="hm-cam-btn" data-cam="out" type="button" aria-label="Dézoomer la caméra">−</button>
      </div>
      <section class="hm-settings hm-glass" id="hm-settings" aria-label="Réglages" hidden>
        <div class="hm-settings-head">
          <span>Réglages</span>
          <button class="hm-settings-close" id="hm-settings-close" type="button" aria-label="Fermer les réglages">✕</button>
        </div>
        <label class="hm-setting" for="hm-music-volume">
          <span class="hm-setting-label">Musique</span>
          <input id="hm-music-volume" type="range" min="0" max="100" step="5" value="70">
          <output id="hm-music-out" for="hm-music-volume">70 %</output>
        </label>
        <label class="hm-setting" for="hm-sfx-volume">
          <span class="hm-setting-label">Effets</span>
          <input id="hm-sfx-volume" type="range" min="0" max="100" step="5" value="85">
          <output id="hm-sfx-out" for="hm-sfx-volume">85 %</output>
        </label>
        <div class="hm-setting hm-setting-col">
          <span class="hm-setting-label" id="hm-quality-label">Qualité graphique</span>
          <div class="hm-qbtns" role="group" aria-labelledby="hm-quality-label">
            <button class="hm-qbtn" data-quality="auto" type="button" aria-pressed="true">Auto</button>
            <button class="hm-qbtn" data-quality="low" type="button" aria-pressed="false">Basse</button>
            <button class="hm-qbtn" data-quality="high" type="button" aria-pressed="false">Haute</button>
          </div>
        </div>
        <label class="hm-setting hm-setting-check" for="hm-tilt-blur">
          <span class="hm-setting-label">Flou de miniature</span>
          <input id="hm-tilt-blur" type="checkbox" checked>
        </label>
      </section>
      <div class="hm-bars" id="hm-bars"></div>
      <div class="hm-cutmsg" id="hm-cutmsg"></div>
      <div class="hm-finale" id="hm-finale">
        <div class="hm-roman" id="hm-roman"></div>
        <div class="hm-final-text" id="hm-final-text">Minuit est passé. Le temps reprend sa danse…<br/>Joyeux Noël, Horloger.</div>
        <div class="hm-final-actions" id="hm-final-actions">
          <button class="hm-btn" id="hm-flaner" type="button" style="opacity:1">FLÂNER DANS LE VILLAGE</button>
          <button class="hm-btn" id="hm-replay" type="button" style="opacity:1">REVIVRE L'INSTANT</button>
        </div>
        <div class="hm-final-credits">Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes générés par IA, sons synthétisés en Web Audio.</div>
      </div>`;
    this.host.appendChild(ui);
    this.ui = ui;
    const q = (id) => ui.querySelector('#' + id);
    this.el = {
      title: q('hm-title'),
      enter: q('hm-enter'),
      hud: q('hm-hud'),
      watch: q('hm-watch'),
      hand: q('hm-hand'),
      arc: q('hm-arc'),
      digital: q('hm-digital'),
      dlabel: q('hm-dlabel'),
      hint: q('hm-hint'),
      mute: q('hm-mute'),
      enterFree: q('hm-enter-free'),
      settingsTitle: q('hm-settings-title'),
      settingsBtn: q('hm-settings-btn'),
      settings: q('hm-settings'),
      settingsClose: q('hm-settings-close'),
      music: q('hm-music-volume'),
      musicOut: q('hm-music-out'),
      sfx: q('hm-sfx-volume'),
      sfxOut: q('hm-sfx-out'),
      tiltBlur: q('hm-tilt-blur'),
      qbtns: [...ui.querySelectorAll('.hm-qbtn')],
      cam: q('hm-cam'),
      camBtns: [...ui.querySelectorAll('.hm-cam-btn')],
      touch: q('hm-touch'),
      touchBubble: q('hm-touch-bubble'),
      touchAction: q('hm-touch-action'),
      hintcard: q('hm-hintcard'),
      toast: q('hm-toast'),
      prompt: q('hm-prompt'),
      narr: q('hm-narr'),
      bubblePanel: q('hm-bubble-panel'),
      bubbleList: q('hm-bubble-list'),
      help: q('hm-help'),
      helphint: q('hm-helphint'),
      bars: q('hm-bars'),
      cutmsg: q('hm-cutmsg'),
      finale: q('hm-finale'),
      roman: q('hm-roman'),
      finalText: q('hm-final-text'),
      finalActions: q('hm-final-actions'),
    };
    this.gears = {};
    ui.querySelectorAll('.hm-gear').forEach((g) => (this.gears[g.dataset.q] = g));
    // le nœud texte de l'affichage numérique
    this.digitalNode = this.el.digital.firstChild;
    this.el.enter.addEventListener('click', () => this.cb.onStart && this.cb.onStart());
    this.el.enterFree.addEventListener('click', () => this.cb.onStartFree && this.cb.onStartFree());
    this.el.hint.addEventListener('click', () => this.cb.onHint && this.cb.onHint());
    this.el.mute.addEventListener('click', () => this.cb.onMute && this.cb.onMute());
    this.el.helphint.addEventListener('click', () => this.toggleHelp());
    this.el.touchBubble.addEventListener('click', () => {
      const on = this.el.touchBubble.getAttribute('aria-pressed') !== 'true';
      this.setTouchBubble(on);
      if (this.cb.onTouchBubble) this.cb.onTouchBubble(on);
    });
    const holdDir = (id, dir) => {
      const btn = q(id);
      const start = (e) => {
        e.preventDefault();
        btn.classList.add('on');
        if (this.cb.onTouchDir) this.cb.onTouchDir(dir);
      };
      const stop = () => {
        btn.classList.remove('on');
        if (this.cb.onTouchDir) this.cb.onTouchDir(0);
      };
      btn.addEventListener('pointerdown', (e) => {
        try {
          btn.setPointerCapture(e.pointerId);
        } catch (err) {
          void err;
        }
        start(e);
      });
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointercancel', stop);
      btn.addEventListener('lostpointercapture', stop);
      btn.addEventListener('keydown', (e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e);
      });
      btn.addEventListener('keyup', (e) => {
        if (e.key === ' ' || e.key === 'Enter') stop();
      });
    };
    holdDir('hm-touch-rewind', -1);
    holdDir('hm-touch-advance', 1);
    q('hm-touch-hourglass').addEventListener('click', () => this.cb.onTouchHourglass && this.cb.onTouchHourglass());
    this.el.touchAction.addEventListener('click', () => this.cb.onTouchAction && this.cb.onTouchAction());
    q('hm-flaner').addEventListener('click', () => {
      this.el.finale.classList.remove('on');
    });
    // Revivre l'instant efface la progression : un premier clic arme la
    // confirmation, un second clic dans les 5 secondes efface vraiment.
    const replayBtn = q('hm-replay');
    const resetReplay = () => {
      this.replayArmed = false;
      clearTimeout(this.replayTimer);
      replayBtn.textContent = "REVIVRE L'INSTANT";
      replayBtn.classList.remove('armed');
    };
    replayBtn.addEventListener('click', () => {
      if (!this.replayArmed) {
        this.replayArmed = true;
        replayBtn.textContent = "CONFIRMER L'EFFACEMENT ?";
        replayBtn.classList.add('armed');
        clearTimeout(this.replayTimer);
        this.replayTimer = setTimeout(resetReplay, 5000);
        return;
      }
      resetReplay();
      if (this.cb.onReplay) this.cb.onReplay();
    });
    [this.el.settingsTitle, this.el.settingsBtn].forEach((btn) => {
      btn.addEventListener('click', () => this.toggleSettings());
    });
    this.el.settingsClose.addEventListener('click', () => this.toggleSettings(false));
    this.el.music.addEventListener('input', () => {
      const v = Number(this.el.music.value) / 100;
      this.el.musicOut.textContent = `${Math.round(v * 100)} %`;
      if (this.cb.onSettings) this.cb.onSettings({ music: v });
    });
    this.el.sfx.addEventListener('input', () => {
      const v = Number(this.el.sfx.value) / 100;
      this.el.sfxOut.textContent = `${Math.round(v * 100)} %`;
      if (this.cb.onSettings) this.cb.onSettings({ sfx: v });
    });
    this.el.qbtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const quality = btn.dataset.quality;
        this.setSettings({ ...this.currentSettings, quality });
        if (this.cb.onSettings) this.cb.onSettings({ quality });
      });
    });
    if (this.el.tiltBlur) {
      this.el.tiltBlur.addEventListener('change', () => {
        const tiltBlur = this.el.tiltBlur.checked;
        this.setSettings({ ...this.currentSettings, tiltBlur });
        if (this.cb.onSettings) this.cb.onSettings({ tiltBlur });
      });
    }
    this.el.camBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.cb.onCamera) this.cb.onCamera(btn.dataset.cam);
      });
    });
    this.currentSettings = { music: 0.7, sfx: 0.85, muted: false, quality: 'auto', tiltBlur: true };
  }

  toggleSettings(force) {
    const open = typeof force === 'boolean' ? force : !this.settingsOpen;
    if (open === !!this.settingsOpen) return;
    this.settingsOpen = open;
    this.el.settings.hidden = !open;
    [this.el.settingsTitle, this.el.settingsBtn].forEach((btn) => btn.setAttribute('aria-expanded', open ? 'true' : 'false'));
    if (this.cb.onSettingsToggle) this.cb.onSettingsToggle(open);
    if (open) this.el.music.focus({ preventScroll: true });
  }

  setSettings(settings) {
    this.currentSettings = { ...this.currentSettings, ...settings };
    const music = Math.round(Math.max(0, Math.min(1, Number(this.currentSettings.music))) * 100);
    const sfx = Math.round(Math.max(0, Math.min(1, Number(this.currentSettings.sfx))) * 100);
    this.el.music.value = String(music);
    this.el.musicOut.textContent = `${music} %`;
    this.el.sfx.value = String(sfx);
    this.el.sfxOut.textContent = `${sfx} %`;
    this.el.qbtns.forEach((btn) => btn.setAttribute('aria-pressed', btn.dataset.quality === this.currentSettings.quality ? 'true' : 'false'));
    if (this.el.tiltBlur) this.el.tiltBlur.checked = this.currentSettings.tiltBlur !== false;
    this.setMuted(this.currentSettings.muted);
  }

  setFreeModeAvailable(on) {
    if (this.el.enterFree) this.el.enterFree.hidden = !on;
  }

  /* ----- états ----- */
  hideTitle() {
    this.el.title.classList.add('hidden');
    this.el.hud.classList.add('on');
    this.el.touch.classList.add('on');
    this.el.cam.classList.add('on');
    this.toggleSettings(false);
    this.el.title.style.pointerEvents = 'none';
    this.el.enter.style.pointerEvents = 'none';
    setTimeout(() => (this.el.title.style.display = 'none'), 1800);
  }

  setMuted(m) {
    this.el.mute.setAttribute('aria-label', m ? 'Activer le son' : 'Couper le son');
    this.el.mute.setAttribute('aria-pressed', m ? 'true' : 'false');
    this.el.mute.innerHTML = m
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  }

  toggleHelp() {
    const open = this.el.help.classList.toggle('show');
    this.el.helphint.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  setTouchBubble(on) {
    const btn = this.el.touchBubble;
    if (!btn) return;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.classList.toggle('on', !!on);
  }

  setActionAvailable(on) {
    const btn = this.el.touchAction;
    if (!btn || this.last.actionAvailable === on) return;
    this.last.actionAvailable = on;
    btn.hidden = !on;
  }

  setHintReady(ready) {
    if (this.last.hintReady === ready) return;
    this.last.hintReady = ready;
    this.el.hint.classList.toggle('ready', ready);
  }

  showHint(text, ms = 11000) {
    this.el.hintcard.textContent = text;
    this.el.hintcard.classList.add('show');
    clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => this.el.hintcard.classList.remove('show'), ms);
  }

  setNarration(text) {
    if (text === this.narrationText) return;
    this.narrationText = text;
    clearTimeout(this.narrTimer);
    if (!text) {
      this.el.narr.classList.remove('show');
      return;
    }
    // fondu croisé doux
    this.el.narr.classList.remove('show');
    this.narrTimer = setTimeout(() => {
      this.el.narr.textContent = text;
      this.el.narr.classList.add('show');
    }, 380);
  }

  toast(text, ms = 3400) {
    const t = this.el.toast;
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  setPrompt(html) {
    if (this.last.prompt === html) return;
    this.last.prompt = html;
    if (html) this.el.prompt.innerHTML = html;
    this.el.prompt.classList.toggle('show', !!html);
  }

  cutscene(on, text = '') {
    this.el.bars.classList.toggle('on', on);
    this.el.cutmsg.textContent = text || this.el.cutmsg.textContent;
    this.el.cutmsg.classList.toggle('show', on && !!text);
  }

  setGear(id, on) {
    const g = this.gears[id];
    if (g) g.classList.toggle('on', on);
  }

  /* ----- finale ----- */
  finaleStart() {
    this.el.finale.classList.add('on');
    this.el.help.classList.remove('show');
  }
  finaleCount(n) {
    this.el.roman.textContent = ROMAN[Math.min(11, n - 1)];
    this.el.roman.classList.remove('pulse');
    void this.el.roman.offsetWidth;
    this.el.roman.classList.add('pulse');
  }
  finaleEnd() {
    this.el.roman.textContent = 'MINUIT';
    this.el.finalText.classList.add('show');
    this.el.finalActions.classList.add('show');
  }

  /**
   * Mise à jour par frame.
   * s : { bubble, localT, label, count, hourglass, solved[4], timeFrozen }
   */
  update(s) {
    const L = this.last;
    if (s.bubble !== L.bubble) {
      L.bubble = s.bubble;
      this.el.watch.classList.toggle('active', s.bubble);
    }
    const showLocal = s.bubble && s.localT != null;
    if (showLocal) {
      const t = Math.round(s.localT * 1000) / 1000;
      if (L.mode !== 'local' || t !== L.t) {
        L.mode = 'local';
        L.t = t;
        const ang = 300 + 60 * t;
        this.el.hand.setAttribute('transform', `rotate(${ang.toFixed(2)} 100 100)`);
        this.el.arc.setAttribute('d', arcPath(100, 100, 50, 300, Math.max(300.2, ang)));
        this.digitalNode.nodeValue = formatLocalTime(t);
      }
      const lab = s.label + (s.count > 1 ? ` · ${s.count} objets` : '');
      if (lab !== L.label) {
        L.label = lab;
        this.el.dlabel.textContent = lab;
      }
    } else {
      const mode = s.final ? 'final' : s.bubble ? 'empty' : 'stase';
      const solvedCount = Array.isArray(s.solved) ? s.solved.filter(Boolean).length : 0;
      const staseLabel = solvedCount >= 4 ? '4/4 sceaux · monte à la tour' : `le village est en stase · ${solvedCount}/4 sceaux`;
      if (L.mode !== mode || L.staseLabel !== staseLabel) {
        L.mode = mode;
        L.label = null;
        L.staseLabel = staseLabel;
        this.el.hand.setAttribute('transform', mode === 'final' ? 'rotate(360 100 100)' : 'rotate(300 100 100)');
        this.el.arc.setAttribute('d', arcPath(100, 100, 50, 300, mode === 'final' ? 360 : 300.2));
        this.digitalNode.nodeValue = mode === 'final' ? '00:00:00' : '23:59:58';
        this.el.dlabel.textContent = mode === 'final' ? 'le temps danse à nouveau' : mode === 'empty' ? 'rien dans la bulle' : staseLabel;
      }
    }
    // Objets rembobinables a portee : nom et etat, lisibles sans distinction de couleur.
    const list = Array.isArray(s.entities) ? s.entities : [];
    const listKey = list.map((e) => `${e.id}:${e.label}:${e.state}:${e.anchored ? 1 : 0}`).join('|');
    if (listKey !== L.bubbleListKey) {
      L.bubbleListKey = listKey;
      this.el.bubblePanel.hidden = list.length === 0;
      if (list.length) {
        const ul = this.el.bubbleList;
        ul.textContent = '';
        for (const item of list) {
          const li = document.createElement('li');
          const name = document.createElement('span');
          name.className = 'hm-bubble-name';
          name.textContent = item.label;
          li.append(name);
          if (item.state) {
            const st = document.createElement('span');
            st.className = 'hm-bubble-state';
            st.textContent = item.state;
            li.append(st);
          }
          if (item.anchored) {
            const tag = document.createElement('span');
            tag.className = 'hm-bubble-tag';
            tag.textContent = 'figé par le sablier';
            li.append(tag);
          }
          ul.append(li);
        }
      }
    }

    const ids = ['north', 'east', 'south', 'west'];
    for (let i = 0; i < 4; i++) {
      const v = !!s.solved[i];
      if (L['g' + i] !== v) {
        L['g' + i] = v;
        this.setGear(ids[i], v);
      }
    }
  }
}

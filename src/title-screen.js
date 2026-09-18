import { audio } from './audio.js';

// =============================================================================
// VIRTUOFFICE TITLE SCREEN
// -----------------------------------------------------------------------------
// Standalone opening screen module with office-life visual ornaments.
// Responsibilities:
// 1. Show the game title before any level starts.
// 2. Ask the participant/player for their name.
// 3. Offer MAINkan and KELUAR from the opening menu.
// 4. Unlock BGM/SFX from a valid user gesture.
// =============================================================================

const TITLE_STYLE_ID = 'virtuoffice-title-style';
const TITLE_ROOT_ID = 'virtuoffice-title-screen';

function installStyles() {
  if (document.getElementById(TITLE_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = TITLE_STYLE_ID;
  style.textContent = `
    body.virtuoffice-title-active #hud,
    body.virtuoffice-title-active #VRButton,
    body.virtuoffice-title-active #audioBtn {
      visibility: hidden !important;
      pointer-events: none !important;
    }

    #${TITLE_ROOT_ID} {
      position: fixed;
      inset: 0;
      z-index: 10000;
      display: grid;
      place-items: center;
      padding: 24px;
      overflow: auto;
      color: #f7f9fc;
      background:
        radial-gradient(circle at 77% 17%, rgba(43, 138, 138, .24), transparent 28%),
        radial-gradient(circle at 18% 84%, rgba(62, 99, 168, .28), transparent 34%),
        linear-gradient(135deg, #050a16 0%, #0a1427 48%, #111d31 100%);
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    #${TITLE_ROOT_ID}::before {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: .28;
      background-image:
        linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
      background-size: 42px 42px;
      mask-image: linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent);
    }

    .vo-office-backdrop {
      position: absolute;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
      opacity: .82;
    }

    .vo-office-backdrop svg {
      position: absolute;
      inset: auto 0 0 0;
      width: 100%;
      height: min(62vh, 620px);
      filter: drop-shadow(0 -20px 70px rgba(0,0,0,.18));
    }

    .vo-floating-note {
      position: absolute;
      display: grid;
      place-items: center;
      width: 52px;
      height: 52px;
      border: 1px solid rgba(255,255,255,.10);
      border-radius: 15px;
      background: rgba(255,255,255,.045);
      backdrop-filter: blur(8px);
      color: rgba(255,255,255,.45);
      font-size: 25px;
      animation: voFloat 5.2s ease-in-out infinite;
    }
    .vo-floating-note.n1 { left: 7%; top: 14%; animation-delay: -.8s; }
    .vo-floating-note.n2 { right: 8%; top: 11%; animation-delay: -2.1s; }
    .vo-floating-note.n3 { right: 6%; bottom: 18%; animation-delay: -3.3s; }
    .vo-floating-note.n4 { left: 5%; bottom: 22%; animation-delay: -1.7s; }
    @keyframes voFloat { 50% { transform: translateY(-10px) rotate(2deg); } }

    .vo-title-card {
      position: relative;
      z-index: 2;
      width: min(760px, 100%);
      padding: clamp(30px, 6vw, 58px);
      border: 1px solid rgba(255,255,255,.17);
      border-radius: 26px;
      background: linear-gradient(145deg, rgba(7,13,28,.90), rgba(13,23,42,.82));
      backdrop-filter: blur(20px);
      box-shadow: 0 30px 110px rgba(0,0,0,.50), inset 0 1px 0 rgba(255,255,255,.05);
      text-align: center;
    }

    .vo-title-badge {
      width: fit-content;
      margin: 0 auto 16px;
      padding: 7px 11px;
      border: 1px solid rgba(125,211,252,.22);
      border-radius: 999px;
      background: rgba(14,165,233,.08);
      color: #7dd3fc;
      font-size: 10px;
      font-weight: 900;
      letter-spacing: .18em;
      text-transform: uppercase;
    }

    .vo-title-heading {
      margin: 0;
      font-size: clamp(38px, 7vw, 72px);
      line-height: .96;
      letter-spacing: -.048em;
      font-weight: 950;
      text-shadow: 0 12px 38px rgba(0,0,0,.30);
    }

    .vo-title-heading span {
      display: block;
      margin-top: 10px;
      color: rgba(255,255,255,.72);
      font-size: .45em;
      letter-spacing: -.01em;
      font-weight: 700;
    }

    .vo-title-copy {
      max-width: 560px;
      margin: 22px auto 0;
      color: rgba(238,244,255,.73);
      font-size: 14px;
      line-height: 1.65;
    }

    .vo-office-chips {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 7px;
      margin-top: 18px;
    }
    .vo-office-chips span {
      padding: 6px 9px;
      border-radius: 7px;
      background: rgba(255,255,255,.055);
      border: 1px solid rgba(255,255,255,.075);
      color: rgba(255,255,255,.56);
      font-size: 10px;
      letter-spacing: .05em;
    }

    .vo-player-form {
      width: min(460px, 100%);
      margin: 30px auto 0;
      text-align: left;
    }

    .vo-player-form label {
      display: block;
      margin: 0 0 9px;
      color: rgba(255,255,255,.82);
      font-size: 11px;
      font-weight: 900;
      letter-spacing: .12em;
      text-transform: uppercase;
    }

    .vo-name-input {
      width: 100%;
      height: 52px;
      padding: 0 16px;
      outline: none;
      border: 1px solid rgba(255,255,255,.18);
      border-radius: 11px;
      background: rgba(255,255,255,.08);
      color: #fff;
      font: inherit;
      font-size: 16px;
      transition: border-color .18s ease, background .18s ease, box-shadow .18s ease;
    }

    .vo-name-input::placeholder { color: rgba(255,255,255,.34); }
    .vo-name-input:focus {
      border-color: rgba(125,211,252,.78);
      background: rgba(255,255,255,.11);
      box-shadow: 0 0 0 4px rgba(125,211,252,.11);
    }

    .vo-menu-actions {
      display: grid;
      grid-template-columns: 1fr .42fr;
      gap: 10px;
      margin-top: 12px;
    }

    .vo-play-button,
    .vo-exit-button {
      min-height: 52px;
      border-radius: 11px;
      cursor: pointer;
      font: inherit;
      font-size: 13px;
      font-weight: 950;
      letter-spacing: .08em;
      text-transform: uppercase;
      transition: transform .15s ease, opacity .15s ease, box-shadow .15s ease, background .15s ease;
    }

    .vo-play-button {
      border: 0;
      background: #f7f9fc;
      color: #111827;
      box-shadow: 0 10px 28px rgba(0,0,0,.24);
    }
    .vo-exit-button {
      border: 1px solid rgba(255,255,255,.14);
      background: rgba(255,255,255,.055);
      color: rgba(255,255,255,.82);
    }

    .vo-play-button:hover, .vo-exit-button:hover { transform: translateY(-1px); }
    .vo-play-button:active, .vo-exit-button:active { transform: translateY(1px); }
    .vo-play-button:disabled { cursor: not-allowed; opacity: .42; transform: none; }
    .vo-exit-button:hover { background: rgba(194,96,61,.18); border-color: rgba(248,113,113,.28); }

    .vo-name-error {
      min-height: 20px;
      margin: 8px 2px 0;
      color: #fca5a5;
      font-size: 12px;
    }

    .vo-audio-note {
      margin-top: 16px;
      color: rgba(255,255,255,.42);
      font-size: 10px;
      letter-spacing: .05em;
    }

    .vo-title-footer {
      margin-top: 22px;
      color: rgba(255,255,255,.38);
      font-size: 10px;
      letter-spacing: .13em;
      text-transform: uppercase;
    }

    @media (max-width: 600px) {
      #${TITLE_ROOT_ID} { padding: 14px; }
      .vo-title-card { padding: 30px 22px; border-radius: 18px; }
      .vo-title-copy { font-size: 13px; }
      .vo-menu-actions { grid-template-columns: 1fr; }
      .vo-office-backdrop svg { height: 46vh; }
      .vo-floating-note { display: none; }
    }

    @media (prefers-reduced-motion: reduce) {
      .vo-floating-note { animation: none; }
    }
  `;
  document.head.appendChild(style);
}

function sanitizePlayerName(value) {
  return value.trim().replace(/\s+/g, ' ').slice(0, 40);
}

function officeBackdropMarkup() {
  return `
    <div class="vo-office-backdrop" aria-hidden="true">
      <div class="vo-floating-note n1">☕</div>
      <div class="vo-floating-note n2">▣</div>
      <div class="vo-floating-note n3">⌨</div>
      <div class="vo-floating-note n4">✦</div>
      <svg viewBox="0 0 1600 620" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="voFloor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#1b2940" stop-opacity=".5"/>
            <stop offset="1" stop-color="#08111f" stop-opacity=".96"/>
          </linearGradient>
          <linearGradient id="voWindow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#3e63a8" stop-opacity=".42"/>
            <stop offset="1" stop-color="#2b8a8a" stop-opacity=".10"/>
          </linearGradient>
        </defs>
        <rect x="0" y="220" width="1600" height="400" fill="url(#voFloor)"/>
        <g opacity=".45" stroke="#91a4c2" stroke-width="3" fill="url(#voWindow)">
          <rect x="70" y="36" width="315" height="285" rx="8"/>
          <rect x="1210" y="40" width="320" height="282" rx="8"/>
          <path d="M175 36v285M280 36v285M1318 40v282M1425 40v282"/>
          <path d="M70 178h315M1210 180h320"/>
        </g>
        <g fill="#a7bad7" opacity=".13">
          <rect x="92" y="218" width="48" height="103"/><rect x="150" y="174" width="66" height="147"/>
          <rect x="228" y="231" width="50" height="90"/><rect x="292" y="192" width="72" height="129"/>
          <rect x="1232" y="205" width="54" height="117"/><rect x="1298" y="154" width="63" height="168"/>
          <rect x="1376" y="224" width="48" height="98"/><rect x="1438" y="183" width="70" height="139"/>
        </g>
        <!-- left workstation -->
        <g transform="translate(88 300)" opacity=".64">
          <rect x="0" y="112" width="360" height="26" rx="8" fill="#8b6849"/>
          <rect x="30" y="138" width="18" height="138" fill="#526173"/>
          <rect x="314" y="138" width="18" height="138" fill="#526173"/>
          <rect x="115" y="30" width="142" height="88" rx="8" fill="#111827" stroke="#7286a4" stroke-width="4"/>
          <rect x="130" y="44" width="112" height="60" rx="4" fill="#2b8a8a" opacity=".22"/>
          <rect x="180" y="118" width="14" height="35" fill="#617084"/><rect x="150" y="151" width="74" height="8" rx="4" fill="#617084"/>
          <rect x="268" y="77" width="38" height="58" rx="8" fill="#dbe7f6" opacity=".55"/>
          <path d="M286 75c-18-24 12-30 8-46M282 77c10-28-19-28-12-49" fill="none" stroke="#68a86b" stroke-width="10" stroke-linecap="round"/>
          <rect x="65" y="162" width="80" height="75" rx="12" fill="#26364e"/>
          <path d="M75 238v55M136 238v55M78 265h55" stroke="#51627a" stroke-width="12" stroke-linecap="round"/>
        </g>
        <!-- right workstation and shelf -->
        <g transform="translate(1125 298)" opacity=".62">
          <rect x="0" y="118" width="390" height="24" rx="8" fill="#8b6849"/>
          <rect x="36" y="142" width="18" height="135" fill="#526173"/><rect x="336" y="142" width="18" height="135" fill="#526173"/>
          <rect x="82" y="42" width="150" height="92" rx="8" fill="#111827" stroke="#7286a4" stroke-width="4"/>
          <rect x="98" y="56" width="118" height="63" rx="4" fill="#3e63a8" opacity=".25"/>
          <rect x="144" y="134" width="16" height="31" fill="#617084"/><rect x="116" y="163" width="72" height="8" rx="4" fill="#617084"/>
          <rect x="255" y="76" width="78" height="58" rx="5" fill="#67778b"/>
          <rect x="266" y="63" width="55" height="25" rx="4" fill="#eef4ff" opacity=".55"/>
        </g>
        <g transform="translate(790 330)" opacity=".40">
          <rect x="-115" y="0" width="230" height="18" rx="7" fill="#53647b"/>
          <rect x="-106" y="-70" width="82" height="58" rx="5" fill="#26364e"/>
          <rect x="-15" y="-90" width="58" height="78" rx="5" fill="#26364e"/>
          <rect x="52" y="-56" width="54" height="44" rx="5" fill="#26364e"/>
          <path d="M-60 0v170M65 0v170" stroke="#53647b" stroke-width="13"/>
        </g>
      </svg>
    </div>`;
}

/**
 * Mounts the VirtuOffice opening screen.
 * @param {{ onPlay?: (playerName: string) => void, onExit?: () => void }} options
 * @returns {{ destroy: () => void }}
 */
export function mountTitleScreen({ onPlay, onExit } = {}) {
  installStyles();

  const existing = document.getElementById(TITLE_ROOT_ID);
  if (existing) existing.remove();

  document.body.classList.add('virtuoffice-title-active');

  const root = document.createElement('section');
  root.id = TITLE_ROOT_ID;
  root.setAttribute('aria-label', 'Halaman judul VirtuOffice');
  root.innerHTML = `
    ${officeBackdropMarkup()}
    <div class="vo-title-card">
      <div class="vo-title-badge">Serious Game · FPS / WebXR</div>
      <h1 class="vo-title-heading">
        VirtuOffice
        <span>- Hari Pertamamu</span>
      </h1>
      <p class="vo-title-copy">
        Masuki hari kerja virtual pertamamu. Jelajahi ruang kantor, selesaikan 12 task secara berurutan, dan lihat ringkasan kecenderungan aktivitas pada akhir permainan.
      </p>
      <div class="vo-office-chips" aria-hidden="true">
        <span>WORKSTATION</span><span>TEAMWORK</span><span>PROBLEM SOLVING</span><span>OFFICE LIFE</span>
      </div>

      <form class="vo-player-form" novalidate>
        <label for="vo-player-name">Nama pemain</label>
        <input
          id="vo-player-name"
          class="vo-name-input"
          type="text"
          inputmode="text"
          autocomplete="name"
          maxlength="40"
          placeholder="Masukkan nama Anda"
          aria-describedby="vo-name-error"
        />
        <div class="vo-menu-actions">
          <button class="vo-play-button" type="submit" disabled>Mainkan</button>
          <button class="vo-exit-button" type="button">Keluar</button>
        </div>
        <div id="vo-name-error" class="vo-name-error" aria-live="polite"></div>
      </form>

      <div class="vo-audio-note">♫ BGM aktif setelah interaksi pertama. Sound effect mengikuti setiap aksi pemain.</div>
      <div class="vo-title-footer">12 Level · 6 Dimensi RIASEC · Single Player</div>
    </div>
  `;
  document.body.appendChild(root);

  const form = root.querySelector('.vo-player-form');
  const input = root.querySelector('.vo-name-input');
  const playButton = root.querySelector('.vo-play-button');
  const exitButton = root.querySelector('.vo-exit-button');
  const error = root.querySelector('.vo-name-error');

  const previousName = sessionStorage.getItem('virtuoffice.playerName') || '';
  if (previousName) {
    input.value = previousName;
    playButton.disabled = false;
  }

  function validate() {
    const name = sanitizePlayerName(input.value);
    playButton.disabled = name.length < 2;
    error.textContent = input.value.length && name.length < 2
      ? 'Nama minimal terdiri dari 2 karakter.'
      : '';
    return name;
  }

  input.addEventListener('input', validate);

  const activateAudioOnce = async () => {
    await audio.unlock();
    audio.startBgm();
    root.removeEventListener('pointerdown', activateAudioOnce);
    root.removeEventListener('keydown', activateAudioOnce);
  };
  root.addEventListener('pointerdown', activateAudioOnce, { once: true });
  root.addEventListener('keydown', activateAudioOnce, { once: true });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const playerName = validate();
    if (playerName.length < 2) {
      input.focus();
      return;
    }

    sessionStorage.setItem('virtuoffice.playerName', playerName);
    await audio.unlock();
    audio.playSfx('ui_click');
    audio.startBgm();

    if (typeof onPlay === 'function') onPlay(playerName);
    destroy();
  });

  exitButton.addEventListener('click', async () => {
    await audio.unlock();
    if (typeof onExit === 'function') onExit();
    else {
      audio.playSfx('ui_cancel');
      window.location.replace('about:blank');
    }
  });

  function destroy() {
    root.remove();
    document.body.classList.remove('virtuoffice-title-active');
  }

  requestAnimationFrame(() => input.focus());
  return { destroy };
}

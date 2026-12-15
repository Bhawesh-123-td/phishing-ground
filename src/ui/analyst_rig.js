/**
 * Articulated 2D Skeletal SVG Rig & 16-Beat Opening Sequence for Cris (Night Analyst).
 *
 * Preserves Cris's appearance from public/assets/character-analyst.jpg:
 *   - dark tousled curly hair, warm tan complexion, dark eyes, black crew-neck T-shirt.
 * Hierarchical transformable limbs:
 *   - Chair, Root Body, Torso, Head, Eyes (pupils), Eyelids (blinking),
 *     Left Upper Arm -> Forearm -> Hand, Right Upper Arm -> Forearm -> Hand,
 *     Monitor Glow, Incoming Notification Flag.
 */

import { playBootHum, playPing, playTypingBurst } from '../game/sfx.js';

export function renderAnalystRigSvg(idPrefix = 'rig') {
  return `
    <svg id="${idPrefix}-svg" class="analyst-rig-svg" viewBox="0 0 320 230" role="img" aria-label="Cris seated at the investigation workstation">
      <defs>
        <linearGradient id="${idPrefix}-monGlowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55" />
          <stop offset="100%" stop-color="#0284c7" stop-opacity="0.06" />
        </linearGradient>
        <linearGradient id="${idPrefix}-deskGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#1e293b" />
          <stop offset="100%" stop-color="#0b1220" />
        </linearGradient>
        <linearGradient id="${idPrefix}-skinGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#d89b5e" />
          <stop offset="100%" stop-color="#b7773c" />
        </linearGradient>
      </defs>

      <g id="${idPrefix}-cam">
        <!-- Ambient Workstation Backdrop -->
        <rect x="0" y="0" width="320" height="230" rx="14" fill="#060c18" />
        <ellipse cx="160" cy="184" rx="125" ry="26" fill="#02050c" opacity="0.85" />

        <!-- Monitor / Workstation Glow behind Desk -->
        <g id="${idPrefix}-monitor-group">
          <rect x="74" y="24" width="150" height="90" rx="7" fill="#0a1222" stroke="#334155" stroke-width="3" />
          <rect id="${idPrefix}-monitor-screen" x="80" y="30" width="138" height="78" rx="4" fill="#09162b" opacity="0.2" />
          <path id="${idPrefix}-monitor-cone" d="M80 108 L40 176 L256 176 L218 108 Z" fill="url(#${idPrefix}-monGlowGrad)" opacity="0" />
          <rect x="139" y="114" width="20" height="24" fill="#1e293b" />
          <rect x="122" y="136" width="54" height="6" rx="3" fill="#334155" />
          <!-- Alert beacon on screen -->
          <g id="${idPrefix}-notify-badge" opacity="0">
            <rect x="96" y="46" width="106" height="24" rx="5" fill="#450a1a" stroke="#fb7185" stroke-width="1.5" />
            <circle cx="108" cy="58" r="4" fill="#fb7185" />
            <rect x="118" y="54" width="70" height="4" rx="2" fill="#fecdd3" />
            <rect x="118" y="61" width="46" height="3" rx="1.5" fill="#fda4af" opacity="0.7" />
          </g>
        </g>

        <!-- Swivel Office Chair -->
        <g id="${idPrefix}-chair">
          <rect x="148" y="164" width="12" height="34" fill="#1e293b" />
          <path d="M114 202 L154 194 L194 202" stroke="#334155" stroke-width="5" stroke-linecap="round" fill="none" />
          <circle cx="114" cy="204" r="4" fill="#475569" />
          <circle cx="194" cy="204" r="4" fill="#475569" />
          <!-- Chair backrest & seat -->
          <rect x="116" y="88" width="76" height="72" rx="12" fill="#111827" stroke="#334155" stroke-width="2" />
          <rect x="112" y="156" width="84" height="14" rx="6" fill="#1e293b" />
        </g>

        <!-- Articulated Cris Character -->
        <g id="${idPrefix}-body">
          <g id="${idPrefix}-torso">
            <!-- Neck -->
            <rect x="147" y="96" width="18" height="18" rx="6" fill="url(#${idPrefix}-skinGrad)" />
            <!-- Black Crew-Neck T-Shirt Torso -->
            <path d="M118 112 C122 104, 190 104, 194 112 L198 168 L114 168 Z" fill="#111318" stroke="#262933" stroke-width="1.5" />
            <path d="M142 108 Q156 120 170 108" fill="none" stroke="#2a2e39" stroke-width="2" />
          </g>

          <!-- Head, Hair, Eyes & Eyelids -->
          <g id="${idPrefix}-head">
            <!-- Ears -->
            <ellipse cx="132" cy="76" rx="4.5" ry="7" fill="#c08046" />
            <ellipse cx="180" cy="76" rx="4.5" ry="7" fill="#c08046" />
            <!-- Jaw / Face -->
            <path d="M134 56 C134 40, 178 40, 178 56 L178 78 C178 93, 165 103, 156 103 C147 103, 134 93, 134 78 Z" fill="url(#${idPrefix}-skinGrad)" />
            <!-- Shadow side matching reference portrait -->
            <path d="M158 50 L178 56 L178 78 C178 92, 167 101, 158 102 Z" fill="#985d2a" opacity="0.26" />

            <!-- Eyes + Pupils -->
            <g id="${idPrefix}-eyes">
              <ellipse cx="146" cy="74" rx="4.6" ry="3.2" fill="#f8fafc" />
              <ellipse cx="166" cy="74" rx="4.6" ry="3.2" fill="#f8fafc" />
              <circle id="${idPrefix}-pupil-l" cx="145.6" cy="74" r="2.2" fill="#111827" />
              <circle id="${idPrefix}-pupil-r" cx="165.6" cy="74" r="2.2" fill="#111827" />
              <circle cx="144.8" cy="73.2" r="0.7" fill="#ffffff" />
              <circle cx="164.8" cy="73.2" r="0.7" fill="#ffffff" />
            </g>

            <!-- Eyelids (scaleY animated for blinks) -->
            <g id="${idPrefix}-eyelids">
              <rect x="140.5" y="70" width="11" height="8" rx="2" fill="#c4864b" />
              <rect x="160.5" y="70" width="11" height="8" rx="2" fill="#c4864b" />
            </g>

            <!-- Eyebrows & Nose / Focused Mouth -->
            <path d="M139 67 Q146 65 152 67.5" stroke="#18181b" stroke-width="2" stroke-linecap="round" fill="none" />
            <path d="M160 67.5 Q166 65 173 67" stroke="#18181b" stroke-width="2" stroke-linecap="round" fill="none" />
            <path d="M156 76 L154.5 84 L157.5 85" stroke="#8c5424" stroke-width="1.4" stroke-linecap="round" fill="none" />
            <path id="${idPrefix}-mouth" d="M150 92 Q156 93 162 92" stroke="#7c4720" stroke-width="1.7" stroke-linecap="round" fill="none" />

            <!-- Tousled Dark Curly Hair matching Cris photo -->
            <path
              d="M128 70 C122 52, 132 32, 149 28 C162 23, 182 29, 187 46 C192 58, 187 72, 181 74 C180 62, 174 54, 166 53 C158 56, 149 52, 144 56 C137 56, 134 65, 132 73 Z"
              fill="#11131a"
            />
            <path
              d="M136 39 Q146 31 156 36 Q167 30 177 39 M131 53 Q138 45 147 50 M169 47 Q179 44 184 54"
              stroke="#242938"
              stroke-width="2.2"
              stroke-linecap="round"
              fill="none"
            />
          </g>

          <!-- Desk Surface in Foreground -->
          <rect x="28" y="160" width="264" height="16" rx="5" fill="url(#${idPrefix}-deskGrad)" stroke="#334155" stroke-width="1.5" />
          <!-- Wireless Keyboard -->
          <rect x="92" y="154" width="90" height="9" rx="2.5" fill="#0f172a" stroke="#475569" stroke-width="1" />
          <!-- Glowing Blue Mouse -->
          <ellipse cx="222" cy="157" rx="13" ry="6" fill="#0f172a" stroke="#38bdf8" stroke-width="1.6" />
          <ellipse cx="222" cy="156" rx="6" ry="2.2" fill="#38bdf8" opacity="0.55" />

          <!-- Left Articulated Arm (Shoulder -> Upper Arm -> Forearm -> Hand) -->
          <g id="${idPrefix}-arm-l">
            <rect x="112" y="114" width="16" height="32" rx="7" fill="#171a22" />
            <g id="${idPrefix}-forearm-l">
              <rect x="114" y="140" width="12" height="22" rx="5.5" fill="url(#${idPrefix}-skinGrad)" />
              <g id="${idPrefix}-hand-l">
                <ellipse cx="122" cy="160" rx="7" ry="4.5" fill="#d39356" />
              </g>
            </g>
          </g>

          <!-- Right Articulated Arm (Shoulder -> Upper Arm -> Forearm -> Hand) -->
          <g id="${idPrefix}-arm-r">
            <rect x="184" y="114" width="16" height="32" rx="7" fill="#171a22" />
            <g id="${idPrefix}-forearm-r">
              <rect x="186" y="140" width="12" height="22" rx="5.5" fill="url(#${idPrefix}-skinGrad)" />
              <g id="${idPrefix}-hand-r">
                <ellipse cx="192" cy="160" rx="7" ry="4.5" fill="#d39356" />
              </g>
            </g>
          </g>
        </g>
      </g>
    </svg>
  `;
}

export class AnalystRigController {
  constructor(idPrefix = 'rig', { reducedMotion = false } = {}) {
    this.idPrefix = idPrefix;
    this.reducedMotion = reducedMotion;
    this.state = 'idle';
    this.destroyed = false;
    this.rafId = null;
    this.seqTimers = [];
    this.startTime = performance.now();
    this.blinkPhase = 0;
    this.lastBlinkAt = 0;
    this.monitorOn = true;
    this.alertVisible = false;
    this.chairOffset = 0;
    this.bodyOffsetX = 0;
    this.bodyOffsetY = 0;
    this.camScale = 1;
    this.startLoop();
  }

  el(suffix) {
    if (typeof document === 'undefined') return null;
    return document.getElementById(`${this.idPrefix}-${suffix}`);
  }

  setState(nextState) {
    this.state = nextState || 'idle';
    if (nextState !== 'entering' && nextState !== 'sitting') {
      this.chairOffset = 0;
      this.bodyOffsetX = 0;
      this.bodyOffsetY = 0;
      this.monitorOn = true;
    }
    this.alertVisible = nextState === 'alert' || nextState === 'scanning';
  }

  clearTimeline() {
    for (const tid of this.seqTimers) {
      window.clearTimeout(tid);
    }
    this.seqTimers = [];
  }

  /**
   * Executes the 16-beat workstation arrival choreography:
   * empty desk -> Cris enters -> pulls chair -> sits -> adjusts posture -> monitor turns on ->
   * hands to keyboard -> typing -> brief mouse check -> blink & head glance -> alert flashes ->
   * stops typing -> looks at alert -> moves hand to mouse -> camera zoom -> gameplay begins.
   */
  playOpeningSequence(onComplete, onStatusText) {
    this.clearTimeline();
    if (this.reducedMotion) {
      this.monitorOn = true;
      this.alertVisible = true;
      this.chairOffset = 0;
      this.bodyOffsetX = 0;
      this.bodyOffsetY = 0;
      this.camScale = 1.04;
      this.setState('alert');
      if (typeof onStatusText === 'function') {
        onStatusText('Cris seated at workstation. Incoming alert ready on Laptop.');
      }
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    const schedule = (ms, fn) => {
      const id = window.setTimeout(() => {
        if (!this.destroyed) fn();
      }, ms);
      this.seqTimers.push(id);
    };

    const say = (txt) => {
      if (typeof onStatusText === 'function') onStatusText(txt);
    };

    // 1. Empty desk & dark monitor
    this.monitorOn = false;
    this.alertVisible = false;
    this.chairOffset = 22;
    this.bodyOffsetX = 95;
    this.bodyOffsetY = -8;
    this.camScale = 0.96;
    this.state = 'entering';
    say('Night desk empty. Power standing by...');

    // 2. Cris walks into scene from right
    schedule(320, () => {
      this.bodyOffsetX = 34;
      this.bodyOffsetY = -10;
      say('Cris steps into Cipher Desk...');
    });

    // 3. Pulls chair into position
    schedule(820, () => {
      this.chairOffset = 8;
      this.bodyOffsetX = 14;
      say('Cris pulls the chair up to the workstation...');
    });

    // 4. Sits down into chair
    schedule(1280, () => {
      this.chairOffset = 0;
      this.bodyOffsetX = 0;
      this.bodyOffsetY = 4;
      this.state = 'sitting';
      say('Cris takes a seat at the desk...');
    });

    // 5. Adjusts posture upright
    schedule(1680, () => {
      this.bodyOffsetY = 0;
      this.state = 'idle';
      say('Adjusting posture for the night shift...');
    });

    // 6. Monitor powers on
    schedule(2050, () => {
      this.monitorOn = true;
      playBootHum();
      say('Workstation monitor powers online...');
    });

    // 7. Hands settle onto keyboard
    schedule(2360, () => {
      this.state = 'reading';
      say('Hands on wireless keyboard...');
    });

    // 8. Begins rhythmic typing
    schedule(2620, () => {
      this.state = 'typing';
      playTypingBurst();
      say('Running initial Cipher Desk diagnostics...');
    });

    // 9. Briefly shifts right hand to mouse
    schedule(3050, () => {
      this.state = 'mouse';
    });

    // 10. Natural blink + head check
    schedule(3300, () => {
      this.lastBlinkAt = performance.now();
      this.state = 'typing';
    });

    // 11. Incoming alert flashes on monitor
    schedule(3580, () => {
      this.alertVisible = true;
      playPing();
      say('⚡ Incoming alert detected on workstation!');
    });

    // 12. Stops typing
    schedule(3740, () => {
      this.state = 'idle';
    });

    // 13. Looks sharply toward notification
    schedule(3900, () => {
      this.state = 'alert';
    });

    // 14. Right hand glides smoothly to glowing blue mouse
    schedule(4150, () => {
      this.state = 'mouse';
    });

    // 15. Subtle camera focus zoom toward workstation
    schedule(4420, () => {
      this.camScale = 1.05;
      this.state = 'alert';
    });

    // 16. Gameplay begins
    schedule(4760, () => {
      this.camScale = 1.0;
      if (typeof onComplete === 'function') onComplete();
    });
  }

  startLoop() {
    if (typeof window === 'undefined') return;
    if (this.reducedMotion) {
      this.applyFrame(performance.now());
      return;
    }
    const tick = (now) => {
      if (this.destroyed) return;
      this.applyFrame(now);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  applyFrame(now) {
    const t = (now - this.startTime) / 1000;
    const st = this.state;

    // Blink schedule every ~3.4s
    const sinceBlink = now - this.lastBlinkAt;
    let blinkScale = 0;
    if (sinceBlink > 3400) {
      this.lastBlinkAt = now;
    } else if (sinceBlink < 160) {
      blinkScale = Math.sin((sinceBlink / 160) * Math.PI);
    }

    const cam = this.el('cam');
    const chair = this.el('chair');
    const body = this.el('body');
    const torso = this.el('torso');
    const head = this.el('head');
    const eyelids = this.el('eyelids');
    const pupilL = this.el('pupil-l');
    const pupilR = this.el('pupil-r');
    const mouth = this.el('mouth');
    const armL = this.el('arm-l');
    const forearmL = this.el('forearm-l');
    const armR = this.el('arm-r');
    const forearmR = this.el('forearm-r');
    const handR = this.el('hand-r');
    const monScreen = this.el('monitor-screen');
    const monCone = this.el('monitor-cone');
    const notifyBadge = this.el('notify-badge');

    if (cam) {
      const z = this.reducedMotion ? 1 : this.camScale;
      cam.setAttribute('transform', `translate(${160 * (1 - z)}, ${115 * (1 - z)}) scale(${z.toFixed(3)})`);
    }
    if (chair) {
      chair.setAttribute('transform', `translate(${this.chairOffset.toFixed(1)}, 0)`);
    }
    if (body) {
      body.setAttribute('transform', `translate(${this.bodyOffsetX.toFixed(1)}, ${this.bodyOffsetY.toFixed(1)})`);
    }

    const breatheY = this.reducedMotion ? 0 : Math.sin(t * 2.1) * 1.4;
    let torsoLean = 0;
    let headRot = 0;
    let headX = 0;
    let headY = breatheY * 0.7;
    let eyeOffsetX = 0;
    let eyeOffsetY = 0;
    let leftArmRot = 0;
    let leftForeRot = 0;
    let rightArmRot = 0;
    let rightForeRot = 0;
    let rightHandX = 0;

    if (st === 'typing') {
      torsoLean = 2;
      headRot = -2 + Math.sin(t * 4) * 1.2;
      leftArmRot = 6 + Math.sin(t * 14) * 3.5;
      leftForeRot = -12 + Math.cos(t * 16) * 5;
      rightArmRot = -6 + Math.cos(t * 15) * 3.5;
      rightForeRot = 12 + Math.sin(t * 17) * 5;
      eyeOffsetY = 0.8;
    } else if (st === 'mouse') {
      torsoLean = 1.5;
      headRot = 4;
      eyeOffsetX = 1.6;
      rightArmRot = -16;
      rightForeRot = -20 + Math.sin(t * 4.5) * 2.5;
      rightHandX = 24;
    } else if (st === 'reading') {
      torsoLean = 3.5;
      headRot = Math.sin(t * 2.2) * 2.2;
      eyeOffsetX = Math.sin(t * 3) * 1.4;
      leftArmRot = 5;
      rightArmRot = -10;
      rightHandX = 12;
    } else if (st === 'alert') {
      torsoLean = -1.5;
      headRot = -6;
      headY -= 2;
      eyeOffsetX = -1.5;
      eyeOffsetY = -0.8;
      rightArmRot = -14;
      rightHandX = 20;
    } else if (st === 'scanning') {
      torsoLean = 2.5;
      headRot = 2 + Math.sin(t * 5) * 1.5;
      eyeOffsetX = Math.sin(t * 6) * 1.8;
      rightArmRot = -16;
      rightHandX = 25;
    } else if (st === 'celebrating') {
      const bounce = this.reducedMotion ? 0 : Math.abs(Math.sin(t * 6)) * -4.5;
      torsoLean = -2;
      headY += bounce;
      headRot = Math.sin(t * 5) * 4;
      rightArmRot = -48 + Math.sin(t * 8) * 8;
      rightForeRot = -36;
      leftArmRot = 28;
      leftForeRot = 22;
      if (mouth) mouth.setAttribute('d', 'M148 91 Q156 97 164 91');
    } else if (st === 'concerned') {
      torsoLean = -2.5;
      headRot = 8;
      headY += 2.5;
      eyeOffsetY = 1.1;
      leftArmRot = 12;
      rightArmRot = -8;
      if (mouth) mouth.setAttribute('d', 'M150 94 Q156 90 162 94');
    } else {
      headRot = Math.sin(t * 1.2) * 1.8;
      eyeOffsetX = Math.sin(t * 0.9) * 1.1;
      if (mouth) mouth.setAttribute('d', 'M150 92 Q156 93 162 92');
    }

    if (st !== 'celebrating' && st !== 'concerned' && mouth) {
      mouth.setAttribute('d', 'M150 92 Q156 93 162 92');
    }

    if (torso) {
      torso.setAttribute('transform', `translate(0, ${breatheY.toFixed(2)}) rotate(${torsoLean.toFixed(1)}, 156, 155)`);
    }
    if (head) {
      head.setAttribute('transform', `translate(${headX.toFixed(1)}, ${headY.toFixed(2)}) rotate(${headRot.toFixed(1)}, 156, 98)`);
    }
    if (eyelids) {
      eyelids.setAttribute(
        'transform',
        `translate(0, 70) scale(1, ${blinkScale.toFixed(3)}) translate(0, -70)`,
      );
    }
    if (pupilL) {
      pupilL.setAttribute('cx', (145.6 + eyeOffsetX).toFixed(2));
      pupilL.setAttribute('cy', (74 + eyeOffsetY).toFixed(2));
    }
    if (pupilR) {
      pupilR.setAttribute('cx', (165.6 + eyeOffsetX).toFixed(2));
      pupilR.setAttribute('cy', (74 + eyeOffsetY).toFixed(2));
    }
    if (armL) armL.setAttribute('transform', `rotate(${leftArmRot.toFixed(1)}, 120, 118)`);
    if (forearmL) forearmL.setAttribute('transform', `rotate(${leftForeRot.toFixed(1)}, 120, 144)`);
    if (armR) armR.setAttribute('transform', `rotate(${rightArmRot.toFixed(1)}, 192, 118)`);
    if (forearmR) forearmR.setAttribute('transform', `rotate(${rightForeRot.toFixed(1)}, 192, 144)`);
    if (handR) handR.setAttribute('transform', `translate(${rightHandX.toFixed(1)}, 0)`);

    if (monScreen) {
      const fill =
        st === 'celebrating'
          ? '#064e3b'
          : st === 'concerned' || st === 'alert'
            ? '#4c0519'
            : '#0c2342';
      monScreen.setAttribute('fill', fill);
      monScreen.setAttribute('opacity', this.monitorOn ? '0.92' : '0.18');
    }
    if (monCone) {
      monCone.setAttribute('opacity', this.monitorOn ? '0.45' : '0');
    }
    if (notifyBadge) {
      notifyBadge.setAttribute('opacity', this.alertVisible ? '1' : '0');
    }
  }

  destroy() {
    this.destroyed = true;
    this.clearTimeline();
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}

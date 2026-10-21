/* ==========================================================================
   futuristic.js — comportements ajoutés par la refonte du design.
   Chargé après script.js (traductions, galerie, formulaire, fond circuit).
   ========================================================================== */
(function () {
    'use strict';

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- 1. Textes ajoutés (traductions) ---------- */
    const UI = {
        en: { title: 'Inverted pendulum', hint: 'Click the pendulum to push it', stack: 'Tech stack' },
        de: { title: 'Inverses Pendel', hint: 'Klicke auf das Pendel, um es anzustoßen', stack: 'Tech-Stack' },
        fr: { title: 'Pendule inversé', hint: 'Clique sur le pendule pour le pousser', stack: 'Stack technique' },
        ar: { title: 'البندول المقلوب', hint: 'انقر على البندول لدفعه', stack: 'التقنيات المستخدمة' },
        ja: { title: '倒立振子', hint: '振り子をクリックして押してみてください', stack: '技術スタック' },
        zh: { title: '倒立摆', hint: '点击摆杆推它一下', stack: '技术栈' },
        ko: { title: '도립 진자', hint: '진자를 클릭해 밀어 보세요', stack: '기술 스택' },
        es: { title: 'Péndulo invertido', hint: 'Haz clic en el péndulo para empujarlo', stack: 'Stack técnico' },
        pt: { title: 'Pêndulo invertido', hint: 'Clique no pêndulo para empurrá-lo', stack: 'Stack técnico' },
        it: { title: 'Pendolo inverso', hint: 'Clicca sul pendolo per spingerlo', stack: 'Stack tecnico' }
    };

    if (typeof translations !== 'undefined') {
        Object.keys(UI).forEach((lang) => {
            if (translations[lang]) translations[lang].ui = UI[lang];
        });
        if (typeof applyTranslations === 'function') {
            const select = document.getElementById('languageSelect');
            applyTranslations((select && select.value) || 'en');
        }
    }

    /* ---------- 2. Navigation ---------- */
    const nav = document.querySelector('nav');
    const onScroll = () => nav && nav.classList.toggle('scrolled', window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Ferme le menu mobile après un clic sur un lien
    const menuBtn = document.getElementById('mobile-menu');
    const menuList = document.querySelector('.nav-links');
    if (menuBtn && menuList) {
        menuList.querySelectorAll('a').forEach((a) => {
            a.addEventListener('click', () => {
                menuList.classList.remove('active');
                const icon = menuBtn.querySelector('i');
                if (icon) {
                    icon.classList.add('fa-bars');
                    icon.classList.remove('fa-times');
                }
            });
        });
    }

    /* ---------- 3. Bandeau : duplication pour la boucle infinie ---------- */
    const track = document.querySelector('.logo-track');
    if (track && !track.dataset.cloned) {
        Array.from(track.children).forEach((node) => {
            const clone = node.cloneNode(true);
            clone.setAttribute('aria-hidden', 'true');
            track.appendChild(clone);
        });
        track.dataset.cloned = '1';
    }

    /* ---------- 4. Halo qui suit le curseur + reflet sur les surfaces ---------- */
    document.querySelectorAll('.panel').forEach((el) => {
        el.addEventListener('pointermove', (e) => {
            const r = el.getBoundingClientRect();
            el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
            el.style.setProperty('--my', (e.clientY - r.top) + 'px');
        });
    });

    if (!reduceMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        const glow = document.createElement('div');
        glow.className = 'cursor-glow';
        glow.setAttribute('aria-hidden', 'true');
        document.body.appendChild(glow);

        let tx = window.innerWidth / 2, ty = window.innerHeight / 2;
        let gx = tx, gy = ty;
        window.addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
        (function follow() {
            gx += (tx - gx) * 0.12;
            gy += (ty - gy) * 0.12;
            glow.style.transform = 'translate3d(' + (gx - 300) + 'px,' + (gy - 300) + 'px,0)';
            requestAnimationFrame(follow);
        })();
    }

    /* ---------- 5. Banc d'essai : pendule inversé + correcteur PD ---------- */
    const cv = document.getElementById('plantCanvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');

    const kpIn = document.getElementById('kp');
    const kdIn = document.getElementById('kd');
    const kpOut = document.getElementById('kpOut');
    const kdOut = document.getElementById('kdOut');
    const thOut = document.getElementById('thetaOut');

    const ION = '94,242,255';
    const PHASE = '139,123,255';
    const ALERT = '255,107,90';
    const BONE = '233,237,249';

    const G = 9.81;           // gravité (m/s²)
    const L = 1.0;            // longueur du pendule (m)
    const A_MAX = 45;         // saturation de l'actionneur (m/s²)
    const FALL = 1.3;         // angle de chute (rad)
    const WINDOW = 6;         // fenêtre de l'oscilloscope (s)

    let th = 0.18, w = 0;     // angle et vitesse angulaire
    let x = 0, v = 0;         // position et vitesse du chariot
    let simT = 0;
    let fallenAt = 0;
    let nextAuto = 3.5;
    let bobX = 0, bobY = 0;
    let W = 0, H = 0;
    let frameCount = 0;
    let lastNow = 0;
    let running = false;
    let inView = true;
    let activeUntil = reduceMotion ? 0 : Infinity;

    const hist = [];
    const pushes = [];
    const trail = [];
    let flash = null;

    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = cv.getBoundingClientRect();
        W = Math.max(rect.width, 10);
        H = Math.max(rect.height, 10);
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw();
    }

    function updateGainLabels() {
        kpOut.textContent = String(Math.round(+kpIn.value));
        kdOut.textContent = (+kdIn.value).toFixed(1);
    }

    function physics(dt) {
        const kp = +kpIn.value;
        const kd = +kdIn.value;
        let a = kp * th + kd * w;
        a = Math.max(-A_MAX, Math.min(A_MAX, a));
        const aCart = a - 0.4 * v;
        const wdd = (G / L) * Math.sin(th) - (aCart / L) * Math.cos(th) - 0.15 * w;
        w += wdd * dt;
        th += w * dt;
        v += aCart * dt;
        x += v * dt;
    }

    function push(dir) {
        w += dir * 2.4;
        pushes.push(simT);
    }

    function reset() {
        th = (Math.random() < 0.5 ? -1 : 1) * 0.1;
        w = 0;
        v = 0;
        fallenAt = 0;
        trail.length = 0;
    }

    function roundRect(c, px, py, rw, rh, r) {
        c.beginPath();
        if (c.roundRect) c.roundRect(px, py, rw, rh, r);
        else c.rect(px, py, rw, rh);
    }

    function draw() {
        if (!W) return;
        ctx.clearRect(0, 0, W, H);

        const k = W / 520;
        const fallen = !!fallenAt;
        const scopeTop = H * 0.74;
        const areaH = scopeTop - 6;
        const cx = W / 2;
        const groundY = areaH * 0.84;
        const wheelR = 7 * k;
        const cartH = 24 * k;
        const cartW = 76 * k;
        const pivotY = groundY - wheelR * 2 - cartH;
        const rod = Math.min(areaH * 0.62, W * 0.36);

        // sol et repères défilants
        const gg = ctx.createLinearGradient(0, 0, W, 0);
        gg.addColorStop(0, 'rgba(' + ION + ',0)');
        gg.addColorStop(0.5, 'rgba(' + ION + ',0.5)');
        gg.addColorStop(1, 'rgba(' + ION + ',0)');
        ctx.strokeStyle = gg;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, groundY);
        ctx.lineTo(W, groundY);
        ctx.stroke();

        const spacing = 36 * k;
        const offset = (((-x * 60 * k) % spacing) + spacing) % spacing;
        ctx.strokeStyle = 'rgba(' + ION + ',0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let px = offset - spacing; px < W + spacing; px += spacing) {
            ctx.moveTo(px, groundY + 3);
            ctx.lineTo(px, groundY + 3 + 7 * k);
        }
        ctx.stroke();

        // consigne : verticale
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = 'rgba(' + ION + ',0.35)';
        ctx.beginPath();
        ctx.moveTo(cx, pivotY);
        ctx.lineTo(cx, pivotY - rod * 1.12);
        ctx.stroke();
        ctx.restore();

        // position de la masse
        bobX = cx + Math.sin(th) * rod;
        bobY = pivotY - Math.cos(th) * rod;

        // traînée
        if (!fallen) {
            trail.push({ x: bobX, y: bobY });
            if (trail.length > 34) trail.shift();
        }
        for (let i = 0; i < trail.length; i++) {
            const t = i / trail.length;
            ctx.fillStyle = 'rgba(' + PHASE + ',' + (t * 0.35).toFixed(3) + ')';
            ctx.beginPath();
            ctx.arc(trail[i].x, trail[i].y, 2 + t * 6 * k, 0, Math.PI * 2);
            ctx.fill();
        }

        const main = fallen ? ALERT : ION;

        // chariot
        roundRect(ctx, cx - cartW / 2, groundY - wheelR * 2 - cartH, cartW, cartH, 7 * k);
        ctx.fillStyle = 'rgba(20,24,52,0.95)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(' + main + ',0.75)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        for (const wx of [cx - cartW * 0.28, cx + cartW * 0.28]) {
            ctx.beginPath();
            ctx.arc(wx, groundY - wheelR, wheelR, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(8,10,24,1)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(' + BONE + ',0.7)';
            ctx.stroke();
        }

        // tige
        ctx.save();
        ctx.shadowColor = 'rgba(' + main + ',0.9)';
        ctx.shadowBlur = 14;
        ctx.strokeStyle = 'rgba(' + BONE + ',0.95)';
        ctx.lineWidth = 3 * Math.max(k, 0.7);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, pivotY);
        ctx.lineTo(bobX, bobY);
        ctx.stroke();
        ctx.restore();

        // masse
        const br = 11 * Math.max(k, 0.75);
        const bg = ctx.createRadialGradient(bobX - br * 0.3, bobY - br * 0.3, 1, bobX, bobY, br);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(1, 'rgb(' + (fallen ? ALERT : PHASE) + ')');
        ctx.save();
        ctx.shadowColor = 'rgba(' + (fallen ? ALERT : PHASE) + ',0.9)';
        ctx.shadowBlur = 22;
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bobX, bobY, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // axe du pivot
        ctx.fillStyle = 'rgb(' + BONE + ')';
        ctx.beginPath();
        ctx.arc(cx, pivotY, 3.2 * Math.max(k, 0.7), 0, Math.PI * 2);
        ctx.fill();

        // flèche de perturbation
        if (flash) {
            const age = simT - flash.t;
            if (age > 0.55) {
                flash = null;
            } else {
                const alpha = 1 - age / 0.55;
                const len = 44 * k;
                const tipX = flash.x + flash.dir * len;
                ctx.strokeStyle = 'rgba(' + ALERT + ',' + alpha.toFixed(2) + ')';
                ctx.fillStyle = 'rgba(' + ALERT + ',' + alpha.toFixed(2) + ')';
                ctx.lineWidth = 2.5;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(flash.x, flash.y);
                ctx.lineTo(tipX, flash.y);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(tipX + flash.dir * 8, flash.y);
                ctx.lineTo(tipX - flash.dir * 2, flash.y - 6);
                ctx.lineTo(tipX - flash.dir * 2, flash.y + 6);
                ctx.closePath();
                ctx.fill();
            }
        }

        drawScope(scopeTop);
    }

    function drawScope(top) {
        const padX = 16;
        const x0 = padX, x1 = W - padX;
        const y0 = top + 4, y1 = H - 10;
        const mid = (y0 + y1) / 2;
        const half = (y1 - y0) / 2;

        // graticule
        ctx.strokeStyle = 'rgba(160,175,255,0.10)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) {
            const gx = x0 + ((x1 - x0) * i) / 10;
            ctx.moveTo(gx, y0);
            ctx.lineTo(gx, y1);
        }
        for (let j = 0; j <= 2; j++) {
            const gy = y0 + ((y1 - y0) * j) / 2;
            ctx.moveTo(x0, gy);
            ctx.lineTo(x1, gy);
        }
        ctx.stroke();

        // perturbations
        ctx.strokeStyle = 'rgba(' + ALERT + ',0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (const pt of pushes) {
            const age = simT - pt;
            if (age < 0 || age > WINDOW) continue;
            const px = x1 - (age / WINDOW) * (x1 - x0);
            ctx.moveTo(px, y0);
            ctx.lineTo(px, y1);
        }
        ctx.stroke();

        // trace de θ(t)
        if (hist.length > 1) {
            ctx.save();
            ctx.shadowColor = 'rgba(' + ION + ',0.8)';
            ctx.shadowBlur = 8;
            ctx.strokeStyle = 'rgb(' + ION + ')';
            ctx.lineWidth = 1.8;
            ctx.lineJoin = 'round';
            ctx.beginPath();
            let started = false;
            for (const s of hist) {
                const age = simT - s.t;
                if (age > WINDOW) continue;
                const px = x1 - (age / WINDOW) * (x1 - x0);
                const val = Math.max(-1, Math.min(1, s.th / 0.8));
                const py = mid - val * half;
                if (!started) { ctx.moveTo(px, py); started = true; } else { ctx.lineTo(px, py); }
            }
            ctx.stroke();
            ctx.restore();
        }

        ctx.fillStyle = 'rgba(143,152,184,0.9)';
        ctx.font = '11px ' + getComputedStyle(document.body).getPropertyValue('--font-mono');
        ctx.textBaseline = 'top';
        ctx.fillText('θ(t)', x0 + 6, y0 + 4);
    }

    function frame(now) {
        if (!running) return;

        const dt = Math.min(0.05, (now - lastNow) / 1000);
        lastNow = now;

        if (fallenAt && simT - fallenAt > 0.9) reset();

        if (!fallenAt) {
            const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
            const h = dt / steps;
            for (let i = 0; i < steps; i++) physics(h);
            if (Math.abs(th) > FALL) fallenAt = simT;
        }
        simT += dt;

        if (!reduceMotion && !fallenAt && simT > nextAuto) {
            w += (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.8);
            pushes.push(simT);
            nextAuto = simT + 5 + Math.random() * 3;
        }

        hist.push({ t: simT, th });
        while (hist.length && simT - hist[0].t > WINDOW) hist.shift();
        while (pushes.length && simT - pushes[0] > WINDOW) pushes.shift();

        draw();

        if ((++frameCount % 6) === 0) {
            const deg = th * 180 / Math.PI;
            thOut.textContent = 'θ = ' + (deg >= 0 ? '+' : '') + deg.toFixed(1) + '°';
            thOut.classList.toggle('warn', Math.abs(th) > 0.35 || !!fallenAt);
        }

        if (now > activeUntil) {
            running = false;
            return;
        }
        requestAnimationFrame(frame);
    }

    function start() {
        if (running || !inView || document.hidden) return;
        running = true;
        lastNow = performance.now();
        requestAnimationFrame(frame);
    }

    function wake() {
        if (reduceMotion) activeUntil = performance.now() + 4000;
        start();
    }

    cv.addEventListener('pointerdown', (e) => {
        if (fallenAt) return;
        const rect = cv.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const dir = px < bobX ? 1 : -1; // on pousse la masse à l'opposé du clic
        push(dir);
        flash = { x: px, y: py, dir, t: simT };
        wake();
    });

    [kpIn, kdIn].forEach((input) => {
        input.addEventListener('input', () => {
            updateGainLabels();
            wake();
        });
    });

    if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => {
            inView = entries[0].isIntersecting;
            if (inView) start();
        }, { threshold: 0.05 }).observe(cv);
    }

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) start();
    });

    if ('ResizeObserver' in window) {
        new ResizeObserver(resize).observe(cv);
    } else {
        window.addEventListener('resize', resize);
    }

    updateGainLabels();
    resize();
    start();
})();

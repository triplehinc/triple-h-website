/* ========================================
   Triple H — single-page scroll cinematic
   GSAP + ScrollTrigger + Lenis
   ======================================== */

(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.addEventListener('DOMContentLoaded', () => {
    const hasGSAP = typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined';
    if (hasGSAP) gsap.registerPlugin(ScrollTrigger);

    // ====================
    // Lenis smooth scroll (skip on reduced-motion so system defaults win)
    // ====================
    if (typeof Lenis !== 'undefined' && !reduceMotion && hasGSAP) {
      const lenis = new Lenis({
        duration: 1.1,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
      window.lenis = lenis;
    }

    // ====================
    // Nav — solid background after scrolling past hero
    // ====================
    const nav = document.getElementById('nav');
    if (nav) {
      const onScroll = () => {
        if (window.scrollY > 40) nav.classList.add('scrolled');
        else nav.classList.remove('scrolled');
      };
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    // ====================
    // Reveal-on-scroll (IntersectionObserver — cheaper than ScrollTrigger for simple fades)
    // ====================
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.15, rootMargin: '0px 0px -10% 0px' });
      document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
    } else {
      // Fallback: show everything
      document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in-view'));
    }

    // ====================
    // Act 1 — Hero: gently fade + rise the overlay text as the user scrolls out
    // ====================
    if (hasGSAP && !reduceMotion) {
      const heroContent = document.querySelector('.hero__content');
      if (heroContent) {
        gsap.to(heroContent, {
          opacity: 0,
          y: -40,
          ease: 'none',
          scrollTrigger: {
            trigger: '.act--hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 0.5,
          },
        });
      }
      const heroScroll = document.querySelector('.hero__scroll');
      if (heroScroll) {
        gsap.to(heroScroll, {
          opacity: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: '.act--hero',
            start: 'top top',
            end: '10% top',
            scrub: true,
          },
        });
      }
    }

    // ====================
    // JOURNEY — one pinned section, 8 beats, data-driven.
    //
    // Pin lasts +=700% of scroll (7 extra viewports). Scroll progress 0→1
    // is divided into 8 beats. Beat data lives in ROOM_BEATS — each room
    // beat declares when it fades in and when its video scrubs.
    // ====================
    const journeySection    = document.querySelector('.act--journey');
    const journeyVideo      = journeySection && journeySection.querySelector('.journey__video');
    const layerExterior     = journeySection && journeySection.querySelector('.journey__layer--exterior');
    const captions          = journeySection ? journeySection.querySelectorAll('.journey__caption') : [];
    const progressItems     = journeySection ? journeySection.querySelectorAll('.journey__progress li') : [];

    // Per-beat config. Each room has:
    //   layer:       the fading container
    //   video:       the Luma video that scrubs
    //   fadeIn:      [start, end] opacity ramp (0 → 1)
    //   scrub:       [start, end] range mapped onto the video's duration
    //   beatStart:   scroll progress at which this caption/progress goes active
    // Eight beats, evenly split at 1/8 = 0.125 each (beat 1 = exterior aerial,
    // beats 2–8 are room clips below).
    const ROOM_BEATS = journeySection ? [
      { id: 'arrive',   beat: 2, beatStart: 0.125, fadeIn: [0.105, 0.17],  scrub: [0.125, 0.250] },
      { id: 'entrance', beat: 3, beatStart: 0.250, fadeIn: [0.220, 0.285], scrub: [0.250, 0.375] },
      { id: 'kitchen',  beat: 4, beatStart: 0.375, fadeIn: [0.345, 0.410], scrub: [0.375, 0.500] },
      { id: 'living',   beat: 5, beatStart: 0.500, fadeIn: [0.470, 0.535], scrub: [0.500, 0.625] },
      { id: 'bedroom',  beat: 6, beatStart: 0.625, fadeIn: [0.595, 0.660], scrub: [0.625, 0.750] },
      { id: 'bathroom', beat: 7, beatStart: 0.750, fadeIn: [0.720, 0.785], scrub: [0.750, 0.875] },
      { id: 'office',   beat: 8, beatStart: 0.875, fadeIn: [0.845, 0.910], scrub: [0.875, 1.000] },
    ].map((b) => ({
      ...b,
      layer: journeySection.querySelector(`.journey__layer--${b.id}`),
      video: journeySection.querySelector(`video[data-room="${b.id}"]`),
    })) : [];

    // Format YYYYMMDD → "MON D, YYYY" for the time-lapse date label
    const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    function formatDate(d) {
      const y = d.slice(0, 4);
      const m = parseInt(d.slice(4, 6), 10) - 1;
      const day = parseInt(d.slice(6, 8), 10);
      return `${MONTHS[m]} ${day}, ${y}`;
    }

    if (hasGSAP && !reduceMotion && journeySection && journeyVideo) {
      // iOS/Safari: videos need to have "played once" before currentTime updates render.
      // Unlock all scrubbable videos (exterior + every room clip) on first interaction.
      let scrubUnlocked = false;
      const unlockScrub = () => {
        if (scrubUnlocked) return;
        scrubUnlocked = true;
        const all = [journeyVideo, ...ROOM_BEATS.map((b) => b.video)].filter(Boolean);
        all.forEach((v) => {
          const p = v.play();
          if (p && typeof p.then === 'function') {
            p.then(() => v.pause()).catch(() => {});
          }
        });
      };
      ['scroll', 'touchstart', 'pointerdown'].forEach((ev) =>
        window.addEventListener(ev, unlockScrub, { once: true, passive: true })
      );

      // Utility: clamp an un-clamped t (anywhere in ℝ) into [0, 1]
      const clamp01 = (t) => Math.max(0, Math.min(1, t));
      // Utility: fade range (returns 0 before `start`, 1 after `end`, linear in between)
      const fade = (p, start, end) => clamp01((p - start) / (end - start));

      // Track current beat to avoid redundant DOM writes on caption/progress swaps
      let activeBeat = 1;
      const setBeat = (beat) => {
        if (beat === activeBeat) return;
        activeBeat = beat;
        captions.forEach((c) => c.classList.toggle('is-active', +c.dataset.beat === beat));
        progressItems.forEach((li) => li.classList.toggle('is-active', +li.dataset.beat === beat));
      };

      const setupJourney = () => {
        if (!journeyVideo.duration || !isFinite(journeyVideo.duration)) return;

        ScrollTrigger.create({
          trigger: journeySection,
          start: 'top top',
          end: '+=700%',          // 7 viewports of scroll while pinned (8 beats)
          pin: true,
          scrub: 0.6,
          anticipatePin: 1,
          onUpdate: (self) => {
            const p = self.progress;

            // ---- Beat 01 (0.000 → 0.125): exterior aerial scrubs 0 → end ----
            // Same throttling rule as room beats: loose threshold, decoder
            // only gets poked when the delta is big enough to be visible.
            if (journeyVideo.duration) {
              const videoP = clamp01(p / 0.125);
              const t = videoP * journeyVideo.duration;
              if (Math.abs(journeyVideo.currentTime - t) > 0.08) {
                journeyVideo.currentTime = t;
              }
            }

            // ---- Beat 02 (0.125 → 0.25) is now driven by ROOM_BEATS "arrive",
            //      which plays the second Luma clip (orbit) over the exterior.
            //      No zoom/darken filter needed — the video does the job. ----

            // ---- Beats 02–08 (aerial-orbit + room videos) ----
            // Opacity always runs (cheap). Video seek only runs when the beat's
            // scrub window is actually under the cursor — past beats keep their
            // last-shown frame, future beats stay at frame 0. Avoids 7 videos
            // all fighting the decoder every frame.
            for (const b of ROOM_BEATS) {
              if (!b.layer || !b.video) continue;
              const op = fade(p, b.fadeIn[0], b.fadeIn[1]);
              b.layer.style.opacity = op.toFixed(3);
              if (!b.video.duration) continue;
              // Only touch currentTime while the scroll is inside this beat's
              // scrub range (with a tiny margin for the crossfade). After the
              // range ends, video naturally sits at its last position.
              const SEEK_MARGIN = 0.02;
              if (p < b.scrub[0] - SEEK_MARGIN || p > b.scrub[1] + SEEK_MARGIN) continue;
              const sp = clamp01((p - b.scrub[0]) / (b.scrub[1] - b.scrub[0]));
              const vt = sp * b.video.duration;
              if (Math.abs(b.video.currentTime - vt) > 0.08) {
                b.video.currentTime = vt;
              }
            }

            // Active beat for caption + progress indicator
            let beat = 1;
            if (p >= 0.125) beat = 2;
            for (const b of ROOM_BEATS) if (p >= b.beatStart) beat = b.beat;
            setBeat(beat);
          },
        });
      };

      if (journeyVideo.readyState >= 1) setupJourney();
      else journeyVideo.addEventListener('loadedmetadata', setupJourney, { once: true });
    }

    // ====================
    // Deep-dive overlay — per-room construction time-lapse
    // ====================
    const DEEPDIVE_CONFIGS = {
      kitchen: {
        label: 'Construction time-lapse · The Kitchen',
        video: 'videos/kitchen-timelapse.mp4',
        stages: [
          { date: 'MAY 2, 2025',  name: 'Before' },
          { date: 'JUN 21, 2025', name: 'Framing' },
          { date: 'JUL 5, 2025',  name: 'Rough-in' },
          { date: 'JUL 31, 2025', name: 'Drywall & island' },
          { date: 'AUG 23, 2025', name: 'Paint complete' },
          { date: 'SEP 19, 2025', name: 'Cabinets installed' },
          { date: 'DEC 6, 2025',  name: 'Finished' },
        ],
      },
      bedroom: {
        label: 'Construction time-lapse · The Bedroom',
        video: 'videos/bedroom-timelapse.mp4',
        stages: [
          { date: 'MAY 2, 2025',  name: 'Before' },
          { date: 'JUN 21, 2025', name: 'Framing' },
          { date: 'JUL 5, 2025',  name: 'Rough-in' },
          { date: 'JUL 31, 2025', name: 'Drywall' },
          { date: 'AUG 23, 2025', name: 'Paint prep' },
          { date: 'SEP 19, 2025', name: 'Paint complete' },
          { date: 'DEC 6, 2025',  name: 'Finished' },
        ],
      },
      living: {
        label: 'Construction time-lapse · The Living Room',
        video: 'videos/livingroom-timelapse.mp4',
        stages: [
          { date: 'MAY 2, 2025',  name: 'Before' },
          { date: 'JUN 21, 2025', name: 'Framing' },
          { date: 'JUL 5, 2025',  name: 'Framed' },
          { date: 'JUL 31, 2025', name: 'Drywall' },
          { date: 'AUG 23, 2025', name: 'Paint prep' },
          { date: 'SEP 19, 2025', name: 'Paint complete' },
          { date: 'DEC 6, 2025',  name: 'Finished' },
        ],
      },
      bathroom: {
        label: 'Construction time-lapse · The Bathroom',
        video: 'videos/bathroom-timelapse.mp4',
        stages: [
          { date: 'MAY 2, 2025',  name: 'Before' },
          { date: 'JUN 21, 2025', name: 'Framing' },
          { date: 'JUL 5, 2025',  name: 'Framing & plumbing' },
          { date: 'JUL 31, 2025', name: 'Drywall' },
          { date: 'AUG 23, 2025', name: 'Paint prep' },
          { date: 'SEP 19, 2025', name: 'Vanity & fixtures' },
          { date: 'DEC 6, 2025',  name: 'Finished' },
        ],
      },
    };

    const deepdive       = document.getElementById('deepdive');
    const deepdiveClose  = deepdive && deepdive.querySelector('.deepdive__close');
    const deepdiveMedia  = deepdive && deepdive.querySelector('.deepdive__media');
    const deepdiveVideo  = document.getElementById('deepdiveVideo');
    const deepdiveTitle  = document.getElementById('deepdiveTitle');
    const deepdiveStage  = document.getElementById('deepdiveStage');
    const deepdiveTrack  = document.getElementById('deepdiveTrack');
    const deepdiveFill   = document.getElementById('deepdiveFill');
    const deepdiveThumb  = document.getElementById('deepdiveThumb');

    let deepdiveActive = null;
    let deepdiveRaf    = null;

    function openDeepdive(id) {
      const cfg = DEEPDIVE_CONFIGS[id];
      if (!cfg || !deepdive) return;
      deepdiveActive = cfg;
      deepdiveTitle.textContent = cfg.label;

      // Load video source if it changed
      if (!deepdiveVideo.src.endsWith(cfg.video)) {
        deepdiveVideo.src = cfg.video;
      }

      // Render timeline tick marks only (no date labels below — user prefers clean line)
      deepdiveTrack.querySelectorAll('.deepdive__tick').forEach((n) => n.remove());
      cfg.stages.forEach((s, i) => {
        const pct = (cfg.stages.length === 1) ? 0 : (i / (cfg.stages.length - 1)) * 100;
        const tick = document.createElement('span');
        tick.className = 'deepdive__tick';
        tick.style.left = pct + '%';
        tick.dataset.idx = String(i);
        deepdiveTrack.appendChild(tick);
      });

      deepdive.classList.add('is-open');
      deepdive.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      if (window.lenis && typeof window.lenis.stop === 'function') window.lenis.stop();

      // Play from the top
      deepdiveVideo.currentTime = 0;
      const playPromise = deepdiveVideo.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.catch(() => { /* ignore autoplay blocks */ });
      }
      startDeepdiveTicker();
    }

    function closeDeepdive() {
      if (!deepdive) return;
      deepdive.classList.remove('is-open');
      deepdive.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (window.lenis && typeof window.lenis.start === 'function') window.lenis.start();
      try { deepdiveVideo.pause(); } catch (e) {}
      stopDeepdiveTicker();
      deepdiveActive = null;
    }

    function startDeepdiveTicker() {
      stopDeepdiveTicker();
      const tick = () => {
        syncTimelineFromVideo();
        deepdiveRaf = requestAnimationFrame(tick);
      };
      deepdiveRaf = requestAnimationFrame(tick);
    }
    function stopDeepdiveTicker() {
      if (deepdiveRaf) cancelAnimationFrame(deepdiveRaf);
      deepdiveRaf = null;
    }

    function syncTimelineFromVideo() {
      if (!deepdiveActive) return;
      const d = deepdiveVideo.duration || 0;
      if (!d) return;
      const p = Math.max(0, Math.min(1, deepdiveVideo.currentTime / d));
      const pct = (p * 100).toFixed(2) + '%';
      deepdiveFill.style.width = pct;
      deepdiveThumb.style.left = pct;

      // Which stage dominates right now?
      const n = deepdiveActive.stages.length;
      const idx = Math.max(0, Math.min(n - 1, Math.floor(p * n)));
      const s = deepdiveActive.stages[idx];
      const nextLabel = `${String(idx + 1).padStart(2, '0')}  ·  ${s.name}  ·  ${s.date}`;
      if (deepdiveStage.textContent !== nextLabel) deepdiveStage.textContent = nextLabel;

      deepdiveTrack.querySelectorAll('.deepdive__tick').forEach((n) => {
        n.classList.toggle('is-active', +n.dataset.idx === idx);
      });
    }

    // Timeline drag/click → scrub video
    function seekFromEvent(e) {
      if (!deepdiveActive || !deepdiveVideo.duration) return;
      const rect = deepdiveTrack.getBoundingClientRect();
      const x = ('touches' in e ? e.touches[0].clientX : e.clientX) - rect.left;
      const p = Math.max(0, Math.min(1, x / rect.width));
      deepdiveVideo.currentTime = p * deepdiveVideo.duration;
      syncTimelineFromVideo();
    }

    if (deepdiveTrack) {
      let dragging = false;
      deepdiveTrack.addEventListener('mousedown', (e) => {
        dragging = true;
        deepdiveTrack.classList.add('is-dragging');
        // Pause while scrubbing
        try { deepdiveVideo.pause(); } catch (e) {}
        seekFromEvent(e);
      });
      window.addEventListener('mousemove', (e) => { if (dragging) seekFromEvent(e); });
      window.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        deepdiveTrack.classList.remove('is-dragging');
      });
      deepdiveTrack.addEventListener('touchstart', (e) => {
        dragging = true;
        deepdiveTrack.classList.add('is-dragging');
        try { deepdiveVideo.pause(); } catch (e) {}
        seekFromEvent(e);
      }, { passive: true });
      window.addEventListener('touchmove', (e) => { if (dragging) seekFromEvent(e); }, { passive: true });
      window.addEventListener('touchend', () => {
        if (!dragging) return;
        dragging = false;
        deepdiveTrack.classList.remove('is-dragging');
      });
    }

    // Toggle play/pause when clicking the video / media surface.
    // (Clicks on the timeline or close button are their own handlers; this only
    // fires on the video area.)
    if (deepdiveMedia) {
      deepdiveMedia.addEventListener('click', () => {
        if (!deepdiveVideo) return;
        if (deepdiveVideo.paused) {
          const p = deepdiveVideo.play();
          if (p && typeof p.then === 'function') p.catch(() => {});
        } else {
          deepdiveVideo.pause();
        }
      });
      // Nice-to-have visual affordance: pointer cursor on the whole media surface
      deepdiveMedia.style.cursor = 'pointer';
    }

    // Open on any .journey__cta with a known data-deepdive id
    document.querySelectorAll('.journey__cta[data-deepdive]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openDeepdive(btn.dataset.deepdive);
      });
    });

    // Close on close-button + Esc
    if (deepdiveClose) deepdiveClose.addEventListener('click', closeDeepdive);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && deepdiveActive) closeDeepdive();
    });

    // ====================
    // Contact form (Formspree)
    // If action still has YOUR_FORMSPREE_ID, show a friendly fallback pointing to email.
    // ====================
    const contactForm = document.getElementById('contactForm');
    const formSuccess = document.getElementById('formSuccess');

    if (contactForm && formSuccess) {
      contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const action = contactForm.getAttribute('action') || '';
        const isPlaceholder = !action || action.includes('YOUR_FORMSPREE_ID');

        if (isPlaceholder) {
          formSuccess.textContent = 'Form is not wired yet — meanwhile, please email contact@triple-h.ca directly.';
          formSuccess.style.display = 'block';
          contactForm.reset();
          setTimeout(() => { formSuccess.style.display = 'none'; }, 6000);
          return;
        }

        const btn = contactForm.querySelector('button[type="submit"]');
        const originalText = btn ? btn.textContent : null;
        if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }

        try {
          const res = await fetch(action, {
            method: 'POST',
            headers: { Accept: 'application/json' },
            body: new FormData(contactForm),
          });
          if (res.ok) {
            formSuccess.textContent = 'Thanks for reaching out — we\'ll be in touch shortly.';
            formSuccess.style.display = 'block';
            contactForm.reset();
          } else {
            formSuccess.textContent = 'Something went wrong. Please email contact@triple-h.ca directly.';
            formSuccess.style.display = 'block';
          }
        } catch {
          formSuccess.textContent = 'Network error. Please email contact@triple-h.ca directly.';
          formSuccess.style.display = 'block';
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = originalText; }
          setTimeout(() => { formSuccess.style.display = 'none'; }, 6000);
        }
      });
    }

    // Refresh ScrollTrigger once images/videos settle so pins measure correctly
    if (hasGSAP) {
      window.addEventListener('load', () => ScrollTrigger.refresh());
    }
  });
})();

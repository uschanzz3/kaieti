/* メニュー・タブ・スクロール・読み込み演出。ビルド不要で動作します。 */
(() => {
  "use strict";

  const root = document.documentElement;
  const body = document.body;
  const main = document.querySelector("main");
  const loader = document.getElementById("loader");
  const header = document.getElementById("site-header");
  const menuButton = document.getElementById("menu-button");
  const menu = document.getElementById("mobile-menu");
  if (!main || !header || !menuButton || !menu || !loader) return;

  const compact = window.matchMedia("(max-width: 1120px)");
  const narrow = window.matchMedia("(max-width: 700px)");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(pointer: fine)");
  const brand = header.querySelector(".brand");
  const desktopNav = header.querySelector(".desktop-navigation");
  const menuLinks = Array.from(menu.querySelectorAll("nav a[href^='#']"));
  const desktopLinks = Array.from(desktopNav?.querySelectorAll("a[data-section]") ?? []);
  const navLinks = [...desktopLinks, ...menuLinks];
  const chapters = desktopLinks.map((link) => document.getElementById(link.dataset.section)).filter(Boolean);
  const background = [main, document.querySelector(".site-footer"), document.querySelector(".skip-link"), brand, desktopNav];
  const glossaryTabs = document.querySelector(".lexicon-tabs");
  const panelActivators = new Map();

  let scrollLocked = false;
  let currentChapter = null;
  let restoreTimer = null;
  let scrollFrame = 0;
  let pointerFrame = 0;
  let pointerX = 0;
  let pointerY = 0;
  let revealObserver;

  function watch(query, handler) {
    if (query.addEventListener) query.addEventListener("change", handler);
    else if (query.addListener) query.addListener(handler);
  }

  function updateScrollEffects() {
    scrollFrame = 0;
    if (scrollLocked) return;
    const top = Math.max(0, window.scrollY);
    const range = Math.max(root.scrollHeight - window.innerHeight, 1);
    root.style.setProperty("--scroll-progress", String(Math.max(0, Math.min(top / range, 1))));
    root.style.setProperty("--page-shift", motion.matches ? "0px" : Math.min(top * 0.035, 38) + "px");
    header.classList.toggle("is-scrolled", top > 30);

    let current = "";
    for (const section of chapters) {
      if (section.getBoundingClientRect().top > window.innerHeight * 0.38) break;
      current = "#" + section.id;
    }
    if (current === currentChapter) return;
    currentChapter = current;
    petalField?.classList.toggle("is-reading", Boolean(current));
    for (const link of navLinks) {
      const active = link.hash === current;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }

  function requestScrollUpdate() {
    if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateScrollEffects);
  }

  function replaceHistory(state, fragment) {
    try {
      if (fragment) history.replaceState(state, "", fragment);
      else history.replaceState(state, "");
    } catch (error) {
      if (error.name !== "SecurityError") throw error;
      // ローカルで履歴の書き換えが制限される場合は、同じページ内のリンクだけを更新。
      if (location.protocol === "file:" && fragment && fragment !== location.hash) {
        const y = window.scrollY;
        location.replace(fragment);
        window.scrollTo({ top: y, behavior: "instant" });
      }
    }
  }

  function rememberReadingPosition() {
    if (scrollLocked || restoreTimer !== null) return;
    const y = Math.round(window.scrollY);
    if (history.state?.archiveScrollY !== y) {
      replaceHistory({ ...history.state, archiveScrollY: y });
    }
  }

  function menuIsOpen() {
    return menuButton.getAttribute("aria-expanded") === "true";
  }

  function syncLock() {
    const loading = !loader.hidden;
    const open = menuIsOpen();
    // 本文を通常の位置に保ち、ブラウザが履歴に実際のスクロール位置を記録できるようにする。
    scrollLocked = loading || open;
    root.classList.toggle("is-locked", scrollLocked);
    body.classList.toggle("is-locked", scrollLocked);
    background.forEach((element) => { if (element) element.inert = scrollLocked; });
    header.inert = loading;
    menu.inert = !open;
    requestScrollUpdate();
  }

  function setMenu(open, focusOnClose = menuButton) {
    if (open === menuIsOpen() || (open && (!compact.matches || !loader.hidden))) return;
    if (open) rememberReadingPosition();
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "メニューを閉じる" : "メニューを開く");
    menuButton.classList.toggle("is-open", open);
    menu.classList.toggle("is-open", open);
    menuLinks.forEach((link) => { link.tabIndex = open ? 0 : -1; });
    if (open) menu.setAttribute("aria-hidden", "false");
    syncLock();
    if (open) {
      menu.scrollTop = 0;
      (menuLinks[0] ?? menuButton).focus({ preventScroll: true });
    } else {
      focusOnClose?.focus({ preventScroll: true });
      menu.setAttribute("aria-hidden", "true");
    }
  }

  function hashTarget(hash = window.location.hash) {
    try { return document.getElementById(decodeURIComponent(hash.slice(1))); }
    catch { return null; }
  }

  // 紋章の先に落ちた一滴が、奥行きのある水面を伝う。
  // 濃い谷・微かな白い縁・手前の反射をずらして描き、表示中だけ更新する。
  function drawWater() {
    const canvas = loader.querySelector(".loader-water");
    const context = canvas?.getContext("2d");
    if (!context || motion.matches) return;
    const start = performance.now();
    const turn = Math.PI * 2;
    let frame = 0;
    let width, height, light;

    function sizeWater() {
      const dpi = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.ceil(width * dpi);
      canvas.height = Math.ceil(height * dpi);
      context.setTransform(dpi, 0, 0, dpi, width * dpi / 2, height * dpi / 2);
      light = context.createLinearGradient(-width / 2, 0, width / 2, 0);
      light.addColorStop(0, "#86c9f900");
      light.addColorStop(.18, "#a3d9fa");
      light.addColorStop(.43, "#6994c099");
      light.addColorStop(.56, "#c0eaff88");
      light.addColorStop(.79, "#bfe9ff");
      light.addColorStop(1, "#7497cb00");
    }

    function arc(radius, y, color, alpha, thickness, from = 0, to = turn) {
      context.beginPath();
      context.ellipse(0, y, radius, radius * .205, 0, from, to);
      context.strokeStyle = color;
      context.globalAlpha = alpha;
      context.lineWidth = thickness;
      context.stroke();
    }

    function spread(now) {
      if (loader.hidden || motion.matches) return;
      const elapsed = now - start;
      context.clearRect(-width / 2, -height / 2, width, height);
      for (const offset of [0, 350, 760]) {
        const age = ((elapsed - offset) % 2460) / 2260;
        if (age <= 0 || age >= 1) continue;
        const radius = width * .477 * (1 - (1 - age) ** 1.65);
        const strength = Math.min(1, age * 12) * (1 - age) ** 1.22;
        const phase = age * .45 + offset / 830;
        arc(radius, 0, light, .09 * strength, 7);
        arc(radius, 1.2, "#070e21", .47 * strength, 2.1);
        arc(radius, 0, light, .65 * strength, 1.05);
        arc(radius * .91, .15, light, .25 * strength, .85);
        arc(radius, -.25, "#e1f5ff", .54 * strength, 1.1, .15 + phase, .72 + phase);
        arc(radius * .915, .25, "#b9eeff", .42 * strength, 1.3, 3.9 - phase, 4.37 - phase);
      }
      frame = requestAnimationFrame(spread);
    }

    sizeWater();
    window.addEventListener("resize", sizeWater);
    frame = requestAnimationFrame(spread);
    return () => {
      window.removeEventListener("resize", sizeWater);
      cancelAnimationFrame(frame);
    };
  }

  // 白バラ。ふくらみのある外弁、端の反った花弁、内側に巻いた花弁。
  // 花弁の絵は初回だけ描き、以降はブラウザに座標と傾きの補間を任せる。
  const petalForms = [
    {
      shape: "M11 21 C15 7 33 9 46 15 C58 19 63 5 79 12 C95 18 97 40 83 56 C71 70 66 76 55 89 C51 94 44 89 39 85 C23 71 2 45 11 21Z",
      rim: "M11 21 Q22 0 47 15 C61 18 68 1 83 15 C67 10 68 24 46 20 Q20 11 11 29Z",
      fold: "M52 92 C65 53 97 51 89 19 Q107 48 52 92Z"
    },
    {
      shape: "M6 27 C7 12 30 7 47 19 C66 35 82 14 92 29 C99 48 86 64 64 74 C40 85 31 91 28 81 C25 65 3 56 6 27Z",
      rim: "M6 29 C5 11 30 8 46 18 C54 24 67 26 83 23 Q64 44 38 24 Q13 14 6 38Z",
      fold: "M28 86 C34 65 68 69 92 35 C102 72 52 78 28 86Z"
    },
    {
      shape: "M16 16 C19 9 37 21 57 13 C80 3 90 15 87 34 C85 52 62 78 41 86 C34 89 32 85 32 80 C36 58 4 43 16 16Z",
      rim: "M16 16 C36 23 47 15 63 10 C78 6 90 16 87 29 Q70 15 50 23 Q27 32 16 16Z",
      fold: "M34 87 C56 64 74 51 64 21 C91 37 76 67 34 87Z"
    }
  ];

  function paintPetal(canvas, form) {
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const shape = new Path2D(form.shape);
    const satin = ctx.createRadialGradient(32, 24, 3, 46, 44, 52);
    satin.addColorStop(0, "#ffffff");
    satin.addColorStop(.47, "#f9f8f6");
    satin.addColorStop(.76, "#e2e5ed");
    satin.addColorStop(.94, "#b9c2d6");
    satin.addColorStop(1, "#ede6d9");
    ctx.fillStyle = satin;
    ctx.fill(shape);
    ctx.clip(shape);
    const shade = ctx.createLinearGradient(34, 72, 84, 38);
    shade.addColorStop(0, "#a8b1c363");
    shade.addColorStop(.4, "#b1bbcead");
    shade.addColorStop(.83, "#ffffffd9");
    shade.addColorStop(1, "#fff");
    ctx.fillStyle = shade;
    ctx.fill(new Path2D(form.fold));
    ctx.fillStyle = "#fffef2eb";
    ctx.fill(new Path2D(form.rim));
    ctx.strokeStyle = "#ffffffaa";
    ctx.lineWidth = 2.2;
    ctx.stroke(shape);
  }

  const petalField = document.querySelector(".petal-field");
  const petalAnimations = [];

  function syncPetals() {
    if (!petalField || !petalField.animate || !window.Path2D) return;
    const count = motion.matches ? 0 : (narrow.matches ? 9 : 18);
    if (count === petalField.childElementCount) return;
    petalAnimations.forEach((effect) => effect.cancel());
    petalAnimations.length = 0;
    petalField.replaceChildren();
    const turn = 2 * Math.PI;
    for (let index = 0; index < count; index++) {
      const wrapper = document.createElement("span");
      const petal = document.createElement("canvas");
      const left = (index + .46) / count;
      const near = index % 3 === 0 || index === count - 1;
      const size = (near ? 23 : 14) + (index * 7 % 8);
      const strength = near ? .88 : .61;
      const duration = 14200 + (index * 3571 % 10300);
      const phase = ((index * .618 + .31) % 1);
      const drift = (index % 2 ? 1 : -1) * (narrow.matches ? 16 : 28);
      const flutter = 1.5 + (index % 5) * .32;
      wrapper.style.left = (left * 100) + "%";
      wrapper.style.width = size * (narrow.matches ? .85 : 1) + "px";
      paintPetal(petal, petalForms[(index + Math.floor(index / 3)) % 3]);
      wrapper.append(petal);
      petalField.append(wrapper);

      // 花弁が横を向く瞬間に少し速く沈み、向きが戻ると横に流れる。
      const center = narrow.matches ? left > .1 && left < .9 : left > .06 && left < .4;
      const veil = center ? .54 : 1;
      const fall = [], spin = [];
      for (let step = 0; step <= 48; step++) {
        const t = step / 48;
        const angle = turn * (phase + t * flutter);
        const x = drift * (Math.sin(angle) + .6 * Math.cos(angle * .6));
        const y = t * 114 - 8 + Math.sin(angle * 2) * .9;
        const opacity = Math.min(1, t * 10, (1 - t) * 11) * strength * veil;
        fall.push({ transform: `translate3d(${x}px, ${y}vh, 0)`, opacity });
        const roll = index * 71 + 33 * Math.sin(angle) + t * (index % 2 ? -240 : 240);
        const pitch = 18 + 55 * Math.cos(angle * 1.08);
        const yaw = 53 * Math.sin(angle * 1.45) + 180 * t;
        spin.push({
          transform: `perspective(150px) rotateZ(${roll}deg) rotateX(${pitch}deg) rotateY(${yaw}deg)`
        });
      }
      const timing = { duration, iterations: Infinity, delay: -phase * duration };
      petalAnimations.push(wrapper.animate(fall, timing), petal.animate(spin, timing));
    }
  }

  // 入場演出の対象だけを管理する。連続してタブを押しても前の演出を残さない。
  const entrances = new Map();
  function playEntrance(element, frames, duration, delay = 0) {
    if (!element?.animate || motion.matches) return;
    entrances.get(element)?.cancel();
    const effect = element.animate(frames, {
      duration, delay, easing: "cubic-bezier(.2, .72, .22, 1)", fill: "backwards"
    });
    entrances.set(element, effect);
    effect.onfinish = effect.oncancel = () => {
      if (entrances.get(element) === effect) entrances.delete(element);
    };
  }

  function appear(element, offset, duration, delay = 0) {
    playEntrance(element, [
      { opacity: 0, transform: offset },
      { opacity: 1, transform: "none" }
    ], duration, delay);
  }

  function openArchive() {
    // 元の背景画像の位置と拡大率を着地位置にする。
    const picture = document.querySelector(".hero-image img");
    playEntrance(picture, [{ transform: "scale(1)" }, {}], 2150);
    const copy = document.querySelector(".hero-content");
    if (!copy) return;
    appear(copy.querySelector(".hero-crest"), "scale(.88) rotate(-14deg)", 1120, 120);
    appear(copy.querySelector(".hero-eyebrow"), "translateY(-6px)", 860, 180);
    appear(copy.querySelector("h1"), "translateY(8px) scale(.975)", 1220, 270);
    appear(copy.querySelector(".hero-title-jp"), "translateY(7px)", 960, 415);
    appear(copy.querySelector(".hero-divider"), "scaleX(.38)", 1070, 470);
    appear(copy.querySelector(".hero-lead"), "translateY(9px)", 870, 565);
    appear(copy.querySelector(".hero-button"), "translateY(7px)", 750, 635);
  }

  function showCharacter(panel) {
    if (motion.matches || panel.hidden) return;
    const art = panel.querySelector(".character-art");
    const copy = panel.querySelector(".character-copy");
    const direction = panel.id === "character-esteban" && window.innerWidth > 900 ? 1 : -1;
    appear(art, `translateX(${15 * direction}px) scale(.985)`, 820);
    appear(copy, "translateY(12px)", 620, 65);
    appear(copy?.querySelector("h3"), "translateY(7px)", 750, 95);
    appear(art?.querySelector(".water-portrait"), "translateY(10px) scale(.965)", 1100, 55);
    playEntrance(art?.querySelector(".water-lustre"), [
      { opacity: 0, transform: "translateX(-70%)" },
      { opacity: .63, transform: "translateX(-8%)", offset: .48 },
      { opacity: 0, transform: "translateX(70%)" }
    ], 1650, 180);
  }

  function showScene(section) {
    if (section.classList.contains("character-stage")) {
      showCharacter(section);
    } else if (section.classList.contains("deity-pair")) {
      section.querySelectorAll(".deity-card").forEach((card, index) => {
        appear(card, `translateX(${index ? 17 : -17}px)`, 950, index * 120);
      });
    } else if (section.classList.contains("water-mirror")) {
      appear(section.querySelector(".mirror-frame"), "scale(.93)", 1250);
    } else if (section.classList.contains("timeline-item")) {
      appear(section.querySelector(".timeline-node span"), "scale(.45) rotate(-35deg)", 800, 110);
      appear(section.querySelector(".timeline-banner span"), "translateY(-6px)", 700, 155);
    } else if (section.querySelector(".ornate-picture")) {
      playEntrance(section.querySelector(".ornate-picture"), [
        { clipPath: "inset(-6px -6px 45% -6px)", opacity: .1 },
        { clipPath: "inset(-6px)", opacity: 1 }
      ], 1180);
    } else if (section.classList.contains("bond-perspectives")) {
      section.querySelectorAll("article").forEach((card, index) => {
        appear(card, "translateY(16px)", 880, index * 165);
      });
    }
  }

  function setupTabs(tablist) {
    if (!tablist) return;
    const buttons = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const panels = buttons.map((button) => document.getElementById(button.getAttribute("aria-controls")));
    if (!buttons.length || panels.some((panel) => !panel)) return;

    let selected = null;
    function activate(button, fromUser = false) {
      const changed = selected !== null && selected !== button;
      selected = button;
      const target = button.getAttribute("aria-controls");
      buttons.forEach((item, index) => {
        const active = item === button;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-selected", String(active));
        item.tabIndex = active ? 0 : -1;
        panels[index].hidden = !active;
        const panel = panels[index];
        if (panel.classList.contains("character-stage")) {
          if (active && changed) {
            revealObserver?.unobserve(panel);
            panel.classList.add("is-visible");
            showCharacter(panel);
          }
        } else if (active) {
          panel.classList.add("is-visible");
        }
      });
      // 個別リンクから別のタブへ切り替えたときも、再読み込みで同じ人物・用語を開く。
      if (fromUser) {
        const linked = hashTarget();
        if (panels.includes(linked) || buttons.includes(linked)) {
          replaceHistory(history.state, "#" + target);
        }
      }
      requestScrollUpdate();
    }

    buttons.forEach((button, index) => {
      panelActivators.set(panels[index].id, () => activate(button));
      button.addEventListener("click", () => activate(button, true));
      button.addEventListener("keydown", (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const vertical = tablist.getAttribute("aria-orientation") === "vertical";
        let next;
        if (event.key === (vertical ? "ArrowDown" : "ArrowRight")) next = (index + 1) % buttons.length;
        else if (event.key === (vertical ? "ArrowUp" : "ArrowLeft")) next = (index - 1 + buttons.length) % buttons.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = buttons.length - 1;
        else return;
        event.preventDefault();
        activate(buttons[next], true);
        buttons[next].focus({ preventScroll: true });
      });
    });
    activate(buttons.find((button) => button.getAttribute("aria-selected") === "true") ?? buttons[0]);
    tablist.hidden = false;
  }

  function revealAnchor(align = false) {
    const target = hashTarget();
    if (!target) return;
    const panel = target.closest('[role="tabpanel"]') ??
      (target.matches('[role="tab"]') ? document.getElementById(target.getAttribute("aria-controls")) : null);
    const wasHidden = panel?.hidden;
    if (panel) panelActivators.get(panel.id)?.();
    // 初回読み込み時は、:target が付く前にスクロール位置を計算することがある。
    target.closest(".reveal, .character-stage")?.classList.add("is-visible", "is-anchor");
    // 表示済みの節はブラウザに任せ、履歴に保存された読書位置を尊重する。
    if (align || wasHidden) target.scrollIntoView({ behavior: "instant", block: "start" });
    requestScrollUpdate();
  }

  const loadingTimers = [];
  let stopWater;
  function endFade(event) {
    if (event.target === loader && event.propertyName === "opacity") hideLoader();
  }

  const initialFocus = document.activeElement;
  function hideLoader() {
    if (loader.hidden) return;
    loadingTimers.forEach((timer) => window.clearTimeout(timer));
    stopWater?.();
    stopWater = undefined;
    loader.removeEventListener("transitionend", endFade);
    loader.hidden = true;
    loader.classList.remove("is-leaving");
    syncLock();
    if (initialFocus !== body && initialFocus?.isConnected) initialFocus.focus({ preventScroll: true });
  }

  function startLoader() {
    loader.hidden = false;
    loader.tabIndex = -1;
    syncLock();
    loader.focus({ preventScroll: true });
    let minimumPassed = false;
    const hero = document.querySelector(".hero-image img");

    function finish() {
      if (loader.hidden || loader.classList.contains("is-leaving")) return;
      loader.addEventListener("transitionend", endFade);
      loader.classList.add("is-leaving");
      // タブが非表示になり、遷移の完了イベントが届かない場合にもロックを解除する。
      loadingTimers.push(window.setTimeout(hideLoader, 1050));
      openArchive();
    }
    function ready() {
      if (minimumPassed) finish();
    }
    hero?.addEventListener("load", ready, { once: true });
    hero?.addEventListener("error", ready, { once: true });
    loadingTimers.push(window.setTimeout(() => {
      minimumPassed = true;
      if (!hero || hero.complete) finish();
    }, 1560));
    // 描画処理に先立ち、必ず読み込み完了とロック解除の経路を確保する。
    loadingTimers.push(window.setTimeout(finish, 4500));
    stopWater = drawWater();
  }

  function onResize() {
    if (!compact.matches && menuIsOpen()) setMenu(false, brand);
    glossaryTabs?.setAttribute("aria-orientation", narrow.matches ? "horizontal" : "vertical");
    requestScrollUpdate();
  }

  function updateMotion() {
    revealObserver?.disconnect();
    syncPetals();
    root.classList.remove("js-reveal");
    if (motion.matches) {
      entrances.forEach((effect) => effect.cancel());
      entrances.clear();
      window.cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
      root.style.setProperty("--pointer-x", "0");
      root.style.setProperty("--pointer-y", "0");
      hideLoader();
    } else if ("IntersectionObserver" in window) {
      revealObserver = new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            observer.unobserve(entry.target);
            if (entry.target.classList.contains("is-visible")) continue;
            entry.target.classList.add("is-visible");
            showScene(entry.target);
          }
        }
      }, { rootMargin: "0px 0px -16px" });
      document.querySelectorAll(".reveal:not(.is-visible), .character-stage:not([hidden], .is-visible)")
        .forEach((element) => revealObserver.observe(element));
      root.classList.add("js-reveal");
    }
    requestScrollUpdate();
  }

  setupTabs(glossaryTabs);
  setupTabs(document.querySelector(".character-tabs"));
  header.classList.add("has-menu");
  menuButton.hidden = false;
  menuButton.addEventListener("click", () => setMenu(!menuIsOpen()));
  menuLinks.forEach((link) => link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = hashTarget(link.hash);
    if (target) target.tabIndex = -1;
    setMenu(false, target ?? menuButton);
  }));
  document.addEventListener("keydown", (event) => {
    if (!menuIsOpen() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setMenu(false);
    } else if (event.key === "Tab") {
      const stops = [menuButton, ...menuLinks];
      const index = stops.indexOf(document.activeElement);
      const next = index < 0 ? (event.shiftKey ? stops.length - 1 : 0) :
        (index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length;
      event.preventDefault();
      stops[next].focus();
    }
  });

  // 同じ章でも、リンクを押す直前に読んでいた位置を履歴ごとに記録する。
  document.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (event.target.closest?.('a[href^="#"]')) rememberReadingPosition();
  }, true);
  window.addEventListener("scrollend", rememberReadingPosition);
  window.addEventListener("popstate", (event) => {
    window.clearTimeout(restoreTimer);
    restoreTimer = null;
    if (menuIsOpen()) setMenu(false);
    hideLoader();
    const y = event.state?.archiveScrollY;
    if (Number.isFinite(y)) {
      const destination = window.location.href;
      // ブラウザが履歴を復元した直後に適用する。同じフラグメント間でも実行される。
      restoreTimer = window.setTimeout(() => {
        restoreTimer = null;
        if (window.location.href !== destination) return;
        revealAnchor();
        window.scrollTo({ top: y, behavior: "instant" });
      }, 0);
    }
  });
  window.addEventListener("hashchange", () => {
    const wasLocked = scrollLocked;
    if (menuIsOpen()) setMenu(false);
    hideLoader();
    revealAnchor(wasLocked);
  });
  // 別ページに移る際にロックを解き、ブラウザの「戻る」で本文をそのまま読めるようにする。
  window.addEventListener("pagehide", () => {
    if (menuIsOpen()) setMenu(false);
    hideLoader();
  });
  window.addEventListener("pageshow", onResize);
  window.addEventListener("resize", onResize);
  window.addEventListener("scroll", requestScrollUpdate, { passive: true });
  window.addEventListener("pointermove", (event) => {
    if (motion.matches || !finePointer.matches) return;
    pointerX = event.clientX / window.innerWidth - 0.5;
    pointerY = event.clientY / window.innerHeight - 0.5;
    if (!pointerFrame) pointerFrame = window.requestAnimationFrame(() => {
      pointerFrame = 0;
      root.style.setProperty("--pointer-x", String(pointerX));
      root.style.setProperty("--pointer-y", String(pointerY));
    });
  }, { passive: true });
  watch(compact, onResize);
  watch(narrow, onResize);
  watch(narrow, syncPetals);
  watch(motion, updateMotion);
  document.addEventListener("visibilitychange", () => {
    petalAnimations.forEach((effect) => {
      if (document.hidden) effect.pause();
      else effect.play();
    });
  });
  if ("ResizeObserver" in window) new ResizeObserver(requestScrollUpdate).observe(main);

  onResize();
  updateMotion();
  if (!window.location.hash && !motion.matches) startLoader();
  else revealAnchor(true);
})();

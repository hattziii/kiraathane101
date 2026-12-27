(() => {
  "use strict";

  const DEFAULT_VERSION = "v1.1.0";
  const DEFAULT_SIZE_BYTES = 132384216;
  const DEFAULT_SHA256 = "b94474ea503c469803caa7a984836f88d2ceefa0c2e0ab8a2cc7293de973c64e";
  const GITHUB_REPO = "hattziii/kiraathane101";
  const RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
  const STATIC_RELEASE_URL = "./release.json?v=1.1.0";
  const FALLBACK_RELEASE_URL = `https://github.com/${GITHUB_REPO}/releases/tag/${DEFAULT_VERSION}`;
  const FALLBACK_DOWNLOAD_URL = `https://github.com/${GITHUB_REPO}/releases/download/${DEFAULT_VERSION}/Kiraathane101.exe`;

  const RELEASE_CACHE_KEY = "kiraathane101_release_cache_v1";
  const RELEASE_CACHE_TTL_MS = 10 * 60 * 1000;
  const SEMVER_RE = /^v?\d+\.\d+\.\d+([-.][0-9A-Za-z.]+)?$/;
  const SHA256_RE = /^[a-f0-9]{64}$/i;

  const GALLERY_ITEMS = [
    {
      src: "assets/hero_fps.webp?v=1.1.0",
      alt: "Birinci şahıs bakış açısından 101 Okey ıstakası, taşlar ve rakipler",
      caption: "Birinci Şahıs Masa Görünümü — Pirinç şeritli ceviz ıstaka, canlı per taraması ve sıcak sarkıt lamba ışığı"
    },
    {
      src: "assets/screen_overview.webp?v=1.1.0",
      alt: "Kıraathane odasının, çuhalı masanın ve 4 oyuncunun genel 3D görünümü",
      caption: "Kıraathane Atmosferi — Lambri duvarlar, buğulu gece penceresi ve 4 kişilik tam masa"
    },
    {
      src: "assets/screen_closeup.webp?v=1.1.0",
      alt: "İnce belli çay bardağı, pirinç nargile, küllük ve pahlı melamin taşların yakın çekimi",
      caption: "El Yapımı 3D Masa Detayları — Tavşan kanı ince belli çay, kesme cam küllük, közlü nargile ve pahlı taşlar"
    }
  ];

  // ---------- Security & Validation Helpers ----------
  function isSafeGitHubReleaseUrl(urlStr, requireDownloadPath) {
    if (typeof urlStr !== "string" || !urlStr) return false;
    try {
      const parsed = new URL(urlStr);
      if (parsed.protocol !== "https:") return false;
      if (parsed.hostname !== "github.com") return false;
      const prefix = requireDownloadPath
        ? `/${GITHUB_REPO}/releases/download/`
        : `/${GITHUB_REPO}/releases/`;
      return parsed.pathname.startsWith(prefix);
    } catch (_err) {
      return false;
    }
  }

  function sanitizeVersionTag(rawTag) {
    if (typeof rawTag !== "string") return DEFAULT_VERSION;
    const trimmed = rawTag.trim();
    if (!SEMVER_RE.test(trimmed)) return DEFAULT_VERSION;
    return trimmed.startsWith("v") || trimmed.startsWith("V") ? trimmed : `v${trimmed}`;
  }

  function formatMegabytes(bytes) {
    if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
      return "";
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function extractSha256(release, exeAsset) {
    if (exeAsset && typeof exeAsset.digest === "string") {
      const match = exeAsset.digest.trim().match(/^sha256:([a-f0-9]{64})$/i);
      if (match) return match[1].toLowerCase();
    }
    if (release && typeof release.sha256 === "string" && SHA256_RE.test(release.sha256.trim())) {
      return release.sha256.trim().toLowerCase();
    }
    return "";
  }

  // ---------- Safe Mini Markdown Renderer (DOM API only) ----------
  function appendInlineMarkdown(parent, text) {
    const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
    let lastIndex = 0;
    let match;

    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
        const strong = document.createElement("strong");
        appendInlineMarkdown(strong, token.slice(2, -2));
        parent.appendChild(strong);
      } else if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
        const code = document.createElement("code");
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
        const em = document.createElement("em");
        em.textContent = token.slice(1, -1);
        parent.appendChild(em);
      } else {
        parent.appendChild(document.createTextNode(token));
      }
      lastIndex = tokenRe.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderMarkdownSafe(container, rawBody) {
    if (!container || typeof rawBody !== "string") return false;
    const normalized = rawBody.replace(/\r\n/g, "\n").trim();
    if (!normalized) return false;

    const fragment = document.createDocumentFragment();
    const lines = normalized.split("\n");
    let currentList = null;

    function flushList() {
      if (currentList) {
        fragment.appendChild(currentList);
        currentList = null;
      }
    }

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (!line) {
        flushList();
        continue;
      }

      if (line.startsWith("### ")) {
        flushList();
        const h4 = document.createElement("h4");
        appendInlineMarkdown(h4, line.slice(4).trim());
        fragment.appendChild(h4);
        continue;
      }

      if (line.startsWith("## ") || line.startsWith("# ")) {
        flushList();
        const h3 = document.createElement("h3");
        const headingText = line.replace(/^#{1,2}\s+/, "").trim();
        appendInlineMarkdown(h3, headingText);
        fragment.appendChild(h3);
        continue;
      }

      if (line.startsWith("- ") || line.startsWith("* ")) {
        if (!currentList) {
          currentList = document.createElement("ul");
        }
        const li = document.createElement("li");
        appendInlineMarkdown(li, line.slice(2).trim());
        currentList.appendChild(li);
        continue;
      }

      flushList();
      const p = document.createElement("p");
      appendInlineMarkdown(p, line);
      fragment.appendChild(p);
    }

    flushList();
    container.replaceChildren(fragment);
    return true;
  }

  // ---------- Mobile Navbar ----------
  const navToggle = document.getElementById("navToggle");
  const navLinks = document.getElementById("navLinks");
  const navbar = document.querySelector(".navbar");
  const desktopMedia = typeof window.matchMedia === "function"
    ? window.matchMedia("(min-width: 721px)")
    : null;

  function isMobileMenuOpen() {
    return Boolean(navLinks && navLinks.classList.contains("open"));
  }

  function closeMobileMenu(restoreFocus) {
    if (!navLinks || !navToggle) return;
    if (!navLinks.classList.contains("open")) return;
    navLinks.classList.remove("open");
    navToggle.setAttribute("aria-expanded", "false");
    if (restoreFocus) navToggle.focus();
  }

  if (navToggle && navLinks) {
    navToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => closeMobileMenu(false));
    });

    document.addEventListener("click", (ev) => {
      if (!isMobileMenuOpen()) return;
      if (navbar && navbar.contains(ev.target)) return;
      closeMobileMenu(false);
    });

    if (desktopMedia && typeof desktopMedia.addEventListener === "function") {
      desktopMedia.addEventListener("change", (ev) => {
        if (ev.matches) closeMobileMenu(false);
      });
    }
  }

  // ---------- Accessible Modal Infrastructure (Focus Trap + inert) ----------
  const backgroundRegions = [
    document.querySelector("header"),
    document.querySelector("main"),
    document.querySelector("footer")
  ].filter(Boolean);

  let activeModal = null;
  let lastFocusedEl = null;

  function setBackgroundInert(inert) {
    backgroundRegions.forEach((el) => {
      if (inert) {
        el.setAttribute("inert", "");
      } else {
        el.removeAttribute("inert");
      }
    });
  }

  function getFocusableElements(container) {
    if (!container) return [];
    const selector = [
      "a[href]",
      "button:not([disabled])",
      "input:not([disabled])",
      "select:not([disabled])",
      "textarea:not([disabled])",
      "[tabindex]:not([tabindex='-1'])"
    ].join(", ");
    return Array.from(container.querySelectorAll(selector)).filter((el) => {
      return !el.hasAttribute("hidden") && el.getClientRects().length > 0;
    });
  }

  function trapFocus(ev, modalEl) {
    const focusables = getFocusableElements(modalEl);
    if (focusables.length === 0) {
      ev.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const current = document.activeElement;

    if (ev.shiftKey) {
      if (current === first || !modalEl.contains(current)) {
        ev.preventDefault();
        last.focus();
      }
    } else if (current === last || !modalEl.contains(current)) {
      ev.preventDefault();
      first.focus();
    }
  }

  function openModal(modalEl, initialFocusEl) {
    if (!modalEl) return;
    if (activeModal && activeModal !== modalEl) {
      activeModal.classList.add("hidden");
    }
    lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    activeModal = modalEl;
    modalEl.classList.remove("hidden");
    document.body.classList.add("modal-open");
    setBackgroundInert(true);
    if (initialFocusEl) {
      initialFocusEl.focus();
    } else {
      const first = getFocusableElements(modalEl)[0];
      if (first) first.focus();
    }
  }

  function closeModal(modalEl) {
    if (!modalEl || modalEl.classList.contains("hidden")) return;
    modalEl.classList.add("hidden");
    document.body.classList.remove("modal-open");
    setBackgroundInert(false);
    activeModal = null;
    const targetToRestore = lastFocusedEl;
    lastFocusedEl = null;
    if (targetToRestore && typeof targetToRestore.focus === "function" && targetToRestore.isConnected) {
      targetToRestore.focus();
    }
  }

  // ---------- Lightbox ----------
  const lightboxModal = document.getElementById("lightboxModal");
  const lightboxShell = document.getElementById("lightboxShell");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxCounter = document.getElementById("lightboxCounter");
  const lightboxClose = document.getElementById("lightboxClose");
  const lightboxPrev = document.getElementById("lightboxPrev");
  const lightboxNext = document.getElementById("lightboxNext");
  let currentGalleryIndex = 0;

  function renderLightbox(index) {
    const raw = Number.isInteger(index) ? index : 0;
    const safeIndex = ((raw % GALLERY_ITEMS.length) + GALLERY_ITEMS.length) % GALLERY_ITEMS.length;
    currentGalleryIndex = safeIndex;
    const item = GALLERY_ITEMS[safeIndex];
    if (lightboxImg) {
      lightboxImg.setAttribute("src", item.src);
      lightboxImg.setAttribute("alt", item.alt);
    }
    if (lightboxCaption) {
      lightboxCaption.textContent = item.caption;
    }
    if (lightboxCounter) {
      lightboxCounter.textContent = `${safeIndex + 1} / ${GALLERY_ITEMS.length}`;
    }
  }

  function openLightbox(index) {
    if (!lightboxModal) return;
    renderLightbox(index);
    openModal(lightboxModal, lightboxClose);
  }

  function closeLightbox() {
    closeModal(lightboxModal);
  }

  document.querySelectorAll("[data-lightbox-index]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const parsed = Number.parseInt(btn.getAttribute("data-lightbox-index") || "0", 10);
      const safeIdx = Number.isInteger(parsed) ? parsed : 0;
      openLightbox(safeIdx);
    });
  });

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightboxPrev) lightboxPrev.addEventListener("click", () => renderLightbox(currentGalleryIndex - 1));
  if (lightboxNext) lightboxNext.addEventListener("click", () => renderLightbox(currentGalleryIndex + 1));

  if (lightboxModal) {
    lightboxModal.addEventListener("click", (ev) => {
      if (ev.target === lightboxModal || ev.target === lightboxShell) {
        closeLightbox();
      }
    });
  }

  // ---------- Release Notes Modal ----------
  const notesModal = document.getElementById("notesModal");
  const notesBtn = document.getElementById("releaseNotesBtn");
  const notesClose = document.getElementById("notesClose");
  const notesTitle = document.getElementById("notesModalTitle");
  const notesBody = document.getElementById("notesBody");
  const notesGithubLink = document.getElementById("notesGithubLink");

  function openNotesModal() {
    if (!notesModal) return;
    if (notesBody) notesBody.scrollTop = 0;
    openModal(notesModal, notesClose);
  }

  function closeNotesModal() {
    closeModal(notesModal);
  }

  if (notesBtn) notesBtn.addEventListener("click", openNotesModal);
  if (notesClose) notesClose.addEventListener("click", closeNotesModal);
  if (notesModal) {
    notesModal.addEventListener("click", (ev) => {
      if (ev.target === notesModal) closeNotesModal();
    });
  }

  // ---------- Global Keyboard Handler ----------
  document.addEventListener("keydown", (ev) => {
    if (activeModal) {
      if (ev.key === "Tab") {
        trapFocus(ev, activeModal);
        return;
      }
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeModal(activeModal);
        return;
      }
      if (activeModal === lightboxModal) {
        if (ev.key === "ArrowLeft") renderLightbox(currentGalleryIndex - 1);
        if (ev.key === "ArrowRight") renderLightbox(currentGalleryIndex + 1);
      }
      return;
    }

    if (ev.key === "Escape" && isMobileMenuOpen()) {
      ev.preventDefault();
      closeMobileMenu(true);
    }
  });

  // ---------- Copy to Clipboard (SHA-256 & Commands) ----------
  const sha256Status = document.getElementById("sha256Status");
  let copyStatusTimer = null;

  function showCopyStatus(msg) {
    if (!sha256Status) return;
    sha256Status.textContent = msg;
    if (copyStatusTimer) clearTimeout(copyStatusTimer);
    copyStatusTimer = setTimeout(() => {
      sha256Status.textContent = "";
    }, 2600);
  }

  async function copyTextSafe(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_err) {
        // Fallback below
      }
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.className = "sr-only";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch (_err) {
      return false;
    }
  }

  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetId = btn.getAttribute("data-copy-target");
      const targetEl = targetId ? document.getElementById(targetId) : null;
      const text = targetEl ? (targetEl.textContent || "").trim() : "";
      if (!text) return;

      const ok = await copyTextSafe(text);
      if (ok) {
        const original = btn.textContent;
        btn.textContent = "Kopyalandı";
        showCopyStatus("Panoya kopyalandı.");
        setTimeout(() => {
          btn.textContent = original;
        }, 1600);
      } else {
        showCopyStatus("Kopyalanamadı, metni seçip kopyalayın.");
      }
    });
  });

  // ---------- Live GitHub Releases API + Static Fallback + Cache ----------
  function readCachedRelease() {
    try {
      const raw = window.sessionStorage.getItem(RELEASE_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      if (typeof parsed.ts !== "number" || Date.now() - parsed.ts > RELEASE_CACHE_TTL_MS) {
        window.sessionStorage.removeItem(RELEASE_CACHE_KEY);
        return null;
      }
      return parsed.data || null;
    } catch (_err) {
      return null;
    }
  }

  function writeCachedRelease(data) {
    try {
      window.sessionStorage.setItem(
        RELEASE_CACHE_KEY,
        JSON.stringify({ ts: Date.now(), data })
      );
    } catch (_err) {
      // sessionStorage unavailable (e.g., private browsing quota)
    }
  }

  function selectExeAsset(assets) {
    if (!Array.isArray(assets)) return null;
    const isValid = (a) =>
      a &&
      typeof a.name === "string" &&
      isSafeGitHubReleaseUrl(a.browser_download_url, true);

    return (
      assets.find((a) => isValid(a) && a.name === "Kiraathane101.exe") ||
      assets.find((a) => isValid(a) && a.name.toLowerCase().endsWith(".exe")) ||
      null
    );
  }

  function applyReleaseData(release) {
    if (!release || typeof release !== "object") return;

    const versionTag = sanitizeVersionTag(release.tag_name);
    const exeAsset = selectExeAsset(release.assets);

    const releaseHtmlUrl = isSafeGitHubReleaseUrl(release.html_url, false)
      ? release.html_url
      : FALLBACK_RELEASE_URL;

    const downloadUrl = exeAsset ? exeAsset.browser_download_url : FALLBACK_DOWNLOAD_URL;
    const safeSizeBytes = exeAsset && typeof exeAsset.size === "number" ? exeAsset.size : DEFAULT_SIZE_BYTES;
    const sizeStr = formatMegabytes(safeSizeBytes);
    const sha256 = extractSha256(release, exeAsset) || DEFAULT_SHA256;

    const heroVersionTag = document.getElementById("heroVersionTag");
    const metaVersion = document.getElementById("metaVersion");
    const metaSize = document.getElementById("metaSize");
    const specsDownloadSize = document.getElementById("specsDownloadSize");
    const footerVersion = document.getElementById("footerVersion");
    const sha256Version = document.getElementById("sha256Version");
    const sha256Value = document.getElementById("sha256Value");

    if (heroVersionTag) heroVersionTag.textContent = versionTag;
    if (metaVersion) metaVersion.textContent = `Sürüm ${versionTag}`;
    if (footerVersion) footerVersion.textContent = `Kıraathane 101 · ${versionTag}`;
    if (sha256Version) sha256Version.textContent = versionTag;
    if (sha256Value) sha256Value.textContent = sha256;

    if (sizeStr) {
      if (metaSize) metaSize.textContent = `${sizeStr} · Tek Parça .exe`;
      if (specsDownloadSize) specsDownloadSize.textContent = sizeStr;
    }

    document.querySelectorAll("[data-download-btn]").forEach((anchor) => {
      anchor.setAttribute("href", downloadUrl);
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noopener noreferrer");
      anchor.removeAttribute("download");
    });

    if (notesTitle) {
      notesTitle.textContent = `Sürüm Notları (${versionTag})`;
    }
    if (notesGithubLink) {
      notesGithubLink.setAttribute("href", releaseHtmlUrl);
      notesGithubLink.setAttribute("target", "_blank");
      notesGithubLink.setAttribute("rel", "noopener noreferrer");
    }
    if (notesBody && typeof release.body === "string" && release.body.trim()) {
      renderMarkdownSafe(notesBody, release.body);
    }
  }

  async function fetchJsonWithTimeout(url, headers, timeoutMs) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await fetch(url, {
        method: "GET",
        headers,
        signal: controller ? controller.signal : undefined
      });
      if (!response.ok) return null;
      return await response.json();
    } catch (_err) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function loadLatestRelease() {
    const cached = readCachedRelease();
    if (cached) {
      applyReleaseData(cached);
      return;
    }

    const liveData = await fetchJsonWithTimeout(
      RELEASE_API_URL,
      { Accept: "application/vnd.github+json" },
      6000
    );
    if (liveData && typeof liveData === "object") {
      writeCachedRelease(liveData);
      applyReleaseData(liveData);
      return;
    }

    const fallbackData = await fetchJsonWithTimeout(
      STATIC_RELEASE_URL,
      { Accept: "application/json" },
      4000
    );
    if (fallbackData && typeof fallbackData === "object") {
      writeCachedRelease(fallbackData);
      applyReleaseData(fallbackData);
    }
  }

  loadLatestRelease();
})();

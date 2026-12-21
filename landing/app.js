(() => {
  "use strict";

  const DEFAULT_VERSION = "v1.0.0";
  const GITHUB_REPO = "hattziii/kiraathane101";
  const RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
  const FALLBACK_RELEASE_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;

  const GALLERY_ITEMS = [
    {
      src: "assets/hero_fps.webp",
      alt: "Birinci şahıs bakış açısından 101 Okey ıstakası, taşlar ve rakipler",
      caption: "Birinci Şahıs Masa Görünümü — Pirinç şeritli ceviz ıstaka, canlı per taraması ve sıcak sarkıt lamba ışığı"
    },
    {
      src: "assets/screen_overview.webp",
      alt: "Kıraathane odasının, çuhalı masanın ve 4 oyuncunun genel 3D görünümü",
      caption: "Kıraathane Atmosferi — Lambri duvarlar, buğulu gece penceresi ve 4 kişilik tam masa"
    },
    {
      src: "assets/screen_closeup.webp",
      alt: "İnce belli çay bardağı, pirinç nargile, küllük ve pahlı melamin taşların yakın çekimi",
      caption: "El Yapımı 3D Masa Detayları — Tavşan kanı ince belli çay, kesme cam küllük, közlü nargile ve pahlı taşlar"
    }
  ];

  // ---------- Mobile Navbar ----------
  const navToggle = document.getElementById("navToggle");
  const navLinks = document.getElementById("navLinks");

  if (navToggle && navLinks) {
    navToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // ---------- Lightbox ----------
  const lightboxModal = document.getElementById("lightboxModal");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxClose = document.getElementById("lightboxClose");
  const lightboxPrev = document.getElementById("lightboxPrev");
  const lightboxNext = document.getElementById("lightboxNext");
  let currentGalleryIndex = 0;

  function renderLightbox(index) {
    const safeIndex = (index + GALLERY_ITEMS.length) % GALLERY_ITEMS.length;
    currentGalleryIndex = safeIndex;
    const item = GALLERY_ITEMS[safeIndex];
    if (lightboxImg) {
      lightboxImg.src = item.src;
      lightboxImg.alt = item.alt;
    }
    if (lightboxCaption) {
      lightboxCaption.textContent = item.caption;
    }
  }

  function openLightbox(index) {
    if (!lightboxModal) return;
    renderLightbox(index);
    lightboxModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    if (lightboxClose) lightboxClose.focus();
  }

  function closeLightbox() {
    if (!lightboxModal) return;
    lightboxModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  document.querySelectorAll("[data-lightbox-index]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-lightbox-index")) || 0;
      openLightbox(idx);
    });
  });

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightboxPrev) lightboxPrev.addEventListener("click", () => renderLightbox(currentGalleryIndex - 1));
  if (lightboxNext) lightboxNext.addEventListener("click", () => renderLightbox(currentGalleryIndex + 1));

  if (lightboxModal) {
    lightboxModal.addEventListener("click", (ev) => {
      if (ev.target === lightboxModal) closeLightbox();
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
    notesModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    if (notesClose) notesClose.focus();
  }

  function closeNotesModal() {
    if (!notesModal) return;
    notesModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  if (notesBtn) notesBtn.addEventListener("click", openNotesModal);
  if (notesClose) notesClose.addEventListener("click", closeNotesModal);
  if (notesModal) {
    notesModal.addEventListener("click", (ev) => {
      if (ev.target === notesModal) closeNotesModal();
    });
  }

  document.addEventListener("keydown", (ev) => {
    if (lightboxModal && !lightboxModal.classList.contains("hidden")) {
      if (ev.key === "Escape") closeLightbox();
      if (ev.key === "ArrowLeft") renderLightbox(currentGalleryIndex - 1);
      if (ev.key === "ArrowRight") renderLightbox(currentGalleryIndex + 1);
      return;
    }
    if (notesModal && !notesModal.classList.contains("hidden")) {
      if (ev.key === "Escape") closeNotesModal();
    }
  });

  // ---------- Live GitHub Releases API ----------
  function formatMegabytes(bytes) {
    if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
      return "";
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function summarizeNotes(rawBody) {
    if (typeof rawBody !== "string") return "";
    const cleaned = rawBody.replace(/\r\n/g, "\n").trim();
    if (!cleaned) return "";
    if (cleaned.length <= 1600) return cleaned;
    return `${cleaned.slice(0, 1597).trim()}...`;
  }

  function applyReleaseData(release) {
    if (!release || typeof release !== "object") return;

    const rawTag = typeof release.tag_name === "string" ? release.tag_name.trim() : "";
    const versionTag = rawTag ? (rawTag.startsWith("v") || rawTag.startsWith("V") ? rawTag : `v${rawTag}`) : DEFAULT_VERSION;

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const exeAsset = assets.find(
      (a) =>
        a &&
        typeof a.name === "string" &&
        a.name.toLowerCase().endsWith(".exe") &&
        typeof a.browser_download_url === "string" &&
        a.browser_download_url.startsWith("https://")
    );

    const releaseHtmlUrl =
      typeof release.html_url === "string" && release.html_url.startsWith("https://")
        ? release.html_url
        : FALLBACK_RELEASE_URL;

    const downloadUrl = exeAsset ? exeAsset.browser_download_url : releaseHtmlUrl;

    const heroVersionTag = document.getElementById("heroVersionTag");
    const metaVersion = document.getElementById("metaVersion");
    const metaSize = document.getElementById("metaSize");
    const footerVersion = document.getElementById("footerVersion");

    if (heroVersionTag) heroVersionTag.textContent = versionTag;
    if (metaVersion) metaVersion.textContent = `Sürüm ${versionTag}`;
    if (footerVersion) footerVersion.textContent = `Kıraathane 101 · ${versionTag}`;

    if (exeAsset && metaSize) {
      const sizeStr = formatMegabytes(exeAsset.size);
      if (sizeStr) {
        metaSize.textContent = `${sizeStr} · Tek Parça .exe`;
      }
    }

    document.querySelectorAll("[data-download-btn]").forEach((anchor) => {
      anchor.setAttribute("href", downloadUrl);
      if (exeAsset) {
        anchor.setAttribute("download", exeAsset.name);
        anchor.removeAttribute("target");
      }
    });

    const summary = summarizeNotes(release.body);
    if (summary && notesBtn && notesBody && notesTitle) {
      notesTitle.textContent = `Sürüm Notları (${versionTag})`;
      notesBody.textContent = summary;
      if (notesGithubLink) notesGithubLink.setAttribute("href", releaseHtmlUrl);
      notesBtn.classList.remove("hidden");
    }
  }

  async function fetchLatestRelease() {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;

    try {
      const response = await fetch(RELEASE_API_URL, {
        method: "GET",
        headers: { Accept: "application/vnd.github+json" },
        signal: controller ? controller.signal : undefined
      });
      if (!response.ok) return;
      const data = await response.json();
      applyReleaseData(data);
    } catch (_err) {
      // Sessizce varsayılan v1.0.0 ve FALLBACK_RELEASE_URL ile devam et.
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  fetchLatestRelease();
})();

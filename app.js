(() => {
  const STORAGE_KEY_API = "autoclip_api_key";
  const STORAGE_KEY_URL = "autoclip_api_base_url";
  const DEFAULT_API_BASE = "https://api.yourdomain.com";
  const POLL_INTERVAL_MS = 5000;

  const apiBaseInput = document.getElementById("apiBaseUrl");
  const apiKeyInput = document.getElementById("apiKey");
  const toggleKeyBtn = document.getElementById("toggleKeyBtn");
  const clipForm = document.getElementById("clipForm");
  const youtubeUrlInput = document.getElementById("youtubeUrl");
  const maxClipsSelect = document.getElementById("maxClips");
  const subtitleStyleSelect = document.getElementById("subtitleStyle");
  const burnSubtitlesCheck = document.getElementById("burnSubtitles");
  const submitBtn = document.getElementById("submitBtn");

  const statusBox = document.getElementById("statusBox");
  const statusText = document.getElementById("statusText");
  const progressPercent = document.getElementById("progressPercent");
  const progressBar = document.getElementById("progressBar");
  const jobMeta = document.getElementById("jobMeta");
  const errorBox = document.getElementById("errorBox");

  const resultsSection = document.getElementById("resultsSection");
  const resultsCount = document.getElementById("resultsCount");
  const clipsGrid = document.getElementById("clipsGrid");

  let pollTimer = null;
  let activeObjectUrls = [];

  // Load saved connection settings
  apiBaseInput.value = localStorage.getItem(STORAGE_KEY_URL) || DEFAULT_API_BASE;
  apiKeyInput.value = localStorage.getItem(STORAGE_KEY_API) || "";

  apiBaseInput.addEventListener("change", () => {
    localStorage.setItem(STORAGE_KEY_URL, getApiBase());
  });
  apiKeyInput.addEventListener("change", () => {
    localStorage.setItem(STORAGE_KEY_API, apiKeyInput.value.trim());
  });

  toggleKeyBtn.addEventListener("click", () => {
    const isHidden = apiKeyInput.type === "password";
    apiKeyInput.type = isHidden ? "text" : "password";
    toggleKeyBtn.textContent = isHidden ? "Hide" : "Show";
  });

  function getApiBase() {
    return apiBaseInput.value.trim().replace(/\/+$/, "");
  }

  function getApiKey() {
    return apiKeyInput.value.trim();
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove("hidden");
  }

  function clearError() {
    errorBox.textContent = "";
    errorBox.classList.add("hidden");
  }

  function revokeObjectUrls() {
    for (const url of activeObjectUrls) {
      URL.revokeObjectURL(url);
    }
    activeObjectUrls = [];
  }

  function stopPolling() {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function setProgress(pct, stepText, jobId) {
    statusBox.classList.remove("hidden");
    const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
    progressBar.style.width = `${safePct}%`;
    progressPercent.textContent = `${safePct}%`;
    statusText.textContent = stepText || "Processing...";
    jobMeta.textContent = jobId ? `Job ID: ${jobId} · Polling every 5s` : "";
  }

  async function apiFetch(path, options = {}) {
    const base = getApiBase();
    const key = getApiKey();
    if (!base) throw new Error("Please enter your Backend API URL.");
    if (!key) throw new Error("Please enter your API Secret Key.");

    const headers = {
      ...(options.headers || {}),
      "X-API-Key": key,
    };

    const res = await fetch(`${base}${path}`, { ...options, headers });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const data = await res.json();
        if (data && data.detail) detail = data.detail;
      } catch (_) {}
      const err = new Error(detail);
      err.status = res.status;
      throw err;
    }
    return res;
  }

  async function fetchProtectedBlobUrl(path) {
    const res = await apiFetch(path, { method: "GET" });
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    activeObjectUrls.push(objUrl);
    return objUrl;
  }

  async function downloadProtectedFile(path, filename, btn) {
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Downloading...";
    try {
      const res = await apiFetch(path, { method: "GET" });
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
    } catch (err) {
      showError(`Download failed: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }

  function createMetaBlock(label, text) {
    const block = document.createElement("div");
    block.className = "meta-block";

    const header = document.createElement("div");
    header.className = "meta-header";

    const lbl = document.createElement("span");
    lbl.className = "meta-label";
    lbl.textContent = label;

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn-secondary btn-sm";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = "Copied!";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1500);
      } catch (_) {
        copyBtn.textContent = "Failed";
      }
    });

    header.appendChild(lbl);
    header.appendChild(copyBtn);

    const val = document.createElement("div");
    val.className = "meta-value";
    val.textContent = text;

    block.appendChild(header);
    block.appendChild(val);
    return block;
  }

  async function renderClips(clips) {
    revokeObjectUrls();
    clipsGrid.innerHTML = "";
    resultsCount.textContent = `${clips.length} clip${clips.length === 1 ? "" : "s"}`;
    resultsSection.classList.remove("hidden");

    for (const clip of clips) {
      const card = document.createElement("article");
      card.className = "clip-card";

      const videoWrap = document.createElement("div");
      videoWrap.className = "clip-video-wrap";
      const video = document.createElement("video");
      video.controls = true;
      video.playsInline = true;
      video.preload = "metadata";
      videoWrap.appendChild(video);

      // Load video preview securely via X-API-Key
      fetchProtectedBlobUrl(clip.video_url)
        .then((objUrl) => {
          video.src = objUrl;
        })
        .catch(() => {
          videoWrap.innerHTML = `<span style="color:#94a3b8;font-size:0.85rem;">Preview unavailable</span>`;
        });

      const body = document.createElement("div");
      body.className = "clip-body";

      const top = document.createElement("div");
      top.className = "clip-top";
      top.innerHTML = `
        <span class="score-badge">Hook Score: ${clip.hook_score}/10</span>
        <span class="time-badge">${clip.start}s – ${clip.end}s (${clip.duration}s)</span>
      `;
      body.appendChild(top);

      body.appendChild(createMetaBlock("Title", clip.title || ""));
      body.appendChild(createMetaBlock("Description", clip.description || ""));
      body.appendChild(createMetaBlock("Hashtags", (clip.hashtags || []).join(" ")));
      body.appendChild(createMetaBlock("YouTube Tags", (clip.tags || []).join(", ")));

      const dlRow = document.createElement("div");
      dlRow.className = "download-row";

      const dlMp4Btn = document.createElement("button");
      dlMp4Btn.type = "button";
      dlMp4Btn.className = "btn-secondary";
      dlMp4Btn.textContent = "Download .mp4";
      dlMp4Btn.addEventListener("click", () =>
        downloadProtectedFile(clip.video_url, clip.video_filename, dlMp4Btn)
      );

      const dlSrtBtn = document.createElement("button");
      dlSrtBtn.type = "button";
      dlSrtBtn.className = "btn-secondary";
      dlSrtBtn.textContent = "Download .srt";
      dlSrtBtn.addEventListener("click", () =>
        downloadProtectedFile(clip.srt_url, clip.srt_filename, dlSrtBtn)
      );

      dlRow.appendChild(dlMp4Btn);
      dlRow.appendChild(dlSrtBtn);
      body.appendChild(dlRow);

      card.appendChild(videoWrap);
      card.appendChild(body);
      clipsGrid.appendChild(card);
    }
  }

  async function pollJob(jobId) {
    try {
      const res = await apiFetch(`/api/jobs/${jobId}`, { method: "GET" });
      const data = await res.json();
      setProgress(data.progress, data.step, jobId);

      if (data.status === "completed") {
        stopPolling();
        submitBtn.disabled = false;
        submitBtn.textContent = "Generate Clips";
        await renderClips(data.clips || []);
      } else if (data.status === "failed") {
        stopPolling();
        submitBtn.disabled = false;
        submitBtn.textContent = "Generate Clips";
        showError(data.error || "Job failed on server.");
      }
    } catch (err) {
      stopPolling();
      submitBtn.disabled = false;
      submitBtn.textContent = "Generate Clips";
      showError(`Polling error: ${err.message}`);
    }
  }

  clipForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearError();
    stopPolling();
    resultsSection.classList.add("hidden");
    revokeObjectUrls();

    localStorage.setItem(STORAGE_KEY_URL, getApiBase());
    localStorage.setItem(STORAGE_KEY_API, getApiKey());

    submitBtn.disabled = true;
    submitBtn.textContent = "Submitting...";

    try {
      const payload = {
        url: youtubeUrlInput.value.trim(),
        max_clips: Number(maxClipsSelect.value),
        burn_subtitles: burnSubtitlesCheck.checked,
        subtitle_style: subtitleStyleSelect.value,
      };

      const res = await apiFetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      const jobId = data.job_id;

      submitBtn.textContent = "Processing...";
      setProgress(2, "Queued", jobId);

      pollTimer = setInterval(() => pollJob(jobId), POLL_INTERVAL_MS);
      await pollJob(jobId);
    } catch (err) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Generate Clips";
      if (err.status === 429) {
        showError("429 Busy: Another video job is currently running on the VPS. Please wait until it finishes.");
      } else {
        showError(err.message || "Failed to submit job.");
      }
    }
  });
})();

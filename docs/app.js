(function () {
  "use strict";

  const logic = window.LocalBoxLogic;
  const yen = (n) => `${Number(n).toLocaleString("ja-JP")}円`;

  // --- Tabs ---
  const tabs = document.querySelectorAll(".tab");
  const panels = {
    image: document.getElementById("panel-image"),
    invoice: document.getElementById("panel-invoice"),
    text: document.getElementById("panel-text"),
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      tabs.forEach((btn) => {
        const active = btn.dataset.tab === target;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      Object.entries(panels).forEach(([key, panel]) => {
        const active = key === target;
        panel.classList.toggle("active", active);
        panel.hidden = !active;
      });
    });
  });

  // --- Tool 1: Local Image Converter (Canvas API) ---
  const imgInput = document.getElementById("img-input");
  const dropzone = document.querySelector(".dropzone");
  const formatSelect = document.getElementById("img-format");
  const qualityInput = document.getElementById("img-quality");
  const qualityLabel = document.getElementById("img-quality-label");
  const maxWidthInput = document.getElementById("img-max-width");
  const imgSummary = document.getElementById("img-summary");
  const imgResults = document.getElementById("img-results");
  let activeObjectUrls = [];

  qualityInput.addEventListener("input", () => {
    qualityLabel.textContent = qualityInput.value;
  });

  function clearObjectUrls() {
    activeObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    activeObjectUrls = [];
  }

  function extensionForMime(mime) {
    if (mime === "image/webp") return "webp";
    if (mime === "image/jpeg") return "jpg";
    return "png";
  }

  function convertSingleImage(file, mime, quality, maxWidth) {
    return new Promise((resolve, reject) => {
      const readerUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(readerUrl);
        let width = image.naturalWidth;
        let height = image.naturalHeight;
        if (maxWidth > 0 && width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (mime === "image/jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(image, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error(`${file.name} の変換に失敗しました。`));
              return;
            }
            resolve({ blob, width, height });
          },
          mime,
          quality
        );
      };
      image.onerror = () => {
        URL.revokeObjectURL(readerUrl);
        reject(new Error(`${file.name} を画像として読み込めませんでした。`));
      };
      image.src = readerUrl;
    });
  }

  async function handleImageFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) =>
      f.type.startsWith("image/")
    );
    if (files.length === 0) {
      imgSummary.textContent = "画像ファイルが見つかりませんでした。";
      return;
    }

    clearObjectUrls();
    imgResults.innerHTML = "";
    imgSummary.textContent = `${files.length}件の画像をブラウザ内で変換中...`;

    const mime = formatSelect.value;
    const quality = Number(qualityInput.value) / 100;
    const maxWidth = Math.max(0, Number(maxWidthInput.value) || 0);
    const ext = extensionForMime(mime);

    let totalBefore = 0;
    let totalAfter = 0;
    let successCount = 0;

    for (const file of files) {
      try {
        const { blob, width, height } = await convertSingleImage(
          file,
          mime,
          quality,
          maxWidth
        );
        totalBefore += file.size;
        totalAfter += blob.size;
        successCount += 1;

        const outUrl = URL.createObjectURL(blob);
        activeObjectUrls.push(outUrl);

        const baseName = file.name.replace(/\.[^.]+$/, "");
        const outName = `${baseName}.${ext}`;
        const saved = logic.calcSavingsPercent(file.size, blob.size);

        const row = document.createElement("div");
        row.className = "result-item";

        const info = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = outName;
        const meta = document.createElement("div");
        meta.className = "result-meta";
        meta.textContent = `${width}x${height}px ／ ${logic.formatBytes(
          file.size
        )} → ${logic.formatBytes(blob.size)} (${saved}% 削減)`;
        info.append(title, meta);

        const link = document.createElement("a");
        link.className = "btn";
        link.href = outUrl;
        link.download = outName;
        link.textContent = "保存";

        row.append(info, link);
        imgResults.appendChild(row);
      } catch (err) {
        const row = document.createElement("div");
        row.className = "result-item";
        row.textContent = err.message;
        imgResults.appendChild(row);
      }
    }

    if (successCount > 0) {
      const totalSaved = logic.calcSavingsPercent(totalBefore, totalAfter);
      imgSummary.textContent = `完了: ${successCount}件変換 (${logic.formatBytes(
        totalBefore
      )} → ${logic.formatBytes(totalAfter)} / 合計 ${totalSaved}% 削減・EXIF除去済み)`;
    } else {
      imgSummary.textContent = "変換できた画像がありませんでした。";
    }
  }

  imgInput.addEventListener("change", (e) => handleImageFiles(e.target.files));
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragover");
  });
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    handleImageFiles(e.dataTransfer.files);
  });

  // --- Tool 2: Invoice & Withholding Calculator ---
  const invAmount = document.getElementById("inv-amount");
  const invMode = document.getElementById("inv-mode");
  const invTaxRate = document.getElementById("inv-tax-rate");
  const invWithholding = document.getElementById("inv-withholding");
  const invOutSubtotal = document.getElementById("inv-out-subtotal");
  const invOutTax = document.getElementById("inv-out-tax");
  const invOutTotal = document.getElementById("inv-out-total");
  const invOutWithholding = document.getElementById("inv-out-withholding");
  const invOutTakehome = document.getElementById("inv-out-takehome");
  const invCopyBtn = document.getElementById("inv-copy-btn");
  const invCopyStatus = document.getElementById("inv-copy-status");

  let latestInvoiceResult = null;

  function renderInvoice() {
    const rawAmount = Math.max(0, Number(invAmount.value) || 0);
    const res = logic.calculateInvoice({
      amount: rawAmount,
      mode: invMode.value,
      taxRate: Number(invTaxRate.value),
      includeWithholding: invWithholding.checked,
    });
    latestInvoiceResult = res;
    invOutSubtotal.textContent = yen(res.subtotal);
    invOutTax.textContent = yen(res.tax);
    invOutTotal.textContent = yen(res.totalWithTax);
    invOutWithholding.textContent = yen(res.withholding);
    invOutTakehome.textContent = yen(res.takeHome);
  }

  [invAmount, invMode, invTaxRate, invWithholding].forEach((el) => {
    el.addEventListener("input", renderInvoice);
    el.addEventListener("change", renderInvoice);
  });

  invCopyBtn.addEventListener("click", async () => {
    if (!latestInvoiceResult) return;
    const r = latestInvoiceResult;
    const summary = [
      `税抜本体価格: ${yen(r.subtotal)}`,
      `消費税 (${r.taxRate}%): ${yen(r.tax)}`,
      `税込請求額: ${yen(r.totalWithTax)}`,
      `源泉徴収税額: ${yen(r.withholding)}`,
      `振込手取り額: ${yen(r.takeHome)}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(summary);
      invCopyStatus.textContent = "コピーしました";
      setTimeout(() => {
        invCopyStatus.textContent = "";
      }, 2000);
    } catch {
      invCopyStatus.textContent = "クリップボードにコピーできませんでした";
    }
  });

  renderInvoice();

  // --- Tool 3: Text & Japanese Era Utilities ---
  const txtInput = document.getElementById("txt-input");
  const txtTotal = document.getElementById("txt-total");
  const txtNoWs = document.getElementById("txt-no-ws");
  const txtLines = document.getElementById("txt-lines");
  const txtPages = document.getElementById("txt-pages");
  const txtStatus = document.getElementById("txt-status");

  function renderTextStats() {
    const stats = logic.analyzeText(txtInput.value);
    txtTotal.textContent = String(stats.totalChars);
    txtNoWs.textContent = String(stats.noWhitespaceChars);
    txtLines.textContent = String(stats.lines);
    txtPages.textContent = `${stats.manuscriptPages}枚`;
  }

  txtInput.addEventListener("input", renderTextStats);
  document.getElementById("txt-to-half").addEventListener("click", () => {
    txtInput.value = logic.toHalfWidthAscii(txtInput.value);
    renderTextStats();
  });
  document.getElementById("txt-to-full").addEventListener("click", () => {
    txtInput.value = logic.toFullWidthAscii(txtInput.value);
    renderTextStats();
  });
  document.getElementById("txt-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(txtInput.value);
      txtStatus.textContent = "コピーしました";
      setTimeout(() => {
        txtStatus.textContent = "";
      }, 2000);
    } catch {
      txtStatus.textContent = "コピーできませんでした";
    }
  });

  const eraSeirekiIn = document.getElementById("era-seireki-in");
  const eraSeirekiOut = document.getElementById("era-seireki-out");
  const eraNameIn = document.getElementById("era-name-in");
  const eraYearIn = document.getElementById("era-year-in");
  const eraWarekiOut = document.getElementById("era-wareki-out");

  function renderEras() {
    const sRes = logic.seirekiToWareki(Number(eraSeirekiIn.value));
    eraSeirekiOut.textContent = sRes.ok ? sRes.formatted : sRes.error;

    const wRes = logic.warekiToSeireki(eraNameIn.value, eraYearIn.value);
    eraWarekiOut.textContent = wRes.ok ? wRes.formatted : wRes.error;
  }

  [eraSeirekiIn, eraNameIn, eraYearIn].forEach((el) => {
    el.addEventListener("input", renderEras);
    el.addEventListener("change", renderEras);
  });

  renderTextStats();
  renderEras();
})();

/**
 * Pure deterministic business logic for LocalBox Tools (PJ-002 MVP v0.1).
 * Works in both browser (window.LocalBoxLogic) and Node.js (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LocalBoxLogic = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ERAS = [
    { name: "令和", startYear: 2019 },
    { name: "平成", startYear: 1989 },
    { name: "昭和", startYear: 1926 },
    { name: "大正", startYear: 1912 },
    { name: "明治", startYear: 1868 },
  ];

  /**
   * Calculate invoice total, consumption tax, withholding tax, and net payout.
   */
  function calculateInvoice({
    amount,
    mode = "exclusive",
    taxRate = 10,
    includeWithholding = true,
  }) {
    const raw = Number(amount);
    if (!Number.isFinite(raw) || raw < 0) {
      throw new RangeError("amount must be a non-negative finite number");
    }
    const rate = Number(taxRate);
    if (rate !== 8 && rate !== 10) {
      throw new RangeError("taxRate must be 8 or 10");
    }

    const baseInput = Math.floor(raw);
    let subtotal;
    let tax;
    let totalWithTax;

    if (mode === "exclusive") {
      subtotal = baseInput;
      tax = Math.floor((subtotal * rate) / 100);
      totalWithTax = subtotal + tax;
    } else if (mode === "inclusive") {
      totalWithTax = baseInput;
      tax = Math.floor((totalWithTax * rate) / (100 + rate));
      subtotal = totalWithTax - tax;
    } else {
      throw new RangeError("mode must be 'exclusive' or 'inclusive'");
    }

    let withholding = 0;
    if (includeWithholding && subtotal > 0) {
      if (subtotal <= 1_000_000) {
        withholding = Math.floor(subtotal * 0.1021);
      } else {
        withholding = Math.floor((subtotal - 1_000_000) * 0.2042 + 102_100);
      }
    }

    const takeHome = totalWithTax - withholding;
    return {
      subtotal,
      taxRate: rate,
      tax,
      totalWithTax,
      withholding,
      takeHome,
    };
  }

  /**
   * Analyze Japanese/multibyte text length, lines, and 400-char manuscript pages.
   */
  function analyzeText(text) {
    const str = String(text ?? "");
    const totalChars = Array.from(str).length;
    const noWhitespaceChars = Array.from(str.replace(/\s+/g, "")).length;
    const lines = str.length === 0 ? 0 : str.split(/\r?\n/).length;
    const manuscriptPages = totalChars === 0 ? 0 : Math.ceil(totalChars / 400);
    return {
      totalChars,
      noWhitespaceChars,
      lines,
      manuscriptPages,
    };
  }

  /**
   * Convert full-width ASCII characters and ideographic space to half-width.
   */
  function toHalfWidthAscii(text) {
    return String(text ?? "")
      .replace(/[\uFF01-\uFF5E]/g, (ch) =>
        String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
      )
      .replace(/\u3000/g, " ");
  }

  /**
   * Convert half-width ASCII characters and space to full-width.
   */
  function toFullWidthAscii(text) {
    return String(text ?? "")
      .replace(/[\u0021-\u007E]/g, (ch) =>
        String.fromCharCode(ch.charCodeAt(0) + 0xfee0)
      )
      .replace(/ /g, "\u3000");
  }

  /**
   * Convert Gregorian year (>= 1868) to Japanese era format.
   */
  function seirekiToWareki(year) {
    const y = Number(year);
    if (!Number.isInteger(y) || y < 1868 || y > 2199) {
      return {
        ok: false,
        error: "1868〜2199の西暦(整数)を入力してください。",
      };
    }
    for (const era of ERAS) {
      if (y >= era.startYear) {
        const eraYear = y - era.startYear + 1;
        const yearLabel = eraYear === 1 ? "元" : String(eraYear);
        return {
          ok: true,
          era: era.name,
          eraYear,
          formatted: `${era.name}${yearLabel}年`,
        };
      }
    }
    return { ok: false, error: "変換範囲外の西暦です。" };
  }

  /**
   * Convert Japanese era + year ("元" or positive integer) to Gregorian year.
   */
  function warekiToSeireki(eraName, eraYearInput) {
    const era = ERAS.find((item) => item.name === String(eraName).trim());
    if (!era) {
      return { ok: false, error: "対応している元号は明治〜令和です。" };
    }
    const rawYear = String(eraYearInput ?? "").trim();
    const eraYear = rawYear === "元" ? 1 : Number(rawYear);
    if (!Number.isInteger(eraYear) || eraYear < 1 || eraYear > 150) {
      return {
        ok: false,
        error: "和暦の年は1以上(または「元」)の整数で入力してください。",
      };
    }
    const year = era.startYear + eraYear - 1;
    return {
      ok: true,
      year,
      formatted: `${year}年`,
    };
  }

  /**
   * Format byte sizes cleanly for UI display.
   */
  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) {
      return "0 B";
    }
    if (n < 1024) {
      return `${Math.round(n)} B`;
    }
    if (n < 1024 * 1024) {
      return `${(n / 1024).toFixed(1)} KB`;
    }
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  /**
   * Compute percentage reduction from beforeBytes to afterBytes.
   */
  function calcSavingsPercent(beforeBytes, afterBytes) {
    const before = Number(beforeBytes);
    const after = Number(afterBytes);
    if (!Number.isFinite(before) || before <= 0 || !Number.isFinite(after)) {
      return 0;
    }
    return Math.round(((before - after) / before) * 1000) / 10;
  }

  return {
    calculateInvoice,
    analyzeText,
    toHalfWidthAscii,
    toFullWidthAscii,
    seirekiToWareki,
    warekiToSeireki,
    formatBytes,
    calcSavingsPercent,
  };
});

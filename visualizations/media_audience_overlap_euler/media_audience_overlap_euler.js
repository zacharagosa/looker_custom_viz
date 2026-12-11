/**
 * Media Audience Overlap & Co-Viewing Euler Matrix - Looker Custom Visualization
 * Built with D3.js v7
 *
 * Chart-first media audience deduplication, cross-platform co-viewing, and
 * incremental reach engine for broadcast networks, streaming services, and media planners.
 *
 * Layout Paradigms (Display -> Visual Paradigm):
 *   1. "euler_circles": Proportional-area Euler / Venn circles with truthful
 *      conditional overlap (overlapping pairs attract proportionally to shared segment
 *      profile; disjoint pairs enforce strict non-overlap separation) + exact
 *      bounding-box viewport fitting and adaptive internal/callout labels.
 *   2. "overlap_matrix": Responsive pairwise co-viewing & duplication matrix
 *      with volume overlap %, profile affinity %, and drill-down.
 *   3. "reach_composition": Horizontal exclusive vs. contested/shared incremental
 *      reach bars computed empirically from segment competition (plus target line).
 *   4. "demographic_affinity": Empirical demographic x network bubble matrix
 *      with target benchmark highlighting and drill-down.
 *
 * Engineering Standards:
 * - Chart-first minimalism: 90%+ viewport dedicated to the visualization by default
 *   (hudMode defaults to "none", showSearch defaults to false).
 * - Strict 2-tab options ("Display" and "Style") with dynamic query-driven
 *   field-role dropdowns via Looker `registerOptions`.
 * - Debounced ResizeObserver (<4px guard), never sets width/height 100% on `element`.
 * - XSS-safe `escapeHtml`, guarded `clearErrors`/`addError`, `LookerCharts.Utils.openDrillMenu`.
 */

(function () {
  function ensureD3(callback) {
    if (window.d3 && typeof window.d3.scaleLinear === "function" && typeof window.d3.forceSimulation === "function") {
      callback(window.d3);
      return;
    }
    var existing = document.querySelector('script[src*="d3.v7"]');
    if (existing) {
      var interval = setInterval(function () {
        if (window.d3 && typeof window.d3.scaleLinear === "function" && typeof window.d3.forceSimulation === "function") {
          clearInterval(interval);
          callback(window.d3);
        }
      }, 50);
      return;
    }
    var script = document.createElement("script");
    script.src = "https://d3js.org/d3.v7.min.js";
    script.onload = function () {
      callback(window.d3);
    };
    document.head.appendChild(script);
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  var THEMES = {
    sunset_media: {
      name: "Sunset Media (Editorial Light)",
      colors: ["#ea580c", "#2563eb", "#db2777", "#0d9488", "#d97706", "#7c3aed", "#0284c7", "#e11d48"],
      bg: "#ffffff",
      text: "#0f172a",
      subtext: "#475569",
      border: "#e2e8f0",
      grid: "#f1f5f9",
      cardBg: "#f8fafc",
      positive: "#059669",
      negative: "#dc2626",
      isDark: false
    },
    google_enterprise: {
      name: "Google Enterprise",
      colors: ["#1a73e8", "#ea4335", "#0d9488", "#f59e0b", "#9334e6", "#00acc1", "#ff7043", "#5c6bc0"],
      bg: "#ffffff",
      text: "#202124",
      subtext: "#5f6368",
      border: "#dadce0",
      grid: "#e8eaed",
      cardBg: "#f8f9fa",
      positive: "#137333",
      negative: "#c5221f",
      isDark: false
    },
    wellverse_healthcare: {
      name: "Wellverse Healthcare",
      colors: ["#1e3a8a", "#059669", "#0284c7", "#f59e0b", "#8b5cf6", "#0ea5e9", "#10b981", "#64748b"],
      bg: "#ffffff",
      text: "#0f172a",
      subtext: "#64748b",
      border: "#cbd5e1",
      grid: "#f1f5f9",
      cardBg: "#f8fafc",
      positive: "#059669",
      negative: "#dc2626",
      isDark: false
    },
    modern_slate: {
      name: "Modern Slate",
      colors: ["#2563eb", "#0f172a", "#10b981", "#e11d48", "#f59e0b", "#8b5cf6", "#06b6d4", "#64748b"],
      bg: "#ffffff",
      text: "#0f172a",
      subtext: "#64748b",
      border: "#e2e8f0",
      grid: "#f1f5f9",
      cardBg: "#f8fafc",
      positive: "#059669",
      negative: "#dc2626",
      isDark: false
    },
    cyberpunk_dark: {
      name: "Cyberpunk Dark (Midnight)",
      colors: ["#00f5d4", "#d946ef", "#38bdf8", "#818cf8", "#f43f5e", "#fbbf24", "#4ade80", "#ec4899"],
      bg: "#0b0f19",
      text: "#f9fafb",
      subtext: "#9ca3af",
      border: "#1f2937",
      grid: "#1e293b",
      cardBg: "#111827",
      positive: "#34d399",
      negative: "#f43f5e",
      isDark: true
    },
    emerald_finops: {
      name: "Emerald FinOps",
      colors: ["#059669", "#0284c7", "#0d9488", "#d97706", "#065f46", "#6366f1", "#10b981", "#0f766e"],
      bg: "#ffffff",
      text: "#064e3b",
      subtext: "#047857",
      border: "#d1fae5",
      grid: "#ecfdf5",
      cardBg: "#f0fdf4",
      positive: "#059669",
      negative: "#dc2626",
      isDark: false
    },
    executive_slate: {
      name: "Executive Slate",
      colors: ["#1e293b", "#0284c7", "#059669", "#d97706", "#dc2626", "#7c3aed", "#475569", "#0891b2"],
      bg: "#ffffff",
      text: "#0f172a",
      subtext: "#64748b",
      border: "#cbd5e1",
      grid: "#f1f5f9",
      cardBg: "#f8fafc",
      positive: "#059669",
      negative: "#dc2626",
      isDark: false
    }
  };

  function resolveField(list, overrideVal, defaultIdx) {
    if (!list || list.length === 0) return null;
    if (overrideVal !== undefined && overrideVal !== null && String(overrideVal).trim() !== "") {
      var trimmed = String(overrideVal).trim();
      for (var i = 0; i < list.length; i++) {
        if (list[i].name === trimmed || list[i].label === trimmed || list[i].label_short === trimmed) {
          return list[i];
        }
      }
      var idx = parseInt(trimmed, 10);
      if (!isNaN(idx) && idx >= 1 && idx <= list.length) {
        return list[idx - 1];
      }
    }
    return defaultIdx >= 0 && defaultIdx < list.length ? list[defaultIdx] : null;
  }

  function collectLinks(row, primaryMeas, dims, meas) {
    var links = [];
    var seen = {};
    function pushLinks(arr) {
      if (!arr || !arr.length) return;
      for (var i = 0; i < arr.length; i++) {
        var lnk = arr[i];
        var key = (lnk.url || "") + "|" + (lnk.label || "");
        if (!seen[key]) {
          seen[key] = true;
          links.push(lnk);
        }
      }
    }
    if (primaryMeas && row[primaryMeas.name]) pushLinks(row[primaryMeas.name].links);
    if (dims) {
      for (var d = 0; d < dims.length; d++) {
        if (row[dims[d].name]) pushLinks(row[dims[d].name].links);
      }
    }
    if (meas) {
      for (var m = 0; m < meas.length; m++) {
        if (row[meas[m].name]) pushLinks(row[meas[m].name].links);
      }
    }
    return links;
  }

  function formatValue(val, fmt, lookerRendered) {
    if (val === null || val === undefined || isNaN(val)) return "-";
    if (fmt === "auto" && lookerRendered) return lookerRendered;
    var abs = Math.abs(val);
    var sign = val < 0 ? "-" : "";

    switch (fmt) {
      case "compact_currency":
        if (abs >= 1e9) return sign + "$" + (abs / 1e9).toFixed(2) + "B";
        if (abs >= 1e6) return sign + "$" + (abs / 1e6).toFixed(2) + "M";
        if (abs >= 1e3) return sign + "$" + (abs / 1e3).toFixed(1) + "K";
        return sign + "$" + abs.toFixed(abs % 1 === 0 ? 0 : 2);
      case "full_currency":
        return sign + "$" + abs.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
      case "compact_number":
        if (abs >= 1e9) return sign + (abs / 1e9).toFixed(2) + "B";
        if (abs >= 1e6) return sign + (abs / 1e6).toFixed(2) + "M";
        if (abs >= 1e3) return sign + (abs / 1e3).toFixed(1) + "K";
        return sign + (abs >= 10 ? Math.round(abs).toLocaleString() : abs.toFixed(1));
      case "percentage":
      case "percent":
        return (val * (abs <= 1.0 ? 100 : 1)).toFixed(1) + "%";
      case "decimal_2":
        return sign + abs.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      case "raw":
        return String(val);
      case "auto":
      case "full_number":
      default:
        if (lookerRendered) return lookerRendered;
        return sign + abs.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    }
  }

  function makeHudCard(label, valStr, subStr, subColor, theme, isDark, fontScale) {
    var card = document.createElement("div");
    card.style.flex = "1 1 130px";
    card.style.minWidth = "120px";
    card.style.padding = (6 * fontScale) + "px " + (11 * fontScale) + "px";
    card.style.borderRadius = "7px";
    card.style.backgroundColor = isDark ? "rgba(30, 41, 59, 0.85)" : theme.cardBg;
    card.style.border = "1px solid " + theme.border;
    card.style.display = "flex";
    card.style.flexDirection = "column";
    card.style.gap = "2px";

    var lbl = document.createElement("div");
    lbl.style.fontSize = (9.5 * fontScale) + "px";
    lbl.style.fontWeight = "600";
    lbl.style.textTransform = "uppercase";
    lbl.style.letterSpacing = "0.04em";
    lbl.style.color = theme.subtext;
    lbl.textContent = label;
    card.appendChild(lbl);

    var val = document.createElement("div");
    val.style.fontSize = (14.5 * fontScale) + "px";
    val.style.fontWeight = "700";
    val.style.color = theme.text;
    val.textContent = valStr;
    card.appendChild(val);

    if (subStr) {
      var sub = document.createElement("div");
      sub.style.fontSize = (9.5 * fontScale) + "px";
      sub.style.fontWeight = "600";
      sub.style.color = subColor || theme.subtext;
      sub.style.whiteSpace = "nowrap";
      sub.style.overflow = "hidden";
      sub.style.textOverflow = "ellipsis";
      sub.textContent = subStr;
      card.appendChild(sub);
    }
    return card;
  }

  function hexToRgba(hex, alpha) {
    if (!hex || hex[0] !== "#") return "rgba(15,23,42," + alpha + ")";
    var clean = hex.slice(1);
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var n = parseInt(clean, 16);
    if (isNaN(n)) return "rgba(15,23,42," + alpha + ")";
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
  }

  var visObject = {
    id: "media_audience_overlap_euler",
    label: "Media Audience Overlap & Co-Viewing Euler Matrix",
    options: {
      // ==========================================
      // SECTION 1: DISPLAY (Strictly 2 tabs rule)
      // ==========================================
      layoutMode: {
        type: "string",
        label: "Visual Paradigm & Layout Mode",
        display: "select",
        values: [
          { "Proportional Euler / Venn Circles": "euler_circles" },
          { "Co-Viewing & Duplication Matrix": "overlap_matrix" },
          { "Exclusive vs Shared Reach Composition": "reach_composition" },
          { "Demographic Affinity Bubbles": "demographic_affinity" }
        ],
        default: "euler_circles",
        section: "Display",
        order: 1
      },
      networkFieldOverride: {
        type: "string",
        label: "Primary Network / Platform Dimension",
        display: "select",
        values: [{ "Auto (run query to populate)": "" }],
        default: "",
        section: "Display",
        order: 2
      },
      segmentFieldOverride: {
        type: "string",
        label: "Content Segment / Genre Dimension",
        display: "select",
        values: [{ "Auto / None": "" }],
        default: "",
        section: "Display",
        order: 3
      },
      demoFieldOverride: {
        type: "string",
        label: "Target Demographic Dimension",
        display: "select",
        values: [{ "Auto / None": "" }],
        default: "",
        section: "Display",
        order: 4
      },
      reachMeasureOverride: {
        type: "string",
        label: "Reach / Ratings Measure",
        display: "select",
        values: [{ "Auto (run query to populate)": "" }],
        default: "",
        section: "Display",
        order: 5
      },
      secondaryMeasureOverride: {
        type: "string",
        label: "Secondary Measure (Spend / Spots)",
        display: "select",
        values: [{ "Auto / None": "" }],
        default: "",
        section: "Display",
        order: 6
      },
      targetCalculationMode: {
        type: "string",
        label: "Target Benchmark Mode",
        display: "select",
        values: [
          { "None": "none" },
          { "Dataset Mean Reach": "dataset_mean" },
          { "Dataset Median Reach": "dataset_median" },
          { "Top P90 Benchmark": "percentile_p90" },
          { "Fixed Custom Target Value": "fixed" }
        ],
        default: "none",
        section: "Display",
        order: 7
      },
      fixedTargetValue: {
        type: "number",
        label: "Fixed Benchmark Target Value",
        default: 0,
        section: "Display",
        order: 8
      },
      referenceLineLabel: {
        type: "string",
        label: "Benchmark Reference Line Label",
        default: "Target Reach",
        section: "Display",
        order: 9
      },
      sortBy: {
        type: "string",
        label: "Entity Sort Order",
        display: "select",
        values: [
          { "Total Reach Descending (Largest First)": "reach_desc" },
          { "Total Reach Ascending (Smallest First)": "reach_asc" },
          { "Co-Viewing Overlap Descending": "overlap_desc" },
          { "Alphabetical Network Name": "alpha" }
        ],
        default: "reach_desc",
        section: "Display",
        order: 10
      },
      topNLimit: {
        type: "string",
        label: "Top-N Networks / Entities Capacity",
        display: "select",
        values: [
          { "Top 4 Entities (High Clarity)": "4" },
          { "Top 5 Entities": "5" },
          { "Top 6 Entities": "6" },
          { "Top 8 Entities": "8" },
          { "All Entities (No Cap)": "all" }
        ],
        default: "6",
        section: "Display",
        order: 11
      },
      bundleOther: {
        type: "boolean",
        label: "Bundle Remainder into '(Other)'",
        default: true,
        section: "Display",
        order: 12
      },
      suppressZeroNull: {
        type: "boolean",
        label: "Suppress Zero / Null Audience Rows",
        default: true,
        section: "Display",
        order: 13
      },
      hudMode: {
        type: "string",
        label: "Executive Media Scorecard HUD Mode",
        display: "select",
        values: [
          { "Hidden (Chart-First Default)": "none" },
          { "Compact Metric Strip": "compact_strip" },
          { "Full Media Scorecard HUD (Top Band)": "scorecard" }
        ],
        default: "none",
        section: "Display",
        order: 14
      },
      showDataLabels: {
        type: "string",
        label: "Data Value Labels Density",
        display: "select",
        values: [
          { "All Labels Visible": "all" },
          { "Dominant Peaks Only": "peaks_only" },
          { "Hidden": "off" }
        ],
        default: "all",
        section: "Display",
        order: 15
      },
      showTooltips: {
        type: "boolean",
        label: "Enable Cross-Platform Hover Tooltips",
        default: true,
        section: "Display",
        order: 16
      },
      customTitle: {
        type: "string",
        label: "Custom Chart Title Override",
        default: "",
        section: "Display",
        order: 17
      },
      customSubtitle: {
        type: "string",
        label: "Custom Subtitle Override",
        default: "",
        section: "Display",
        order: 18
      },
      showSearch: {
        type: "boolean",
        label: "Show Search & Filter Bar",
        default: false,
        section: "Display",
        order: 19
      },

      // ==========================================
      // SECTION 2: STYLE (Strictly 2 tabs rule)
      // ==========================================
      colorTheme: {
        type: "string",
        label: "Brand Palette Preset",
        display: "select",
        values: [
          { "Sunset Media (Editorial Light)": "sunset_media" },
          { "Google Enterprise": "google_enterprise" },
          { "Wellverse Healthcare": "wellverse_healthcare" },
          { "Modern Slate": "modern_slate" },
          { "Cyberpunk Dark (Midnight)": "cyberpunk_dark" },
          { "Emerald FinOps": "emerald_finops" },
          { "Executive Slate": "executive_slate" },
          { "Custom Hex Override": "custom" }
        ],
        default: "sunset_media",
        section: "Style",
        order: 1
      },
      customPrimaryColor: {
        type: "string",
        label: "Custom Primary / Brand Hex Override",
        display: "color",
        default: "",
        section: "Style",
        order: 2
      },
      customPositiveColor: {
        type: "string",
        label: "Custom Positive / High-Affinity Hex",
        display: "color",
        default: "",
        section: "Style",
        order: 3
      },
      customNegativeColor: {
        type: "string",
        label: "Custom Low-Affinity / Isolated Hex",
        display: "color",
        default: "",
        section: "Style",
        order: 4
      },
      metricPolarity: {
        type: "string",
        label: "Metric Polarity (Goal Direction)",
        display: "select",
        values: [
          { "Higher is Better (Reach / GRPs / Total Audience)": "higher_better" },
          { "Lower is Better (CPM / Cost / Churn)": "lower_better" }
        ],
        default: "higher_better",
        section: "Style",
        order: 5
      },
      fontScale: {
        type: "string",
        label: "Typography & Font Scaling",
        display: "select",
        values: [
          { "Compact (Dense Dashboard Tiles)": "compact" },
          { "Standard (Balanced)": "standard" },
          { "Large Presentation (Executive Boardroom)": "large" }
        ],
        default: "standard",
        section: "Style",
        order: 6
      },
      valueFormat: {
        type: "string",
        label: "Value & Metric Format",
        display: "select",
        values: [
          { "Compact Number (1.2M / 45K)": "compact_number" },
          { "Auto (Looker Formatted)": "auto" },
          { "Compact Currency ($1.2M / $45K)": "compact_currency" },
          { "Full Number (1,234,567)": "full_number" },
          { "Percentage (12.4%)": "percentage" },
          { "Decimal 2dp (1,234.56)": "decimal_2" },
          { "Raw (Exact Database Value)": "raw" }
        ],
        default: "compact_number",
        section: "Style",
        order: 7
      },
      shapeOpacity: {
        type: "number",
        label: "Circle / Overlap Fill Opacity (0.2 to 0.9)",
        default: 0.42,
        section: "Style",
        order: 8
      }
    },

    _registerDynamicFieldOptions: function (queryResponse) {
      var self = this;
      var FIELD_ROLE_OPTIONS = {
        networkFieldOverride: { role: "dimension", defaultIdx: 0 },
        segmentFieldOverride: { role: "dimension", defaultIdx: 1 },
        demoFieldOverride: { role: "dimension", defaultIdx: 2 },
        reachMeasureOverride: { role: "measure", defaultIdx: 0 },
        secondaryMeasureOverride: { role: "measure", defaultIdx: 1 }
      };
      if (!queryResponse || !queryResponse.fields || typeof self.trigger !== "function") return;
      var f = queryResponse.fields;
      var dims = (f.dimensions && f.dimensions.length) ? f.dimensions : (f.dimension_like || []);
      var meas = (f.measures && f.measures.length) ? f.measures : (f.measure_like || []);
      if (!meas.length && f.table_calculations && f.table_calculations.length) meas = f.table_calculations;

      var signature = dims.map(function (d) { return d.name; }).join("|") + "::" + meas.map(function (m) { return m.name; }).join("|");
      if (self._dynamicFieldSignature === signature) return;
      self._dynamicFieldSignature = signature;

      if (!self._baseOptions) self._baseOptions = self.options || {};
      var newOptions = {};
      Object.keys(self._baseOptions).forEach(function (k) {
        newOptions[k] = Object.assign({}, self._baseOptions[k]);
      });

      function fieldLabel(fld) { return fld.label || fld.label_short || fld.name; }

      Object.keys(FIELD_ROLE_OPTIONS).forEach(function (key) {
        var spec = FIELD_ROLE_OPTIONS[key];
        if (!newOptions[key]) return;
        var list = spec.role === "measure" ? meas : dims;
        var autoField = spec.defaultIdx >= 0 && spec.defaultIdx < list.length ? list[spec.defaultIdx] : null;
        var autoLabel = autoField ? ("Auto \u2192 " + fieldLabel(autoField)) : "Auto / None";
        var values = [];
        var autoEntry = {};
        autoEntry[autoLabel] = "";
        values.push(autoEntry);
        var seenName = {};
        var seenLbl = {};
        for (var i = 0; i < list.length; i++) {
          var fld = list[i];
          if (seenName[fld.name]) continue;
          seenName[fld.name] = true;
          var lbl = fieldLabel(fld);
          if (seenLbl[lbl]) lbl = lbl + " (" + fld.name + ")";
          seenLbl[lbl] = true;
          var entry = {};
          entry[lbl] = fld.name;
          values.push(entry);
        }
        newOptions[key].type = "string";
        newOptions[key].display = "select";
        newOptions[key].values = values;
        newOptions[key].default = "";
      });

      try {
        self.trigger("registerOptions", newOptions);
      } catch (e) {
        console.warn("registerOptions unavailable in this host:", e);
      }
    },

    create: function (element, config) {
      this._element = element;
      this._setupResizeObserver(element);

      // Never override Looker's element width/height with 100%
      element.style.boxSizing = "border-box";
      element.style.padding = "0";
      element.style.overflow = "hidden";
      element.innerHTML = "";

      var container = document.createElement("div");
      container.className = "media-euler-container";
      container.style.boxSizing = "border-box";
      container.style.width = "100%";
      container.style.height = "100%";
      container.style.display = "flex";
      container.style.flexDirection = "column";
      container.style.overflow = "hidden";
      container.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, Helvetica, Arial, sans-serif";
      element.appendChild(container);

      if (this._tooltip && this._tooltip.parentNode) {
        this._tooltip.parentNode.removeChild(this._tooltip);
      }
      var tooltip = document.createElement("div");
      tooltip.className = "media-euler-tooltip";
      tooltip.style.position = "fixed";
      tooltip.style.display = "none";
      tooltip.style.pointerEvents = "none";
      tooltip.style.zIndex = "99999";
      tooltip.style.padding = "10px 14px";
      tooltip.style.borderRadius = "8px";
      tooltip.style.fontSize = "12px";
      tooltip.style.lineHeight = "1.45";
      tooltip.style.boxShadow = "0 10px 28px rgba(15, 23, 42, 0.18)";
      tooltip.style.maxWidth = "320px";
      tooltip.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif";
      document.body.appendChild(tooltip);
      this._tooltip = tooltip;
      this._searchTerm = "";
    },

    _setupResizeObserver: function (element) {
      var self = this;
      if (this._resizeObserver) {
        try { this._resizeObserver.disconnect(); } catch (e) {}
        this._resizeObserver = null;
      }
      if (typeof ResizeObserver !== "undefined" && element) {
        this._resizeObserver = new ResizeObserver(function () {
          self._onResize();
        });
        this._resizeObserver.observe(element);
      }
      if (!this._windowResizeBound) {
        this._windowResizeBound = true;
        window.addEventListener("resize", function () {
          self._onResize();
        });
      }
    },

    _onResize: function () {
      var self = this;
      if (!self._lastData || !self._lastQueryResponse) return;
      var el = self._element || self._lastElement;
      if (!el) return;

      var curW = el.clientWidth || 0;
      var curH = el.clientHeight || 0;
      if (curW <= 10 || curH <= 10) return;

      if (self._lastRenderW && self._lastRenderH) {
        if (Math.abs(curW - self._lastRenderW) < 4 && Math.abs(curH - self._lastRenderH) < 4) {
          return;
        }
      }

      if (self._resizeTimer) {
        clearTimeout(self._resizeTimer);
      }
      self._resizeTimer = setTimeout(function () {
        if (self._lastData && self._lastQueryResponse) {
          self.updateAsync(
            self._lastData,
            el,
            self._lastConfig,
            self._lastQueryResponse,
            self._lastDetails,
            function () {}
          );
        }
      }, 60);
    },

    updateAsync: function (data, element, config, queryResponse, details, done) {
      this._registerDynamicFieldOptions(queryResponse);
      this._element = element;
      this._lastElement = element;
      this._lastData = data;
      this._lastConfig = config || {};
      this._lastQueryResponse = queryResponse;
      this._lastDetails = details;
      this._lastRenderW = (element && element.clientWidth) || 0;
      this._lastRenderH = (element && element.clientHeight) || 0;

      if (!this._resizeObserver && element) {
        this._setupResizeObserver(element);
      }

      var self = this;
      ensureD3(function (d3) {
        try {
          self._render(d3, data, element, config || {}, queryResponse);
          done();
        } catch (err) {
          console.error("Media Audience Overlap Euler Render Error:", err);
          if (typeof self.addError === "function") {
            try {
              self.addError({
                title: "Rendering Error",
                message: err.message || "Failed to render Media Audience Overlap & Co-Viewing Euler Matrix."
              });
            } catch (e) {}
          }
          done();
        }
      });
    },

    _showTooltip: function (event, html, borderColor, theme, isDark, config) {
      if (config.showTooltips === false || !this._tooltip) return;
      this._tooltip.style.display = "block";
      this._tooltip.style.backgroundColor = isDark ? "rgba(15, 23, 42, 0.96)" : "rgba(255, 255, 255, 0.98)";
      this._tooltip.style.border = "1px solid " + (borderColor || theme.border);
      this._tooltip.style.color = theme.text;
      this._tooltip.innerHTML = html;
      this._moveTooltip(event);
    },

    _moveTooltip: function (event) {
      if (!this._tooltip || this._tooltip.style.display === "none") return;
      var pad = 14;
      var vw = window.innerWidth || 1200;
      var vh = window.innerHeight || 800;
      var rect = this._tooltip.getBoundingClientRect();
      var left = event.clientX + pad;
      var top = event.clientY + pad;
      if (left + rect.width > vw - 10) left = Math.max(8, event.clientX - rect.width - pad);
      if (top + rect.height > vh - 10) top = Math.max(8, event.clientY - rect.height - pad);
      this._tooltip.style.left = left + "px";
      this._tooltip.style.top = top + "px";
    },

    _hideTooltip: function () {
      if (this._tooltip) this._tooltip.style.display = "none";
    },

    _render: function (d3, data, element, config, queryResponse) {
      var self = this;
      if (typeof this.clearErrors === "function") {
        try { this.clearErrors(); } catch (e) {}
      }

      if (element && (!element.clientHeight || element.clientHeight < 10)) {
        element.style.height = "100%";
      }

      var container = element.querySelector(".media-euler-container");
      if (!container) {
        element.innerHTML = "";
        container = document.createElement("div");
        container.className = "media-euler-container";
        container.style.boxSizing = "border-box";
        container.style.width = "100%";
        container.style.height = "100%";
        container.style.display = "flex";
        container.style.flexDirection = "column";
        container.style.overflow = "hidden";
        container.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif";
        element.appendChild(container);
      }
      container.innerHTML = "";
      this._hideTooltip();

      if (!data || !data.length) {
        if (typeof this.addError === "function") {
          try {
            this.addError({
              title: "No Data",
              message: "The query returned no data rows to visualize."
            });
          } catch (e) {}
        }
        return;
      }

      var fields = (queryResponse && queryResponse.fields) || {};
      var dims = (fields.dimensions && fields.dimensions.length) ? fields.dimensions : (fields.dimension_like || []);
      var meas = (fields.measures && fields.measures.length) ? fields.measures : (fields.measure_like || []);
      if (!meas.length && fields.table_calculations && fields.table_calculations.length) meas = fields.table_calculations;

      if (dims.length === 0) {
        if (typeof this.addError === "function") {
          try {
            this.addError({
              title: "Dimensions Required",
              message: "Requires at least 1 Dimension (Network / Platform) and optionally Segment/Genre & Demographic dimensions."
            });
          } catch (e) {}
        }
        return;
      }
      if (meas.length === 0) {
        if (typeof this.addError === "function") {
          try {
            this.addError({
              title: "Measures Required",
              message: "Requires at least 1 quantitative Measure (Reach, GRPs, or Impressions)."
            });
          } catch (e) {}
        }
        return;
      }

      // Resolve fields
      var networkField = resolveField(dims, config.networkFieldOverride, 0);
      var segmentField = dims.length > 1 ? resolveField(dims, config.segmentFieldOverride, 1) : null;
      var demoField = dims.length > 2 ? resolveField(dims, config.demoFieldOverride, 2) : null;
      if (segmentField && networkField && segmentField.name === networkField.name) segmentField = null;
      if (demoField && ((networkField && demoField.name === networkField.name) || (segmentField && demoField.name === segmentField.name))) {
        demoField = null;
      }

      var reachField = resolveField(meas, config.reachMeasureOverride, 0);
      var secondaryField = meas.length > 1 ? resolveField(meas, config.secondaryMeasureOverride, 1) : null;
      if (secondaryField && reachField && secondaryField.name === reachField.name) secondaryField = null;

      if (!networkField || !reachField) {
        if (typeof this.addError === "function") {
          try {
            this.addError({
              title: "Field Configuration Error",
              message: "Could not resolve valid Network Dimension and Reach Measure."
            });
          } catch (e) {}
        }
        return;
      }

      // Configuration & Theme
      var layoutMode = config.layoutMode || "euler_circles";
      var colorThemeKey = config.colorTheme || "sunset_media";
      var baseTheme = THEMES[colorThemeKey] || THEMES.sunset_media;
      var theme = Object.assign({}, baseTheme);
      var isDark = !!theme.isDark;

      if (colorThemeKey === "custom") {
        theme = {
          name: "Custom",
          colors: [
            config.customPrimaryColor || "#ea580c",
            config.customPositiveColor || "#2563eb",
            config.customNegativeColor || "#db2777",
            "#0d9488", "#d97706", "#7c3aed", "#0284c7", "#e11d48"
          ],
          bg: "#ffffff",
          text: "#0f172a",
          subtext: "#475569",
          border: "#e2e8f0",
          grid: "#f1f5f9",
          cardBg: "#f8fafc",
          positive: config.customPositiveColor || "#059669",
          negative: config.customNegativeColor || "#dc2626",
          isDark: false
        };
      }

      var paletteColors = theme.colors.slice();
      if (config.customPrimaryColor) paletteColors[0] = config.customPrimaryColor;
      if (config.customPositiveColor) theme.positive = config.customPositiveColor;
      if (config.customNegativeColor) theme.negative = config.customNegativeColor;

      container.style.backgroundColor = theme.bg;
      container.style.color = theme.text;

      var fontScale = 1.0;
      if (config.fontScale === "compact") fontScale = 0.88;
      else if (config.fontScale === "large") fontScale = 1.18;

      var shapeOpacity = Number(config.shapeOpacity);
      if (isNaN(shapeOpacity)) shapeOpacity = 0.42;
      shapeOpacity = Math.max(0.2, Math.min(0.9, shapeOpacity));

      var valueFormat = config.valueFormat || "compact_number";
      var hudMode = config.hudMode || "none";
      var showDataLabels = config.showDataLabels || "all";
      var suppressZeroNull = config.suppressZeroNull !== false;
      var polarity = config.metricPolarity || "higher_better";
      var reachLabel = reachField.label_short || reachField.label || "Reach";
      var secLabel = secondaryField ? (secondaryField.label_short || secondaryField.label || "Secondary") : null;

      // -------------------------------------------------------------
      // Client-Side Aggregation (Empirical, Zero-Mocking)
      // -------------------------------------------------------------
      var networkMap = {};
      var segmentSet = new Set();
      var demoSet = new Set();
      var networkSegmentMap = {};
      var networkDemoMap = {};
      var activeOverlapDim = segmentField || demoField;
      var overlapKeyTotals = {};

      for (var r = 0; r < data.length; r++) {
        var row = data[r];
        var netCell = row[networkField.name];
        var netVal = netCell ? String(netCell.rendered || netCell.value || "Unknown").trim() : "Unknown";
        var reachCell = row[reachField.name];
        var reachVal = (reachCell && reachCell.value !== null && reachCell.value !== undefined) ? Number(reachCell.value) : 0;
        var secCell = secondaryField ? row[secondaryField.name] : null;
        var secVal = (secCell && secCell.value !== null && secCell.value !== undefined) ? Number(secCell.value) : 0;

        if (suppressZeroNull && (!reachVal || isNaN(reachVal) || reachVal <= 0)) continue;
        if (isNaN(reachVal)) reachVal = 0;
        if (isNaN(secVal)) secVal = 0;

        var segVal = segmentField && row[segmentField.name] && row[segmentField.name].value !== null
          ? String(row[segmentField.name].rendered || row[segmentField.name].value).trim()
          : null;
        var demVal = demoField && row[demoField.name] && row[demoField.name].value !== null
          ? String(row[demoField.name].rendered || row[demoField.name].value).trim()
          : null;

        if (segVal) segmentSet.add(segVal);
        if (demVal) demoSet.add(demVal);

        if (!networkMap[netVal]) {
          networkMap[netVal] = {
            id: netVal,
            name: netVal,
            reach: 0,
            secondary: 0,
            rowCount: 0,
            segments: {},
            demos: {},
            drillLinks: collectLinks(row, reachField, dims, meas)
          };
          networkSegmentMap[netVal] = {};
          networkDemoMap[netVal] = {};
        }

        networkMap[netVal].reach += reachVal;
        networkMap[netVal].secondary += secVal;
        networkMap[netVal].rowCount += 1;

        var ovKey = segVal || demVal;
        if (ovKey) {
          networkSegmentMap[netVal][ovKey] = (networkSegmentMap[netVal][ovKey] || 0) + reachVal;
          networkMap[netVal].segments[ovKey] = (networkMap[netVal].segments[ovKey] || 0) + reachVal;
          overlapKeyTotals[ovKey] = (overlapKeyTotals[ovKey] || 0) + reachVal;
        }
        if (demVal) {
          networkDemoMap[netVal][demVal] = (networkDemoMap[netVal][demVal] || 0) + reachVal;
          networkMap[netVal].demos[demVal] = (networkMap[netVal].demos[demVal] || 0) + reachVal;
        }
      }

      var networks = Object.keys(networkMap).map(function (k) { return networkMap[k]; });
      if (!networks.length) {
        if (typeof this.addError === "function") {
          try {
            this.addError({
              title: "No Positive Data",
              message: "All returned rows had zero or null values for the reach measure."
            });
          } catch (e) {}
        }
        return;
      }

      // Compute preliminary overlap score per network before Top-N / sorting
      function computePairwiseOverlap(allNets) {
        var mat = [];
        var hasSegDim = activeOverlapDim !== null && Object.keys(overlapKeyTotals).length > 0;
        for (var i = 0; i < allNets.length; i++) {
          mat[i] = [];
          var a = allNets[i];
          var segsA = a.segments || {};
          var keysA = Object.keys(segsA);
          for (var j = 0; j < allNets.length; j++) {
            var b = allNets[j];
            if (i === j) {
              mat[i][j] = {
                a: a.name,
                b: b.name,
                pair: a.name + " (Self)",
                sharedReach: a.reach,
                overlapRate: 1.0,
                profileAffinity: 1.0,
                jaccard: 1.0,
                sharedSegments: keysA
              };
            } else {
              var segsB = b.segments || {};
              var sharedSegs = [];
              var sharedMin = 0;
              var unionMax = 0;
              var profileOverlap = 0;
              if (hasSegDim) {
                var allKeys = {};
                keysA.forEach(function (k) { allKeys[k] = true; });
                Object.keys(segsB).forEach(function (k) { allKeys[k] = true; });
                Object.keys(allKeys).forEach(function (k) {
                  var va = segsA[k] || 0;
                  var vb = segsB[k] || 0;
                  if (va > 0 && vb > 0) {
                    sharedSegs.push(k);
                    sharedMin += Math.min(va, vb);
                    profileOverlap += Math.min(va / Math.max(1e-9, a.reach), vb / Math.max(1e-9, b.reach));
                  }
                  unionMax += Math.max(va, vb);
                });
              }
              var ruzicka = unionMax > 0 ? (sharedMin / unionMax) : 0;
              // Blended geometric affinity: profile similarity weighted by volume presence
              var effectiveOverlap = sharedSegs.length > 0 ? Math.min(1.0, (profileOverlap * 0.65) + (ruzicka * 0.35)) : 0;
              mat[i][j] = {
                a: a.name,
                b: b.name,
                pair: a.name + " \u2229 " + b.name,
                sharedReach: sharedMin,
                overlapRate: effectiveOverlap,
                profileAffinity: profileOverlap,
                jaccard: ruzicka,
                sharedSegments: sharedSegs
              };
            }
          }
        }
        return mat;
      }

      // Sort pre-rollup if sorting by reach or alpha
      var sortBy = config.sortBy || "reach_desc";
      if (sortBy === "reach_desc") {
        networks.sort(function (a, b) { return b.reach - a.reach; });
      } else if (sortBy === "reach_asc") {
        networks.sort(function (a, b) { return a.reach - b.reach; });
      } else if (sortBy === "alpha") {
        networks.sort(function (a, b) { return a.name.localeCompare(b.name); });
      } else if (sortBy === "overlap_desc") {
        var preMat = computePairwiseOverlap(networks);
        networks.forEach(function (net, idx) {
          var sumOv = 0;
          for (var j = 0; j < networks.length; j++) {
            if (j !== idx) sumOv += preMat[idx][j].overlapRate;
          }
          net._avgOv = networks.length > 1 ? sumOv / (networks.length - 1) : 0;
        });
        networks.sort(function (a, b) { return (b._avgOv - a._avgOv) || (b.reach - a.reach); });
      }

      // Top-N Limiter & '(Other)' Rollup
      var topN = config.topNLimit || "6";
      var bundleOther = config.bundleOther !== false;
      if (topN !== "all") {
        var cap = parseInt(topN, 10);
        if (!isNaN(cap) && cap > 0 && networks.length > cap) {
          if (bundleOther) {
            var topList = networks.slice(0, cap);
            var otherList = networks.slice(cap);
            var otherReach = 0;
            var otherSec = 0;
            var otherRows = 0;
            var otherSegs = {};
            var otherDemos = {};
            for (var oi = 0; oi < otherList.length; oi++) {
              var o = otherList[oi];
              otherReach += o.reach;
              otherSec += o.secondary;
              otherRows += o.rowCount;
              Object.keys(o.segments).forEach(function (sk) {
                otherSegs[sk] = (otherSegs[sk] || 0) + o.segments[sk];
              });
              Object.keys(o.demos).forEach(function (dk) {
                otherDemos[dk] = (otherDemos[dk] || 0) + o.demos[dk];
              });
            }
            topList.push({
              id: "Other (" + otherList.length + ")",
              name: "Other (" + otherList.length + ")",
              reach: otherReach,
              secondary: otherSec,
              rowCount: otherRows,
              segments: otherSegs,
              demos: otherDemos,
              isOther: true,
              drillLinks: []
            });
            networks = topList;
          } else {
            networks = networks.slice(0, cap);
          }
        }
      }

      // Assign palette colors
      for (var ni = 0; ni < networks.length; ni++) {
        networks[ni].color = paletteColors[ni % paletteColors.length];
      }

      // Compute final pairwise overlap matrix and empirical exclusive vs contested reach
      var overlapMatrix = computePairwiseOverlap(networks);
      var maxOverlapPair = { a: "", b: "", rate: 0, profileAffinity: 0, jaccard: 0, shared: 0 };
      var sumOverlapRate = 0;
      var overlapPairCount = 0;
      var overlappingPairCount = 0;

      for (var i = 0; i < networks.length; i++) {
        for (var j = i + 1; j < networks.length; j++) {
          var ov = overlapMatrix[i][j];
          sumOverlapRate += ov.overlapRate;
          overlapPairCount += 1;
          if (ov.overlapRate > 0.01) overlappingPairCount += 1;
          if (ov.overlapRate > maxOverlapPair.rate) {
            maxOverlapPair = {
              a: ov.a,
              b: ov.b,
              rate: ov.overlapRate,
              profileAffinity: ov.profileAffinity,
              jaccard: ov.jaccard,
              shared: ov.sharedReach
            };
          }
        }
      }

      // Empirical exclusive vs contested reach per network
      var totalGrossReach = 0;
      var totalExclusiveReach = 0;
      var hasAnySegmentDim = activeOverlapDim !== null && Object.keys(overlapKeyTotals).length > 0;
      var segmentUnionSum = 0;

      if (hasAnySegmentDim) {
        Object.keys(overlapKeyTotals).forEach(function (sk) {
          var maxInSeg = 0;
          var sumInSeg = 0;
          networks.forEach(function (net) {
            var v = net.segments[sk] || 0;
            if (v > maxInSeg) maxInSeg = v;
            sumInSeg += v;
          });
          // Unique floor + incremental partial overlap allowance
          segmentUnionSum += maxInSeg + (sumInSeg - maxInSeg) * 0.45;
        });
      }

      networks.forEach(function (net, idx) {
        totalGrossReach += net.reach;
        if (hasAnySegmentDim) {
          var contested = 0;
          Object.keys(net.segments).forEach(function (sk) {
            var myVal = net.segments[sk] || 0;
            var otherSum = 0;
            networks.forEach(function (other, oIdx) {
              if (oIdx !== idx) otherSum += (other.segments[sk] || 0);
            });
            contested += Math.min(myVal, otherSum);
          });
          net.contestedReach = contested;
          net.exclusiveReach = Math.max(0, net.reach - contested);
        } else {
          net.contestedReach = 0;
          net.exclusiveReach = net.reach;
        }
        totalExclusiveReach += net.exclusiveReach;
      });

      var avgOverlapRate = overlapPairCount > 0 ? (sumOverlapRate / overlapPairCount) : 0;
      var estimatedNetReach = hasAnySegmentDim
        ? Math.max(networks[0].reach, Math.min(totalGrossReach, segmentUnionSum))
        : totalGrossReach;

      // Benchmark Target Calculation (supports all modes)
      var reaches = networks.map(function (n) { return n.reach; }).sort(d3.ascending);
      var targetVal = null;
      var targetMode = config.targetCalculationMode || "none";
      if (targetMode === "dataset_mean") targetVal = d3.mean(reaches);
      else if (targetMode === "dataset_median") targetVal = d3.median(reaches);
      else if (targetMode === "percentile_p90") targetVal = d3.quantile(reaches, 0.90);
      else if (targetMode === "fixed" && Number(config.fixedTargetValue) > 0) targetVal = Number(config.fixedTargetValue);

      var benchmarkPassCount = 0;
      networks.forEach(function (net) {
        if (targetVal !== null && targetVal > 0) {
          net.meetsTarget = polarity === "lower_better" ? (net.reach <= targetVal) : (net.reach >= targetVal);
          if (net.meetsTarget) benchmarkPassCount++;
        } else {
          net.meetsTarget = null;
        }
      });

      // -------------------------------------------------------------
      // Optional Header & HUD (Hidden by default for chart-first minimalism)
      // -------------------------------------------------------------
      var showSearch = config.showSearch === true;
      var customTitle = (config.customTitle || "").trim();
      var customSubtitle = (config.customSubtitle || "").trim();
      var showHeader = (hudMode !== "none") || showSearch || customTitle !== "" || customSubtitle !== "";

      if (showHeader) {
        var headerEl = document.createElement("div");
        headerEl.style.flex = "0 0 auto";
        headerEl.style.padding = (8 * fontScale) + "px " + (14 * fontScale) + "px " + (6 * fontScale) + "px";
        headerEl.style.display = "flex";
        headerEl.style.flexDirection = "column";
        headerEl.style.gap = (6 * fontScale) + "px";
        headerEl.style.backgroundColor = theme.bg;
        headerEl.style.borderBottom = "1px solid " + theme.border;
        container.appendChild(headerEl);

        if (hudMode === "scorecard" || customTitle || customSubtitle || showSearch) {
          var titleRow = document.createElement("div");
          titleRow.style.display = "flex";
          titleRow.style.justifyContent = "space-between";
          titleRow.style.alignItems = "center";
          titleRow.style.gap = "10px";
          headerEl.appendChild(titleRow);

          var titleLeft = document.createElement("div");
          titleLeft.style.minWidth = "0";
          if (hudMode === "scorecard" || customTitle) {
            var titleDiv = document.createElement("div");
            titleDiv.style.fontSize = (14 * fontScale) + "px";
            titleDiv.style.fontWeight = "700";
            titleDiv.style.color = theme.text;
            titleDiv.textContent = customTitle || (networkField.label_short || networkField.label) + " Audience Overlap & Co-Viewing";
            titleLeft.appendChild(titleDiv);
          }
          if (hudMode === "scorecard" || customSubtitle) {
            var subDiv = document.createElement("div");
            subDiv.style.fontSize = (10.5 * fontScale) + "px";
            subDiv.style.color = theme.subtext;
            subDiv.textContent = customSubtitle || (networks.length + " platforms \u00b7 " + (activeOverlapDim ? ("Shared " + (activeOverlapDim.label_short || activeOverlapDim.label) + " overlap") : "Single-dimension reach"));
            titleLeft.appendChild(subDiv);
          }
          titleRow.appendChild(titleLeft);

          if (showSearch) {
            var searchInput = document.createElement("input");
            searchInput.type = "text";
            searchInput.placeholder = "Filter platform...";
            searchInput.value = self._searchTerm || "";
            searchInput.style.fontSize = (11 * fontScale) + "px";
            searchInput.style.padding = "4px 9px";
            searchInput.style.borderRadius = "6px";
            searchInput.style.border = "1px solid " + theme.border;
            searchInput.style.backgroundColor = theme.cardBg;
            searchInput.style.color = theme.text;
            searchInput.style.outline = "none";
            searchInput.style.width = "140px";
            searchInput.addEventListener("input", function (e) {
              self._searchTerm = e.target.value.toLowerCase().trim();
              var q = self._searchTerm;
              var nodeEls = container.querySelectorAll(".euler-circle-group, .overlap-row, .reach-bar-group, .demo-bubble-group");
              nodeEls.forEach(function (el) {
                var name = el.getAttribute("data-name") || "";
                el.style.opacity = (!q || name.toLowerCase().indexOf(q) !== -1) ? "1" : "0.15";
              });
            });
            titleRow.appendChild(searchInput);
          }
        }

        if (hudMode === "compact_strip") {
          var strip = document.createElement("div");
          strip.style.display = "flex";
          strip.style.flexWrap = "wrap";
          strip.style.alignItems = "center";
          strip.style.gap = "12px";
          strip.style.fontSize = (11 * fontScale) + "px";
          strip.style.color = theme.subtext;
          var stripItems = [
            "Gross: <strong style='color:" + escapeHtml(theme.text) + ";'>" + escapeHtml(formatValue(totalGrossReach, valueFormat)) + "</strong>",
            "Est. Net: <strong style='color:" + escapeHtml(theme.positive) + ";'>" + escapeHtml(formatValue(estimatedNetReach, valueFormat)) + "</strong>",
            "Exclusive: <strong style='color:" + escapeHtml(theme.text) + ";'>" + ((totalExclusiveReach / totalGrossReach) * 100).toFixed(1) + "%</strong>"
          ];
          if (maxOverlapPair.rate > 0) {
            stripItems.push("Top Overlap: <strong style='color:" + escapeHtml(theme.colors[0]) + ";'>" + escapeHtml(maxOverlapPair.a + " \u2229 " + maxOverlapPair.b) + " (" + (maxOverlapPair.profileAffinity * 100).toFixed(0) + "%)</strong>");
          }
          strip.innerHTML = stripItems.join("<span style='opacity:0.35;'>|</span>");
          headerEl.appendChild(strip);
        } else if (hudMode === "scorecard") {
          var hudStrip = document.createElement("div");
          hudStrip.style.display = "flex";
          hudStrip.style.flexWrap = "wrap";
          hudStrip.style.gap = (8 * fontScale) + "px";
          headerEl.appendChild(hudStrip);

          hudStrip.appendChild(makeHudCard(
            "Gross " + reachLabel,
            formatValue(totalGrossReach, valueFormat),
            "Across " + networks.length + " platforms",
            theme.subtext, theme, isDark, fontScale
          ));
          hudStrip.appendChild(makeHudCard(
            "Est. Net Unduplicated",
            formatValue(estimatedNetReach, valueFormat),
            ((estimatedNetReach / totalGrossReach) * 100).toFixed(1) + "% deduplicated",
            theme.positive, theme, isDark, fontScale
          ));
          hudStrip.appendChild(makeHudCard(
            "Exclusive Reach Share",
            ((totalExclusiveReach / totalGrossReach) * 100).toFixed(1) + "%",
            formatValue(totalExclusiveReach, valueFormat) + " uncontested",
            theme.subtext, theme, isDark, fontScale
          ));
          if (maxOverlapPair.rate > 0) {
            hudStrip.appendChild(makeHudCard(
              "Peak Co-Viewing Pair",
              (maxOverlapPair.profileAffinity * 100).toFixed(1) + "%",
              maxOverlapPair.a + " \u2229 " + maxOverlapPair.b,
              paletteColors[0], theme, isDark, fontScale
            ));
          } else if (targetVal !== null) {
            hudStrip.appendChild(makeHudCard(
              config.referenceLineLabel || "Target Benchmark",
              formatValue(targetVal, valueFormat),
              benchmarkPassCount + " / " + networks.length + " on target",
              benchmarkPassCount >= networks.length / 2 ? theme.positive : theme.negative,
              theme, isDark, fontScale
            ));
          }
        }
      }

      // -------------------------------------------------------------
      // Chart Viewport Body (90%+ viewport when HUD hidden)
      // -------------------------------------------------------------
      var bodyEl = document.createElement("div");
      bodyEl.className = "media-euler-body";
      bodyEl.style.flex = "1 1 0";
      bodyEl.style.minHeight = "0";
      bodyEl.style.position = "relative";
      bodyEl.style.overflow = "hidden";
      bodyEl.style.backgroundColor = theme.bg;
      container.appendChild(bodyEl);

      var width = bodyEl.clientWidth || container.clientWidth || element.clientWidth || 880;
      var height = bodyEl.clientHeight || container.clientHeight || element.clientHeight || 540;
      if (width < 120) width = 880;
      if (height < 120) height = 540;

      if (layoutMode === "overlap_matrix") {
        self._renderOverlapMatrix(d3, bodyEl, networks, overlapMatrix, width, height, theme, isDark, fontScale, valueFormat, reachLabel, config);
      } else if (layoutMode === "reach_composition") {
        self._renderReachComposition(d3, bodyEl, networks, totalGrossReach, targetVal, width, height, theme, isDark, fontScale, valueFormat, reachLabel, config);
      } else if (layoutMode === "demographic_affinity") {
        self._renderDemographicAffinity(d3, bodyEl, networks, networkDemoMap, demoSet, targetVal, width, height, theme, isDark, fontScale, valueFormat, reachLabel, config);
      } else {
        self._renderEulerCircles(d3, bodyEl, networks, overlapMatrix, totalGrossReach, estimatedNetReach, targetVal, activeOverlapDim, width, height, theme, isDark, fontScale, valueFormat, shapeOpacity, showDataLabels, reachLabel, secLabel, config);
      }
    },

    // =============================================================
    // PARADIGM 1: PROPORTIONAL EULER / VENN CIRCLES
    // =============================================================
    _renderEulerCircles: function (d3, bodyEl, networks, overlapMatrix, totalGrossReach, estimatedNetReach, targetVal, activeOverlapDim, width, height, theme, isDark, fontScale, valueFormat, shapeOpacity, showDataLabels, reachLabel, secLabel, config) {
      var self = this;
      var svg = d3.select(bodyEl)
        .append("svg")
        .attr("width", "100%")
        .attr("height", "100%")
        .attr("viewBox", "0 0 " + width + " " + height)
        .attr("preserveAspectRatio", "xMidYMid meet")
        .style("display", "block");

      var defs = svg.append("defs");
      // Subtle radial depth gradients per network circle
      networks.forEach(function (net, idx) {
        var grad = defs.append("radialGradient")
          .attr("id", "euler-grad-" + idx)
          .attr("cx", "38%")
          .attr("cy", "34%")
          .attr("r", "68%");
        grad.append("stop")
          .attr("offset", "0%")
          .attr("stop-color", net.color)
          .attr("stop-opacity", Math.min(0.85, shapeOpacity + 0.14));
        grad.append("stop")
          .attr("offset", "100%")
          .attr("stop-color", net.color)
          .attr("stop-opacity", shapeOpacity);
      });

      // Normalize simulation in a canonical unit space (maxR = 140), then fit exactly to viewport
      var maxReach = d3.max(networks, function (d) { return d.reach; }) || 1;
      var baseMaxR = 140;
      var rScale = d3.scaleSqrt().domain([0, maxReach]).range([0, baseMaxR]);

      // Group networks by primary segment so overlapping networks start adjacent
      var nodes = networks.map(function (d, i) {
        var r = Math.max(24, rScale(d.reach));
        var angle = (i / Math.max(1, networks.length)) * 2 * Math.PI - Math.PI / 3;
        var dist = i === 0 ? 0 : baseMaxR * 1.15;
        return {
          idx: i,
          id: d.id,
          name: d.name,
          reach: d.reach,
          exclusiveReach: d.exclusiveReach,
          contestedReach: d.contestedReach,
          secondary: d.secondary,
          segments: d.segments,
          meetsTarget: d.meetsTarget,
          color: d.color,
          r: r,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist,
          vx: 0,
          vy: 0,
          drillLinks: d.drillLinks
        };
      });

      // Deterministic multi-pass physics with truthful conditional overlap:
      // - Pairs with overlapRate > 0.01 pull to target overlapping distance
      // - Pairs with overlapRate <= 0.01 enforce strict non-overlap separation gap (+16 units)
      var overlapEdges = [];
      for (var i = 0; i < nodes.length; i++) {
        for (var j = i + 1; j < nodes.length; j++) {
          var ov = overlapMatrix[i][j];
          var sumR = nodes[i].r + nodes[j].r;
          var minR = Math.min(nodes[i].r, nodes[j].r);
          if (ov && ov.overlapRate > 0.01) {
            // Overlap depth proportional to overlapRate (keeps smaller circle center legible)
            var depth = minR * (0.42 + 0.72 * Math.min(1, ov.overlapRate));
            var targetDist = Math.max(Math.abs(nodes[i].r - nodes[j].r) * 0.65 + minR * 0.25, sumR - depth);
            overlapEdges.push({
              source: nodes[i],
              target: nodes[j],
              overlapRate: ov.overlapRate,
              profileAffinity: ov.profileAffinity,
              sharedReach: ov.sharedReach,
              sharedSegments: ov.sharedSegments,
              targetDist: targetDist
            });
          }
        }
      }

      // Run 260 deterministic constraint iterations
      var gap = 18;
      for (var iter = 0; iter < 260; iter++) {
        var alpha = 0.22 * (1 - iter / 280);
        // Gentle pull toward origin to keep cluster compact
        for (var k = 0; k < nodes.length; k++) {
          nodes[k].x -= nodes[k].x * 0.03 * alpha;
          nodes[k].y -= nodes[k].y * 0.03 * alpha;
        }
        // Pairwise overlap / separation constraints
        for (var a = 0; a < nodes.length; a++) {
          for (var b = a + 1; b < nodes.length; b++) {
            var na = nodes[a];
            var nb = nodes[b];
            var ovAB = overlapMatrix[a][b];
            var dx = nb.x - na.x;
            var dy = nb.y - na.y;
            var dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 0.001) {
              dx = 0.5 + (a % 3) * 0.2;
              dy = 0.5 + (b % 3) * 0.2;
              dist = Math.sqrt(dx * dx + dy * dy);
            }
            var ux = dx / dist;
            var uy = dy / dist;
            var sumRad = na.r + nb.r;
            var totalMass = na.r * na.r + nb.r * nb.r;
            var wA = (nb.r * nb.r) / totalMass;
            var wB = (na.r * na.r) / totalMass;

            if (ovAB && ovAB.overlapRate > 0.01) {
              var smallR = Math.min(na.r, nb.r);
              var depthAB = smallR * (0.42 + 0.72 * Math.min(1, ovAB.overlapRate));
              var tDist = Math.max(Math.abs(na.r - nb.r) * 0.65 + smallR * 0.25, sumRad - depthAB);
              var err = (dist - tDist) * 0.42;
              na.x += ux * err * wA;
              na.y += uy * err * wA;
              nb.x -= ux * err * wB;
              nb.y -= uy * err * wB;
            } else {
              // Strict non-overlap separation for disjoint audiences
              var minAllowed = sumRad + gap;
              if (dist < minAllowed) {
                var push = (minAllowed - dist) * 0.65;
                na.x -= ux * push * wA;
                na.y -= uy * push * wA;
                nb.x += ux * push * wB;
                nb.y += uy * push * wB;
              } else if (dist > minAllowed * 1.45) {
                // Soft cohesion so disjoint clusters stay balanced in frame
                var pull = (dist - minAllowed * 1.3) * 0.025;
                na.x += ux * pull * wA;
                na.y += uy * pull * wA;
                nb.x -= ux * pull * wB;
                nb.y -= uy * pull * wB;
              }
            }
          }
        }
      }

      // Compute cluster bounding box + scale uniformly to fill viewport without ANY clipping
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      nodes.forEach(function (n) {
        if (n.x - n.r < minX) minX = n.x - n.r;
        if (n.x + n.r > maxX) maxX = n.x + n.r;
        if (n.y - n.r < minY) minY = n.y - n.r;
        if (n.y + n.r > maxY) maxY = n.y + n.r;
      });

      var rawW = Math.max(10, maxX - minX);
      var rawH = Math.max(10, maxY - minY);
      // Reserve breathing room for external callout labels + subtle footer strip
      var padLeft = 72;
      var padRight = 72;
      var padTop = 28;
      var padBottom = 42;
      var availW = Math.max(120, width - padLeft - padRight);
      var availH = Math.max(120, height - padTop - padBottom);
      var fitScale = Math.min(availW / rawW, availH / rawH);

      var cxRaw = (minX + maxX) / 2;
      var cyRaw = (minY + maxY) / 2;
      var cxTarget = padLeft + availW / 2;
      var cyTarget = padTop + availH / 2;

      nodes.forEach(function (n) {
        n.x = cxTarget + (n.x - cxRaw) * fitScale;
        n.y = cyTarget + (n.y - cyRaw) * fitScale;
        n.r = n.r * fitScale;
      });

      // Compute cluster centroid for outward callout placement
      var clusterCX = d3.mean(nodes, function (n) { return n.x; }) || width / 2;
      var clusterCY = d3.mean(nodes, function (n) { return n.y; }) || height / 2;

      var g = svg.append("g").attr("class", "euler-stage");

      // Draw subtle overlap tie lines only between genuinely overlapping pairs
      var linkG = g.append("g").attr("class", "euler-overlap-ties");
      linkG.selectAll("line")
        .data(overlapEdges)
        .enter()
        .append("line")
        .attr("x1", function (d) { return d.source.x; })
        .attr("y1", function (d) { return d.source.y; })
        .attr("x2", function (d) { return d.target.x; })
        .attr("y2", function (d) { return d.target.y; })
        .attr("stroke", isDark ? "rgba(148,163,184,0.3)" : "rgba(100,116,139,0.22)")
        .attr("stroke-width", function (d) { return 1 + d.overlapRate * 2; })
        .attr("stroke-dasharray", "3,3")
        .attr("pointer-events", "none");

      // Draw Euler circles
      var nodeG = g.append("g").attr("class", "euler-nodes");
      var nodeGroups = nodeG.selectAll("g.euler-circle-group")
        .data(nodes)
        .enter()
        .append("g")
        .attr("class", "euler-circle-group")
        .attr("data-name", function (d) { return d.name; })
        .style("cursor", "pointer");

      nodeGroups.append("circle")
        .attr("class", "euler-main-circle")
        .attr("cx", function (d) { return d.x; })
        .attr("cy", function (d) { return d.y; })
        .attr("r", function (d) { return d.r; })
        .attr("fill", function (d) { return "url(#euler-grad-" + d.idx + ")"; })
        .attr("stroke", function (d) { return d.color; })
        .attr("stroke-width", function (d) {
          if (d.meetsTarget === true) return 2.8;
          return 2.2;
        })
        .attr("stroke-dasharray", function (d) {
          return (targetVal !== null && d.meetsTarget === false) ? "5,3" : null;
        })
        .style("mix-blend-mode", isDark ? "screen" : "multiply")
        .style("transition", "stroke-width 0.18s ease, opacity 0.18s ease");

      // Labels: Adaptive inside vs external callout with leader line
      var labelG = g.append("g").attr("class", "euler-labels");
      var sortedByReach = nodes.slice().sort(function (a, b) { return b.reach - a.reach; });
      var peakThreshold = sortedByReach.length >= 3 ? sortedByReach[2].reach : 0;

      var haloStroke = isDark ? "rgba(11, 15, 25, 0.9)" : "rgba(255, 255, 255, 0.92)";
      var callouts = [];

      nodes.forEach(function (d) {
        if (showDataLabels === "off") return;
        if (showDataLabels === "peaks_only" && d.reach < peakThreshold) return;

        var valStr = formatValue(d.reach, valueFormat);
        var sharePct = ((d.reach / totalGrossReach) * 100).toFixed(1) + "%";
        var nameFontSize = Math.max(10.5, Math.min(14.5, d.r * 0.22)) * fontScale;
        var valFontSize = Math.max(9.5, Math.min(12.5, d.r * 0.17)) * fontScale;
        var approxTextW = Math.max(d.name.length * nameFontSize * 0.56, valStr.length * valFontSize * 0.62);

        // Check if label fits cleanly inside circle without overflowing perimeter
        var fitsInside = d.r >= 34 && approxTextW <= d.r * 1.55;

        if (fitsInside) {
          // Shift label gently away from overlapping neighbors so text doesn't sit on intersection boundaries
          var shiftX = 0, shiftY = 0;
          nodes.forEach(function (other) {
            if (other.idx === d.idx) return;
            var dx = d.x - other.x;
            var dy = d.y - other.y;
            var dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < d.r + other.r && dist > 1) {
              var overlapAmt = (d.r + other.r - dist);
              var push = Math.min(d.r * 0.24, overlapAmt * 0.35);
              shiftX += (dx / dist) * push;
              shiftY += (dy / dist) * push;
            }
          });
          var maxShift = d.r * 0.28;
          var shiftMag = Math.sqrt(shiftX * shiftX + shiftY * shiftY);
          if (shiftMag > maxShift && shiftMag > 0) {
            shiftX = (shiftX / shiftMag) * maxShift;
            shiftY = (shiftY / shiftMag) * maxShift;
          }

          var lx = d.x + shiftX;
          var ly = d.y + shiftY;

          var tg = labelG.append("g")
            .attr("class", "euler-circle-group")
            .attr("data-name", d.name)
            .attr("pointer-events", "none");

          tg.append("text")
            .attr("x", lx)
            .attr("y", ly - (d.r > 60 ? 6 : 3))
            .attr("text-anchor", "middle")
            .attr("fill", theme.text)
            .attr("font-size", nameFontSize + "px")
            .attr("font-weight", "700")
            .style("paint-order", "stroke")
            .style("stroke", haloStroke)
            .style("stroke-width", "3.5px")
            .style("stroke-linejoin", "round")
            .text(d.name);

          tg.append("text")
            .attr("x", lx)
            .attr("y", ly + (d.r > 60 ? 11 : 10))
            .attr("text-anchor", "middle")
            .attr("fill", theme.subtext)
            .attr("font-size", valFontSize + "px")
            .attr("font-weight", "600")
            .style("paint-order", "stroke")
            .style("stroke", haloStroke)
            .style("stroke-width", "3px")
            .text(valStr + (d.r >= 58 ? (" \u00b7 " + sharePct) : ""));
        } else {
          // Outward radial callout label so small circles never collide or overflow
          var vx = d.x - clusterCX;
          var vy = d.y - clusterCY;
          var vlen = Math.sqrt(vx * vx + vy * vy) || 1;
          var ux = vx / vlen;
          var uy = vy / vlen;
          var anchorX = d.x + ux * d.r;
          var anchorY = d.y + uy * d.r;
          var elbowX = d.x + ux * (d.r + 18);
          var elbowY = d.y + uy * (d.r + 18);
          var side = ux >= 0 ? 1 : -1;
          callouts.push({
            node: d,
            ax: anchorX,
            ay: anchorY,
            ex: elbowX,
            ey: elbowY,
            side: side,
            valStr: valStr
          });
        }
      });

      // Vertical deconfliction for callouts on each side
      [1, -1].forEach(function (sideDir) {
        var sideList = callouts.filter(function (c) { return c.side === sideDir; });
        sideList.sort(function (a, b) { return a.ey - b.ey; });
        var minGap = 28 * fontScale;
        for (var ci = 1; ci < sideList.length; ci++) {
          if (sideList[ci].ey - sideList[ci - 1].ey < minGap) {
            sideList[ci].ey = sideList[ci - 1].ey + minGap;
          }
        }
      });

      callouts.forEach(function (c) {
        var d = c.node;
        var textX = Math.max(12, Math.min(width - 12, c.ex + c.side * 12));
        var textY = Math.max(18, Math.min(height - 34, c.ey));
        var anchor = c.side > 0 ? "start" : "end";

        var cg = labelG.append("g")
          .attr("class", "euler-circle-group")
          .attr("data-name", d.name)
          .attr("pointer-events", "none");

        cg.append("polyline")
          .attr("points", c.ax + "," + c.ay + " " + c.ex + "," + textY + " " + (textX - c.side * 4) + "," + textY)
          .attr("fill", "none")
          .attr("stroke", d.color)
          .attr("stroke-width", 1.25)
          .attr("stroke-opacity", 0.75);

        cg.append("circle")
          .attr("cx", c.ax)
          .attr("cy", c.ay)
          .attr("r", 2.5)
          .attr("fill", d.color);

        cg.append("text")
          .attr("x", textX)
          .attr("y", textY - 2)
          .attr("text-anchor", anchor)
          .attr("fill", theme.text)
          .attr("font-size", (11 * fontScale) + "px")
          .attr("font-weight", "700")
          .style("paint-order", "stroke")
          .style("stroke", haloStroke)
          .style("stroke-width", "3px")
          .text(d.name);

        cg.append("text")
          .attr("x", textX)
          .attr("y", textY + 11)
          .attr("text-anchor", anchor)
          .attr("fill", theme.subtext)
          .attr("font-size", (10 * fontScale) + "px")
          .attr("font-weight", "600")
          .style("paint-order", "stroke")
          .style("stroke", haloStroke)
          .style("stroke-width", "3px")
          .text(c.valStr);
      });

      // Subtle intersection affinity callout badges on the strongest overlapping pairs (max 2 to stay clean)
      if (showDataLabels !== "off" && overlapEdges.length > 0) {
        var topOverlaps = overlapEdges
          .slice()
          .sort(function (a, b) { return b.overlapRate - a.overlapRate; })
          .slice(0, 2);

        topOverlaps.forEach(function (edge) {
          if (edge.profileAffinity < 0.15) return;
          var dx = edge.target.x - edge.source.x;
          var dy = edge.target.y - edge.source.y;
          var dist = Math.sqrt(dx * dx + dy * dy) || 1;
          var ux = dx / dist;
          var uy = dy / dist;
          // Place badge at the upper cusp of the intersection lens so it never collides with horizontal center labels
          var lensMidX = ((edge.source.x + ux * edge.source.r) + (edge.target.x - ux * edge.target.r)) / 2;
          var lensMidY = ((edge.source.y + uy * edge.source.r) + (edge.target.y - uy * edge.target.r)) / 2;
          var smaller = edge.source.r <= edge.target.r ? edge.source : edge.target;
          // Perpendicular unit vector pointing upward (negative Y)
          var px = -uy;
          var py = ux;
          if (py > 0) { px = -px; py = -py; }
          var cuspOffset = Math.min(26, smaller.r * 0.68);
          var mx = lensMidX + px * cuspOffset;
          var my = lensMidY + py * cuspOffset;
          var badgeTxt = "\u2229 " + (edge.profileAffinity * 100).toFixed(0) + "%";
          var bw = badgeTxt.length * 6.5 + 12;

          var bg = labelG.append("g").attr("pointer-events", "none");
          bg.append("rect")
            .attr("x", mx - bw / 2)
            .attr("y", my - 9)
            .attr("width", bw)
            .attr("height", 18)
            .attr("rx", 9)
            .attr("fill", isDark ? "rgba(15,23,42,0.88)" : "rgba(255,255,255,0.92)")
            .attr("stroke", isDark ? "#475569" : "#cbd5e1")
            .attr("stroke-width", 1);

          bg.append("text")
            .attr("x", mx)
            .attr("y", my + 3.5)
            .attr("text-anchor", "middle")
            .attr("fill", theme.text)
            .attr("font-size", (9.5 * fontScale) + "px")
            .attr("font-weight", "700")
            .text(badgeTxt);
        });
      }

      // Whisper-quiet footer micro-legend (keeps 94%+ viewport for geometry)
      var footerText = "Area \u221d " + reachLabel +
        " (" + formatValue(totalGrossReach, valueFormat) + " gross \u00b7 " + formatValue(estimatedNetReach, valueFormat) + " est. net)" +
        (activeOverlapDim ? ("  \u00b7  Overlap = shared " + (activeOverlapDim.label_short || activeOverlapDim.label)) : "");
      if (targetVal !== null) {
        footerText += "  \u00b7  " + (config.referenceLineLabel || "Target") + ": " + formatValue(targetVal, valueFormat) + " (dashed = below)";
      }

      svg.append("text")
        .attr("x", 14)
        .attr("y", height - 10)
        .attr("fill", theme.subtext)
        .attr("font-size", (10 * fontScale) + "px")
        .attr("font-weight", "500")
        .text(footerText);

      // Hover & Drill-Down Interactions
      nodeGroups
        .on("mouseenter", function (event, d) {
          var connectedIds = {};
          connectedIds[d.idx] = true;
          var partnerLines = [];
          for (var j = 0; j < nodes.length; j++) {
            if (j === d.idx) continue;
            var ov = overlapMatrix[d.idx][j];
            if (ov && ov.overlapRate > 0.01) {
              connectedIds[j] = true;
              partnerLines.push(
                escapeHtml(ov.b) + ": <b>" + (ov.profileAffinity * 100).toFixed(0) + "%</b> (" + escapeHtml(ov.sharedSegments.slice(0, 2).join(", ")) + ")"
              );
            }
          }

          nodeGroups.select(".euler-main-circle")
            .attr("opacity", function (n) { return connectedIds[n.idx] ? 1 : 0.25; })
            .attr("stroke-width", function (n) { return n.idx === d.idx ? 3.8 : 2.2; });

          var segList = Object.keys(d.segments || {}).sort(function (a, b) {
            return (d.segments[b] || 0) - (d.segments[a] || 0);
          });
          var html =
            '<div style="font-weight:700;font-size:13px;margin-bottom:5px;color:' + escapeHtml(d.color) + ';">' + escapeHtml(d.name) + "</div>" +
            "<div><b>" + escapeHtml(reachLabel) + ":</b> " + escapeHtml(formatValue(d.reach, valueFormat)) + " (" + ((d.reach / totalGrossReach) * 100).toFixed(1) + "%)</div>" +
            (hasSegmentInfo(d) ? ("<div><b>Exclusive / Contested:</b> " + escapeHtml(formatValue(d.exclusiveReach, valueFormat)) + " / " + escapeHtml(formatValue(d.contestedReach, valueFormat)) + "</div>") : "") +
            (d.secondary > 0 && secLabel ? ("<div><b>" + escapeHtml(secLabel) + ":</b> " + escapeHtml(formatValue(d.secondary, valueFormat)) + "</div>") : "") +
            (segList.length ? ('<div style="margin-top:4px;font-size:11px;color:' + escapeHtml(theme.subtext) + ';"><b>Segments:</b> ' + escapeHtml(segList.slice(0, 3).join(", ")) + "</div>") : "") +
            (partnerLines.length ? ('<div style="margin-top:4px;font-size:11px;border-top:1px solid ' + escapeHtml(theme.border) + ';padding-top:4px;"><b>Co-Viewing Overlap:</b><br/>' + partnerLines.join("<br/>") + "</div>") : "") +
            (d.drillLinks && d.drillLinks.length ? ('<div style="margin-top:5px;font-size:10px;color:' + escapeHtml(theme.subtext) + ';">Click circle to open Looker drill menu</div>') : "");

          self._showTooltip(event, html, d.color, theme, isDark, config);
        })
        .on("mousemove", function (event) {
          self._moveTooltip(event);
        })
        .on("mouseleave", function () {
          nodeGroups.select(".euler-main-circle")
            .attr("opacity", 1)
            .attr("stroke-width", function (n) { return n.meetsTarget === true ? 2.8 : 2.2; });
          self._hideTooltip();
        })
        .on("click", function (event, d) {
          if (d.drillLinks && d.drillLinks.length && window.LookerCharts && LookerCharts.Utils) {
            LookerCharts.Utils.openDrillMenu({ links: d.drillLinks, event: event });
          }
        });

      function hasSegmentInfo(d) {
        return d.segments && Object.keys(d.segments).length > 0;
      }
    },

    // =============================================================
    // PARADIGM 2: PAIRWISE CO-VIEWING & DUPLICATION MATRIX
    // =============================================================
    _renderOverlapMatrix: function (d3, bodyEl, networks, overlapMatrix, width, height, theme, isDark, fontScale, valueFormat, reachLabel, config) {
      var self = this;
      var N = networks.length;
      var maxLabelLen = d3.max(networks, function (d) { return d.name.length; }) || 10;
      var margin = {
        top: Math.min(120, Math.max(72, maxLabelLen * 5.2 * fontScale)),
        right: 28,
        bottom: 32,
        left: Math.min(170, Math.max(96, maxLabelLen * 6.8 * fontScale))
      };

      var availW = Math.max(120, width - margin.left - margin.right);
      var availH = Math.max(120, height - margin.top - margin.bottom);
      var cellSize = Math.max(36, Math.min(92, Math.floor(Math.min(availW, availH) / N)));
      var gridSize = N * cellSize;
      var offsetX = margin.left + Math.max(0, (availW - gridSize) / 2);
      var offsetY = margin.top + Math.max(0, (availH - gridSize) / 2);

      var svg = d3.select(bodyEl)
        .append("svg")
        .attr("width", "100%")
        .attr("height", "100%")
        .attr("viewBox", "0 0 " + width + " " + height)
        .style("display", "block");

      var g = svg.append("g")
        .attr("transform", "translate(" + offsetX + "," + offsetY + ")");

      var maxRate = d3.max(overlapMatrix.flat().filter(function (c) { return c.a !== c.b; }), function (c) { return c.profileAffinity; }) || 1;
      var colorScale = d3.scaleSequential()
        .domain([0, Math.max(0.25, maxRate)])
        .interpolator(isDark ? d3.interpolateViridis : d3.interpolateOranges);

      for (var r = 0; r < N; r++) {
        g.append("text")
          .attr("x", -10)
          .attr("y", r * cellSize + cellSize / 2)
          .attr("dy", "0.35em")
          .attr("text-anchor", "end")
          .attr("fill", theme.text)
          .attr("font-size", (11 * fontScale) + "px")
          .attr("font-weight", "600")
          .text(networks[r].name);
      }

      for (var c = 0; c < N; c++) {
        g.append("text")
          .attr("transform", "translate(" + (c * cellSize + cellSize / 2) + ", -10) rotate(-38)")
          .attr("text-anchor", "start")
          .attr("fill", theme.text)
          .attr("font-size", (11 * fontScale) + "px")
          .attr("font-weight", "600")
          .text(networks[c].name);
      }

      for (var i = 0; i < N; i++) {
        for (var j = 0; j < N; j++) {
          (function (i, j) {
            var item = overlapMatrix[i][j];
            var netRow = networks[i];
            var isDiag = i === j;
            var pctVal = item.profileAffinity * 100;
            var fillCol = isDiag
              ? (isDark ? "#1e293b" : "#f1f5f9")
              : (item.profileAffinity > 0 ? colorScale(item.profileAffinity) : (isDark ? "#0f172a" : "#ffffff"));
            var highIntensity = !isDiag && item.profileAffinity > maxRate * 0.52;

            var cellG = g.append("g")
              .attr("class", "overlap-row")
              .attr("data-name", item.a + " " + item.b)
              .attr("transform", "translate(" + (j * cellSize) + "," + (i * cellSize) + ")")
              .style("cursor", "pointer");

            cellG.append("rect")
              .attr("width", cellSize - 3)
              .attr("height", cellSize - 3)
              .attr("rx", 5)
              .attr("fill", fillCol)
              .attr("stroke", isDiag ? netRow.color : theme.border)
              .attr("stroke-width", isDiag ? 1.5 : 1);

            cellG.append("text")
              .attr("x", (cellSize - 3) / 2)
              .attr("y", (cellSize - 3) / 2 - (cellSize >= 56 && !isDiag && item.sharedReach > 0 ? 4 : -4))
              .attr("text-anchor", "middle")
              .attr("fill", isDiag ? theme.subtext : (highIntensity ? "#ffffff" : theme.text))
              .attr("font-size", (10.5 * fontScale) + "px")
              .attr("font-weight", "700")
              .text(isDiag ? formatValue(netRow.reach, valueFormat) : (pctVal.toFixed(0) + "%"));

            if (!isDiag && cellSize >= 56 && item.sharedReach > 0) {
              cellG.append("text")
                .attr("x", (cellSize - 3) / 2)
                .attr("y", (cellSize - 3) / 2 + 11)
                .attr("text-anchor", "middle")
                .attr("fill", highIntensity ? "rgba(255,255,255,0.86)" : theme.subtext)
                .attr("font-size", (9 * fontScale) + "px")
                .text(formatValue(item.sharedReach, valueFormat));
            }

            cellG
              .on("mouseenter", function (event) {
                var html =
                  '<div style="font-weight:700;font-size:12.5px;margin-bottom:4px;">' + escapeHtml(item.pair) + "</div>" +
                  (isDiag
                    ? ("<div><b>Total " + escapeHtml(reachLabel) + ":</b> " + escapeHtml(formatValue(netRow.reach, valueFormat)) + "</div>" +
                       "<div><b>Exclusive Share:</b> " + ((netRow.exclusiveReach / netRow.reach) * 100).toFixed(1) + "%</div>")
                    : ("<div><b>Segment Profile Affinity:</b> " + (item.profileAffinity * 100).toFixed(1) + "%</div>" +
                       "<div><b>Volume Jaccard:</b> " + (item.jaccard * 100).toFixed(1) + "%</div>" +
                       "<div><b>Shared " + escapeHtml(reachLabel) + ":</b> " + escapeHtml(formatValue(item.sharedReach, valueFormat)) + "</div>" +
                       (item.sharedSegments.length ? ('<div style="margin-top:3px;font-size:11px;color:' + escapeHtml(theme.subtext) + ';">Shared: ' + escapeHtml(item.sharedSegments.join(", ")) + "</div>") : "")));
                self._showTooltip(event, html, netRow.color, theme, isDark, config);
              })
              .on("mousemove", function (event) { self._moveTooltip(event); })
              .on("mouseleave", function () { self._hideTooltip(); })
              .on("click", function (event) {
                if (netRow.drillLinks && netRow.drillLinks.length && window.LookerCharts && LookerCharts.Utils) {
                  LookerCharts.Utils.openDrillMenu({ links: netRow.drillLinks, event: event });
                }
              });
          })(i, j);
        }
      }
    },

    // =============================================================
    // PARADIGM 3: EXCLUSIVE VS SHARED REACH COMPOSITION
    // =============================================================
    _renderReachComposition: function (d3, bodyEl, networks, totalGrossReach, targetVal, width, height, theme, isDark, fontScale, valueFormat, reachLabel, config) {
      var self = this;
      var maxLabelLen = d3.max(networks, function (d) { return d.name.length; }) || 10;
      var margin = {
        top: 32,
        right: 90,
        bottom: 38,
        left: Math.min(175, Math.max(100, maxLabelLen * 6.8 * fontScale))
      };
      var innerW = Math.max(120, width - margin.left - margin.right);
      var innerH = Math.max(120, height - margin.top - margin.bottom);

      var svg = d3.select(bodyEl)
        .append("svg")
        .attr("width", "100%")
        .attr("height", "100%")
        .attr("viewBox", "0 0 " + width + " " + height)
        .style("display", "block");

      var g = svg.append("g")
        .attr("transform", "translate(" + margin.left + "," + margin.top + ")");

      // Compact inline legend at top-right
      var legG = svg.append("g")
        .attr("transform", "translate(" + margin.left + ", 14)");
      legG.append("rect").attr("x", 0).attr("y", -7).attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", networks[0].color);
      legG.append("text").attr("x", 15).attr("y", 2).attr("fill", theme.subtext).attr("font-size", (10.5 * fontScale) + "px").attr("font-weight", "600").text("Exclusive Reach");
      legG.append("rect").attr("x", 125).attr("y", -7).attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", isDark ? "#475569" : "#cbd5e1");
      legG.append("text").attr("x", 140).attr("y", 2).attr("fill", theme.subtext).attr("font-size", (10.5 * fontScale) + "px").attr("font-weight", "600").text("Contested / Overlapping Segment Reach");

      var y = d3.scaleBand()
        .domain(networks.map(function (d) { return d.name; }))
        .range([0, innerH])
        .padding(0.32);

      var maxReach = Math.max(d3.max(networks, function (d) { return d.reach; }) || 1, targetVal || 0);
      var x = d3.scaleLinear()
        .domain([0, maxReach * 1.08])
        .range([0, innerW]);

      // Vertical gridlines
      g.append("g")
        .selectAll("line.vgrid")
        .data(x.ticks(5))
        .enter()
        .append("line")
        .attr("x1", function (d) { return x(d); })
        .attr("x2", function (d) { return x(d); })
        .attr("y1", 0)
        .attr("y2", innerH)
        .attr("stroke", theme.grid)
        .attr("stroke-dasharray", "2,2");

      g.append("g")
        .call(d3.axisLeft(y).tickSize(0))
        .select(".domain").remove();
      g.selectAll(".tick text")
        .attr("fill", theme.text)
        .attr("font-size", (11.5 * fontScale) + "px")
        .attr("font-weight", "600");

      var xAxis = g.append("g")
        .attr("transform", "translate(0," + innerH + ")")
        .call(d3.axisBottom(x).ticks(5).tickFormat(function (d) { return formatValue(d, valueFormat); }));
      xAxis.select(".domain").attr("stroke", theme.border);
      xAxis.selectAll(".tick line").attr("stroke", theme.border);
      xAxis.selectAll(".tick text").attr("fill", theme.subtext).attr("font-size", (10 * fontScale) + "px");

      // Optional target reference line
      if (targetVal !== null && targetVal > 0) {
        g.append("line")
          .attr("x1", x(targetVal))
          .attr("x2", x(targetVal))
          .attr("y1", -4)
          .attr("y2", innerH + 4)
          .attr("stroke", theme.negative)
          .attr("stroke-width", 1.5)
          .attr("stroke-dasharray", "4,3");
        g.append("text")
          .attr("x", x(targetVal) + 4)
          .attr("y", -8)
          .attr("fill", theme.negative)
          .attr("font-size", (10 * fontScale) + "px")
          .attr("font-weight", "700")
          .text((config.referenceLineLabel || "Target") + ": " + formatValue(targetVal, valueFormat));
      }

      networks.forEach(function (d) {
        var exclusive = d.exclusiveReach;
        var shared = d.contestedReach;
        var exclPct = d.reach > 0 ? ((exclusive / d.reach) * 100).toFixed(1) : "0.0";
        var sharedPct = d.reach > 0 ? ((shared / d.reach) * 100).toFixed(1) : "0.0";

        var barG = g.append("g")
          .attr("class", "reach-bar-group")
          .attr("data-name", d.name)
          .style("cursor", "pointer");

        if (exclusive > 0) {
          barG.append("rect")
            .attr("x", 0)
            .attr("y", y(d.name))
            .attr("width", Math.max(2, x(exclusive)))
            .attr("height", y.bandwidth())
            .attr("fill", d.color)
            .attr("rx", 3);
        }

        if (shared > 0) {
          barG.append("rect")
            .attr("x", x(exclusive))
            .attr("y", y(d.name))
            .attr("width", Math.max(2, x(shared)))
            .attr("height", y.bandwidth())
            .attr("fill", isDark ? "#475569" : "#cbd5e1")
            .attr("stroke", exclusive <= 0 ? d.color : "none")
            .attr("stroke-width", exclusive <= 0 ? 1.5 : 0)
            .attr("rx", 3);
        }

        if (config.showDataLabels !== "off") {
          barG.append("text")
            .attr("x", x(d.reach) + 7)
            .attr("y", y(d.name) + y.bandwidth() / 2)
            .attr("dy", "0.35em")
            .attr("fill", theme.text)
            .attr("font-size", (11 * fontScale) + "px")
            .attr("font-weight", "700")
            .text(formatValue(d.reach, valueFormat));
        }

        barG
          .on("mouseenter", function (event) {
            var html =
              '<div style="font-weight:700;font-size:12.5px;color:' + escapeHtml(d.color) + ';">' + escapeHtml(d.name) + "</div>" +
              "<div><b>Total " + escapeHtml(reachLabel) + ":</b> " + escapeHtml(formatValue(d.reach, valueFormat)) + "</div>" +
              "<div><b>Exclusive Segment Reach:</b> " + escapeHtml(formatValue(exclusive, valueFormat)) + " (" + exclPct + "%)</div>" +
              "<div><b>Contested / Shared Reach:</b> " + escapeHtml(formatValue(shared, valueFormat)) + " (" + sharedPct + "%)</div>";
            self._showTooltip(event, html, d.color, theme, isDark, config);
          })
          .on("mousemove", function (event) { self._moveTooltip(event); })
          .on("mouseleave", function () { self._hideTooltip(); })
          .on("click", function (event) {
            if (d.drillLinks && d.drillLinks.length && window.LookerCharts && LookerCharts.Utils) {
              LookerCharts.Utils.openDrillMenu({ links: d.drillLinks, event: event });
            }
          });
      });
    },

    // =============================================================
    // PARADIGM 4: DEMOGRAPHIC AFFINITY BUBBLES (100% EMPIRICAL)
    // =============================================================
    _renderDemographicAffinity: function (d3, bodyEl, networks, networkDemoMap, demoSet, targetVal, width, height, theme, isDark, fontScale, valueFormat, reachLabel, config) {
      var self = this;
      var demos = Array.from(demoSet);
      if (!demos.length) {
        if (typeof this.addError === "function") {
          try {
            this.addError({
              title: "Demographic Dimension Needed",
              message: "Demographic Affinity Bubbles require a 3rd Dimension (Target Demographic) in the query."
            });
          } catch (e) {}
        }
        return;
      }

      var maxNetLen = d3.max(networks, function (d) { return d.name.length; }) || 10;
      var margin = {
        top: 28,
        right: 34,
        bottom: 48,
        left: Math.min(175, Math.max(100, maxNetLen * 6.8 * fontScale))
      };
      var innerW = Math.max(120, width - margin.left - margin.right);
      var innerH = Math.max(120, height - margin.top - margin.bottom);

      var svg = d3.select(bodyEl)
        .append("svg")
        .attr("width", "100%")
        .attr("height", "100%")
        .attr("viewBox", "0 0 " + width + " " + height)
        .style("display", "block");

      var g = svg.append("g")
        .attr("transform", "translate(" + margin.left + "," + margin.top + ")");

      var y = d3.scalePoint()
        .domain(networks.map(function (d) { return d.name; }))
        .range([0, innerH])
        .padding(0.5);

      var x = d3.scalePoint()
        .domain(demos)
        .range([0, innerW])
        .padding(0.45);

      g.selectAll("line.h-grid")
        .data(networks)
        .enter()
        .append("line")
        .attr("x1", 0)
        .attr("x2", innerW)
        .attr("y1", function (d) { return y(d.name); })
        .attr("y2", function (d) { return y(d.name); })
        .attr("stroke", theme.grid)
        .attr("stroke-dasharray", "2,2");

      g.append("g")
        .call(d3.axisLeft(y).tickSize(0))
        .select(".domain").remove();
      g.selectAll(".tick text")
        .attr("fill", theme.text)
        .attr("font-size", (11 * fontScale) + "px")
        .attr("font-weight", "600");

      var xAxis = g.append("g")
        .attr("transform", "translate(0," + innerH + ")")
        .call(d3.axisBottom(x).tickSize(0));
      xAxis.select(".domain").remove();
      xAxis.selectAll(".tick text")
        .attr("fill", theme.subtext)
        .attr("font-size", (11 * fontScale) + "px")
        .attr("font-weight", "700");

      var maxCellVal = 0;
      networks.forEach(function (net) {
        demos.forEach(function (dem) {
          var v = (net.demos && net.demos[dem]) || 0;
          if (v > maxCellVal) maxCellVal = v;
        });
      });
      maxCellVal = maxCellVal || 1;

      var maxBubR = Math.max(14, Math.min(34, Math.min(innerH / (networks.length * 2.1), innerW / (demos.length * 2.5))));
      var rScale = d3.scaleSqrt().domain([0, maxCellVal]).range([0, maxBubR]);

      networks.forEach(function (net) {
        demos.forEach(function (dem) {
          var val = (net.demos && net.demos[dem]) || 0;
          if (val <= 0) return;
          var r = Math.max(4, rScale(val));

          var bubG = g.append("g")
            .attr("class", "demo-bubble-group")
            .attr("data-name", net.name + " " + dem)
            .attr("transform", "translate(" + x(dem) + "," + y(net.name) + ")")
            .style("cursor", "pointer");

          bubG.append("circle")
            .attr("r", r)
            .attr("fill", net.color)
            .attr("fill-opacity", 0.55)
            .attr("stroke", net.color)
            .attr("stroke-width", 2);

          if (config.showDataLabels !== "off") {
            var insideBub = r >= 17;
            bubG.append("text")
              .attr("x", insideBub ? 0 : (r + 6))
              .attr("y", 3.5)
              .attr("text-anchor", insideBub ? "middle" : "start")
              .attr("fill", insideBub ? theme.text : theme.subtext)
              .attr("font-size", (9.5 * fontScale) + "px")
              .attr("font-weight", "700")
              .style("paint-order", "stroke")
              .style("stroke", isDark ? "rgba(11,15,25,0.85)" : "rgba(255,255,255,0.88)")
              .style("stroke-width", "2.5px")
              .text(formatValue(val, valueFormat));
          }

          bubG
            .on("mouseenter", function (event) {
              var shareInNet = net.reach > 0 ? ((val / net.reach) * 100).toFixed(1) : "0.0";
              var html =
                '<div style="font-weight:700;font-size:12.5px;color:' + escapeHtml(net.color) + ';">' + escapeHtml(net.name) + "</div>" +
                "<div><b>Demographic:</b> " + escapeHtml(dem) + "</div>" +
                "<div><b>" + escapeHtml(reachLabel) + ":</b> " + escapeHtml(formatValue(val, valueFormat)) + " (" + shareInNet + "% of platform)</div>";
              self._showTooltip(event, html, net.color, theme, isDark, config);
            })
            .on("mousemove", function (event) { self._moveTooltip(event); })
            .on("mouseleave", function () { self._hideTooltip(); })
            .on("click", function (event) {
              if (net.drillLinks && net.drillLinks.length && window.LookerCharts && LookerCharts.Utils) {
                LookerCharts.Utils.openDrillMenu({ links: net.drillLinks, event: event });
              }
            });
        });
      });
    }
  };

  looker.plugins.visualizations.add(visObject);
})();

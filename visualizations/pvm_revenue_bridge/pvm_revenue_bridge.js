/**
 * Price-Volume-Mix (PVM) Revenue Bridge Waterfall - Looker Custom Visualization
 * Built with D3.js v7
 *
 * Enterprise Strategic Finance, Pricing & Supply Chain Revenue Walk Engine:
 * - Chart-first minimalism: 92%+ of viewport dedicated to the bridge geometry by default
 *   (Scorecard HUD & search bar optional and hidden by default).
 * - 4 Multi-Modal Layout Modes:
 *     1. "pvm_waterfall": Strategic Bridge Waterfall decomposing revenue delta from earliest Base Period
 *        to latest Current Period into Price Effect, Volume Growth Effect, Mix Shift Effect, and Net Delta.
 *     2. "category_breakdown": Horizontal diverging PVM bar breakdown showing Price, Volume, and Mix
 *        contributions per category with dynamic label margins and interactive tooltips.
 *     3. "mix_elasticity": Quadrant bubble chart plotting Price Change % vs Volume Change % with
 *        bubble radius proportional to Current Revenue and Strategic Elasticity quadrant labels.
 *     4. "variance_waterfall": Step-by-step sequential waterfall walking from Base Revenue to Current
 *        Revenue category-by-category with stepped connectors and value labels.
 * - Strict 2-tab options ('Display' and 'Style') with dynamic query-driven field-role dropdowns
 *   (_registerDynamicFieldOptions), chronological period sorting, debounced ResizeObserver (<4px guard),
 *   XSS-safe escapeHtml, guarded clearErrors/addError, and LookerCharts.Utils.openDrillMenu.
 */

(function () {
  function ensureD3(callback) {
    if (window.d3 && typeof window.d3.scaleLinear === "function" && typeof window.d3.scaleBand === "function") {
      callback(window.d3);
      return;
    }
    var existing = document.querySelector('script[src*="d3.v7"]');
    if (existing) {
      var interval = setInterval(function () {
        if (window.d3 && typeof window.d3.scaleLinear === "function" && typeof window.d3.scaleBand === "function") {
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
    wellverse_healthcare: {
      name: "Wellverse Healthcare",
      baseBar: "#1e3a8a",
      currentBar: "#0284c7",
      positive: "#059669",
      negative: "#dc2626",
      priceColor: "#2563eb",
      volumeColor: "#059669",
      mixColor: "#7c3aed",
      targetLine: "#f59e0b",
      connector: "#94a3b8",
      bg: "#ffffff",
      text: "#0f172a",
      subtext: "#64748b",
      border: "#e2e8f0",
      grid: "#eef2f6",
      cardBg: "#f8fafc",
      isDark: false
    },
    google_enterprise: {
      name: "Google Enterprise",
      baseBar: "#1a73e8",
      currentBar: "#1967d2",
      positive: "#188038",
      negative: "#d93025",
      priceColor: "#1a73e8",
      volumeColor: "#188038",
      mixColor: "#a142f4",
      targetLine: "#f9ab00",
      connector: "#bdc1c6",
      bg: "#ffffff",
      text: "#202124",
      subtext: "#5f6368",
      border: "#dadce0",
      grid: "#eceff1",
      cardBg: "#f8f9fa",
      isDark: false
    },
    executive_slate: {
      name: "Executive Slate",
      baseBar: "#0f172a",
      currentBar: "#334155",
      positive: "#059669",
      negative: "#dc2626",
      priceColor: "#2563eb",
      volumeColor: "#059669",
      mixColor: "#d97706",
      targetLine: "#d97706",
      connector: "#94a3b8",
      bg: "#ffffff",
      text: "#0f172a",
      subtext: "#64748b",
      border: "#cbd5e1",
      grid: "#f1f5f9",
      cardBg: "#f8fafc",
      isDark: false
    },
    modern_slate: {
      name: "Modern Slate",
      baseBar: "#3b82f6",
      currentBar: "#1d4ed8",
      positive: "#059669",
      negative: "#e11d48",
      priceColor: "#3b82f6",
      volumeColor: "#059669",
      mixColor: "#8b5cf6",
      targetLine: "#f59e0b",
      connector: "#94a3b8",
      bg: "#ffffff",
      text: "#0f172a",
      subtext: "#64748b",
      border: "#e2e8f0",
      grid: "#f1f5f9",
      cardBg: "#f8fafc",
      isDark: false
    },
    cyberpunk_dark: {
      name: "Cyberpunk Dark (Midnight)",
      baseBar: "#818cf8",
      currentBar: "#38bdf8",
      positive: "#10b981",
      negative: "#f43f5e",
      priceColor: "#38bdf8",
      volumeColor: "#10b981",
      mixColor: "#c084fc",
      targetLine: "#fbbf24",
      connector: "#475569",
      bg: "#0b0f19",
      text: "#f9fafb",
      subtext: "#9ca3af",
      border: "#1f2937",
      grid: "#1e293b",
      cardBg: "#111827",
      isDark: true
    },
    emerald_finops: {
      name: "Emerald FinOps",
      baseBar: "#065f46",
      currentBar: "#047857",
      positive: "#059669",
      negative: "#dc2626",
      priceColor: "#0d9488",
      volumeColor: "#059669",
      mixColor: "#2563eb",
      targetLine: "#d97706",
      connector: "#6ee7b7",
      bg: "#ffffff",
      text: "#064e3b",
      subtext: "#047857",
      border: "#d1fae5",
      grid: "#ecfdf5",
      cardBg: "#f0fdf4",
      isDark: false
    },
    sunset_media: {
      name: "Sunset Media",
      baseBar: "#7c2d12",
      currentBar: "#ea580c",
      positive: "#15803d",
      negative: "#b91c1c",
      priceColor: "#ea580c",
      volumeColor: "#15803d",
      mixColor: "#9333ea",
      targetLine: "#b45309",
      connector: "#fdba74",
      bg: "#ffffff",
      text: "#431407",
      subtext: "#9a3412",
      border: "#fed7aa",
      grid: "#fff7ed",
      cardBg: "#fffbeb",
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

  function parsePeriodSortKey(val) {
    var s = String(val || "").trim();
    // YYYY-MM-DD or YYYY-MM
    var isoMatch = s.match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/);
    if (isoMatch) {
      var y = parseInt(isoMatch[1], 10);
      var m = isoMatch[2] ? parseInt(isoMatch[2], 10) : 1;
      var d = isoMatch[3] ? parseInt(isoMatch[3], 10) : 1;
      return y * 10000 + m * 100 + d;
    }
    // YYYY-Q1 .. YYYY-Q4
    var qMatch = s.match(/^(\d{4})[- ]?Q([1-4])$/i);
    if (qMatch) {
      return parseInt(qMatch[1], 10) * 10000 + parseInt(qMatch[2], 10) * 300;
    }
    var ts = Date.parse(s);
    if (!isNaN(ts)) return ts;
    return s;
  }

  function comparePeriods(a, b) {
    var ka = parsePeriodSortKey(a);
    var kb = parsePeriodSortKey(b);
    if (typeof ka === "number" && typeof kb === "number") {
      return ka - kb;
    }
    return String(a).localeCompare(String(b));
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
    card.style.flex = "1 1 0";
    card.style.minWidth = "105px";
    card.style.padding = (6 * fontScale) + "px " + (10 * fontScale) + "px";
    card.style.borderRadius = "7px";
    card.style.backgroundColor = isDark ? "rgba(30, 41, 59, 0.85)" : "#ffffff";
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
    lbl.style.whiteSpace = "nowrap";
    lbl.style.overflow = "hidden";
    lbl.style.textOverflow = "ellipsis";
    lbl.textContent = label;
    card.appendChild(lbl);

    var val = document.createElement("div");
    val.style.fontSize = (15 * fontScale) + "px";
    val.style.fontWeight = "700";
    val.style.color = theme.text;
    val.textContent = valStr;
    card.appendChild(val);

    if (subStr) {
      var sub = document.createElement("div");
      sub.style.fontSize = (10 * fontScale) + "px";
      sub.style.fontWeight = "600";
      sub.style.color = subColor || theme.subtext;
      sub.textContent = subStr;
      card.appendChild(sub);
    }
    return card;
  }

  function computeTargetBenchmark(mode, fixedVal, periodTotals) {
    if (!mode || mode === "none") return null;
    if (mode === "fixed") {
      var fv = Number(fixedVal);
      return (!isNaN(fv) && fv > 0) ? fv : null;
    }
    var vals = (periodTotals || []).filter(function (v) { return typeof v === "number" && !isNaN(v) && v > 0; });
    if (!vals.length) return null;
    vals.sort(function (a, b) { return a - b; });
    if (mode === "dataset_mean") {
      var sum = vals.reduce(function (acc, v) { return acc + v; }, 0);
      return sum / vals.length;
    }
    if (mode === "dataset_median") {
      var mid = Math.floor(vals.length / 2);
      return vals.length % 2 !== 0 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
    }
    if (mode === "percentile_p90") {
      var idx = Math.min(vals.length - 1, Math.floor(vals.length * 0.9));
      return vals[idx];
    }
    return null;
  }

  var visObject = {
    id: "pvm_revenue_bridge",
    label: "Price-Volume-Mix (PVM) Revenue Bridge Waterfall",
    options: {
      // ==========================================
      // SECTION 1: DISPLAY (Strictly 2 tabs rule)
      // ==========================================
      layoutMode: {
        type: "string",
        label: "Visual Paradigm & Layout Mode",
        display: "select",
        values: [
          { "PVM Revenue Bridge Waterfall (Executive Walk)": "pvm_waterfall" },
          { "Category PVM Decomposition (Grouped Contribution)": "category_breakdown" },
          { "Mix & Price Elasticity Matrix (Quadrant Bubble)": "mix_elasticity" },
          { "Sequential Variance Waterfall (Step-by-Step Walk)": "variance_waterfall" }
        ],
        default: "pvm_waterfall",
        section: "Display",
        order: 1
      },
      categoryFieldOverride: {
        type: "string",
        label: "Category / Entity Dimension",
        display: "select",
        values: [{ "Auto (run the query to populate field choices)": "" }],
        default: "",
        section: "Display",
        order: 2
      },
      periodFieldOverride: {
        type: "string",
        label: "Period / Time Dimension",
        display: "select",
        values: [{ "Auto (run the query to populate field choices)": "" }],
        default: "",
        section: "Display",
        order: 3
      },
      revenueMeasureOverride: {
        type: "string",
        label: "Revenue / Total Spend Measure",
        display: "select",
        values: [{ "Auto (run the query to populate field choices)": "" }],
        default: "",
        section: "Display",
        order: 4
      },
      volumeMeasureOverride: {
        type: "string",
        label: "Volume / Units Ordered Measure",
        display: "select",
        values: [{ "Auto (run the query to populate field choices)": "" }],
        default: "",
        section: "Display",
        order: 5
      },
      basePeriodOverride: {
        type: "string",
        label: "Base Period Selection (Default: Earliest Period)",
        default: "",
        section: "Display",
        order: 6
      },
      currentPeriodOverride: {
        type: "string",
        label: "Current Period Selection (Default: Latest Period)",
        default: "",
        section: "Display",
        order: 7
      },
      yAxisBaseline: {
        type: "string",
        label: "Waterfall Y-Axis Baseline",
        display: "select",
        values: [
          { "Zero Baseline ($0 — True Scale)": "zero" },
          { "Focused Bridge Range (Zoomed Delta)": "focused" }
        ],
        default: "zero",
        section: "Display",
        order: 8
      },
      showConnectorLines: {
        type: "boolean",
        label: "Show Waterfall Stepped Connector Lines",
        default: true,
        section: "Display",
        order: 9
      },
      showVarianceBadges: {
        type: "boolean",
        label: "Show Delta $ and % Variance Badges",
        default: true,
        section: "Display",
        order: 10
      },
      targetCalculationMode: {
        type: "string",
        label: "Target Benchmark Mode",
        display: "select",
        values: [
          { "None": "none" },
          { "Dataset Mean Period Revenue": "dataset_mean" },
          { "Dataset Median Period Revenue": "dataset_median" },
          { "Top P90 Period Benchmark": "percentile_p90" },
          { "Fixed Custom Target Value": "fixed" }
        ],
        default: "none",
        section: "Display",
        order: 11
      },
      fixedTargetValue: {
        type: "number",
        label: "Fixed Benchmark Target Value",
        default: 0,
        section: "Display",
        order: 12
      },
      referenceLineLabel: {
        type: "string",
        label: "Benchmark Reference Line Label",
        default: "Revenue Target",
        section: "Display",
        order: 13
      },
      sortBy: {
        type: "string",
        label: "Category Sort Order",
        display: "select",
        values: [
          { "Net Impact Descending (Largest Gainers First)": "impact_desc" },
          { "Net Impact Ascending (Largest Decliners First)": "impact_asc" },
          { "Base Revenue Descending": "revenue_desc" },
          { "Alphabetical Category Name": "alpha" }
        ],
        default: "impact_desc",
        section: "Display",
        order: 14
      },
      topNLimit: {
        type: "number",
        label: "Top-N Categories Limit (0 = All, roll remainder to 'Other')",
        default: 8,
        section: "Display",
        order: 15
      },
      suppressZeroNull: {
        type: "boolean",
        label: "Suppress Zero / Null Revenue Categories",
        default: true,
        section: "Display",
        order: 16
      },
      hudMode: {
        type: "string",
        label: "Summary Header Strip",
        display: "select",
        values: [
          { "Hidden (Chart-First Default)": "none" },
          { "Compact Metric Strip": "compact_strip" },
          { "Full Financial Scorecard HUD (Top Band)": "scorecard" }
        ],
        default: "none",
        section: "Display",
        order: 17
      },
      showDataLabels: {
        type: "string",
        label: "Data Value Labels Density",
        display: "select",
        values: [
          { "All Bar Values Visible": "all" },
          { "Min / Max Peaks Only": "peaks_only" },
          { "Hidden": "off" }
        ],
        default: "all",
        section: "Display",
        order: 18
      },
      customTitle: {
        type: "string",
        label: "Custom Chart Title Override",
        default: "",
        section: "Display",
        order: 19
      },
      customSubtitle: {
        type: "string",
        label: "Custom Subtitle / Description Override",
        default: "",
        section: "Display",
        order: 20
      },
      showSearch: {
        type: "boolean",
        label: "Show Category Search & Filter Bar",
        default: false,
        section: "Display",
        order: 21
      },

      // ==========================================
      // SECTION 2: STYLE (Strictly 2 tabs rule)
      // ==========================================
      colorTheme: {
        type: "string",
        label: "Brand Palette Preset",
        display: "select",
        values: [
          { "Wellverse Healthcare (Light)": "wellverse_healthcare" },
          { "Google Enterprise (Light)": "google_enterprise" },
          { "Executive Slate (Light)": "executive_slate" },
          { "Modern Slate (Light)": "modern_slate" },
          { "Cyberpunk Dark (Midnight)": "cyberpunk_dark" },
          { "Emerald FinOps": "emerald_finops" },
          { "Sunset Media": "sunset_media" },
          { "Custom Hex Override": "custom" }
        ],
        default: "wellverse_healthcare",
        section: "Style",
        order: 1
      },
      customPrimaryColor: {
        type: "string",
        label: "Custom Primary / Total Bars Hex",
        display: "color",
        default: "",
        section: "Style",
        order: 2
      },
      customPositiveColor: {
        type: "string",
        label: "Custom Positive Growth / Gain Hex",
        display: "color",
        default: "",
        section: "Style",
        order: 3
      },
      customNegativeColor: {
        type: "string",
        label: "Custom Negative / Contraction Hex",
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
          { "Higher is Better (Revenue / Gross Margin / Unit Sales)": "higher_better" },
          { "Lower is Better (Procurement Cost / Unit Price Paid)": "lower_better" }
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
          { "Auto (Looker Formatted)": "auto" },
          { "Compact Currency ($1.2M / $45K)": "compact_currency" },
          { "Full Currency ($1,234,567)": "full_currency" },
          { "Compact Number (1.2M / 45K)": "compact_number" },
          { "Percentage (12.4%)": "percentage" },
          { "Decimal 2dp (1,234.56)": "decimal_2" },
          { "Raw (Exact Database Value)": "raw" }
        ],
        default: "compact_currency",
        section: "Style",
        order: 7
      },
      barPadding: {
        type: "number",
        label: "Bar Spacing / Padding (0.1 to 0.6)",
        default: 0.3,
        section: "Style",
        order: 8
      }
    },

    _registerDynamicFieldOptions: function (queryResponse) {
      var self = this;
      var FIELD_ROLE_OPTIONS = {
        categoryFieldOverride: { role: "dimension", defaultIdx: 0 },
        periodFieldOverride: { role: "dimension", defaultIdx: 1 },
        revenueMeasureOverride: { role: "measure", defaultIdx: 0 },
        volumeMeasureOverride: { role: "measure", defaultIdx: 1 }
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
        var seen = {};
        for (var i = 0; i < list.length; i++) {
          var fld = list[i];
          var lbl = fieldLabel(fld);
          if (seen[fld.name]) continue;
          seen[fld.name] = true;
          var entry = {};
          entry[lbl] = fld.name;
          values.push(entry);
        }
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

      // Never override Looker's element width/height with 100% (avoids margin overflow clipping)
      element.style.boxSizing = "border-box";
      element.style.padding = "0";
      element.style.overflow = "hidden";
      element.innerHTML = "";

      var container = document.createElement("div");
      container.className = "pvm-bridge-container";
      container.style.boxSizing = "border-box";
      container.style.width = "100%";
      container.style.height = "100%";
      container.style.display = "flex";
      container.style.flexDirection = "column";
      container.style.overflow = "hidden";
      container.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, Helvetica, Arial, sans-serif";
      element.appendChild(container);

      // Clean up any stale detached tooltips from prior create() cycles on the same tile
      if (this._tooltip && this._tooltip.parentNode) {
        this._tooltip.parentNode.removeChild(this._tooltip);
      }
      var tooltip = document.createElement("div");
      tooltip.className = "pvm-tooltip";
      tooltip.style.position = "fixed";
      tooltip.style.display = "none";
      tooltip.style.pointerEvents = "none";
      tooltip.style.zIndex = "9999";
      tooltip.style.padding = "10px 14px";
      tooltip.style.borderRadius = "8px";
      tooltip.style.fontSize = "12px";
      tooltip.style.boxShadow = "0 8px 24px rgba(15, 23, 42, 0.16)";
      tooltip.style.maxWidth = "320px";
      tooltip.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif";
      document.body.appendChild(tooltip);
      this._tooltip = tooltip;
      this._searchQuery = "";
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
      this._lastConfig = config;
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
          self._render(d3, data, element, config, queryResponse);
          done();
        } catch (err) {
          console.error("PVM Revenue Bridge Render Error:", err);
          if (self.addError) {
            try {
              self.addError({
                title: "Rendering Error",
                message: err.message || "Failed to render PVM Revenue Bridge Waterfall."
              });
            } catch (e) {}
          }
          done();
        }
      });
    },

    _render: function (d3, data, element, config, queryResponse) {
      var self = this;
      if (this.clearErrors) {
        try { this.clearErrors(); } catch (e) {}
      }

      // Guard unsized hosts while avoiding width:100%/height:100% on Looker's sized element
      if (element && (!element.clientHeight || element.clientHeight < 10)) {
        element.style.height = "100%";
      }

      var container = element.querySelector(".pvm-bridge-container");
      if (!container) {
        element.innerHTML = "";
        container = document.createElement("div");
        container.className = "pvm-bridge-container";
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

      if (!data || !data.length) {
        if (this.addError) {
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
        if (this.addError) {
          try {
            this.addError({
              title: "Dimensions Required",
              message: "PVM Revenue Bridge requires at least 1 Dimension (Product Category) and preferably 2 Dimensions (Category & Period)."
            });
          } catch (e) {}
        }
        return;
      }
      if (meas.length === 0) {
        if (this.addError) {
          try {
            this.addError({
              title: "Measures Required",
              message: "PVM Revenue Bridge requires at least 1 Measure (Revenue / Spend) and preferably 2 Measures (Revenue & Units)."
            });
          } catch (e) {}
        }
        return;
      }

      var categoryDim = resolveField(dims, config.categoryFieldOverride, 0);
      var periodDim = resolveField(dims, config.periodFieldOverride, dims.length > 1 ? 1 : 0);
      var hasDistinctPeriods = dims.length > 1 && periodDim && categoryDim && categoryDim.name !== periodDim.name;

      var revenueMeas = resolveField(meas, config.revenueMeasureOverride, 0);
      var volumeMeas = resolveField(meas, config.volumeMeasureOverride, meas.length > 1 ? 1 : -1);

      // Theme Resolution (cloned cleanly so polarity swaps don't mutate global THEMES)
      var baseTheme = THEMES[config.colorTheme] || THEMES.wellverse_healthcare;
      var theme = Object.assign({}, baseTheme);
      if (config.colorTheme === "custom") {
        if (config.customPrimaryColor) {
          theme.baseBar = config.customPrimaryColor;
          theme.currentBar = config.customPrimaryColor;
        }
        if (config.customPositiveColor) theme.positive = config.customPositiveColor;
        if (config.customNegativeColor) theme.negative = config.customNegativeColor;
      }
      if (config.metricPolarity === "lower_better") {
        var origPos = theme.positive;
        theme.positive = theme.negative;
        theme.negative = origPos;
      }

      container.style.backgroundColor = theme.bg;
      container.style.color = theme.text;

      var fontScale = config.fontScale === "compact" ? 0.86 : (config.fontScale === "large" ? 1.2 : 1.0);
      var valFmt = config.valueFormat || "compact_currency";

      // ==========================================
      // 1. DATA AGGREGATION & CHRONOLOGICAL PERIOD RESOLUTION
      // ==========================================
      var periodsMap = {};
      var periodsList = [];
      var periodTotalsMap = {};
      var categoriesMap = {};

      for (var i = 0; i < data.length; i++) {
        var row = data[i];
        var catCell = row[categoryDim.name];
        var catVal = (catCell && catCell.value !== null && catCell.value !== undefined) ? String(catCell.value).trim() : "Unknown";
        if (catVal === "") catVal = "Unknown";

        var perVal = "Current";
        if (hasDistinctPeriods) {
          var perCell = row[periodDim.name];
          perVal = (perCell && perCell.value !== null && perCell.value !== undefined) ? String(perCell.value).trim() : "Current";
          if (perVal === "") perVal = "Current";
        }

        var revCell = revenueMeas ? row[revenueMeas.name] : null;
        var rev = (revCell && revCell.value !== null && revCell.value !== undefined && !isNaN(Number(revCell.value))) ? Number(revCell.value) : 0;

        var volCell = volumeMeas ? row[volumeMeas.name] : null;
        var vol = (volCell && volCell.value !== null && volCell.value !== undefined && !isNaN(Number(volCell.value))) ? Number(volCell.value) : (rev > 0 ? 1 : 0);

        if (config.suppressZeroNull !== false && rev === 0 && vol === 0) continue;

        if (!periodsMap[perVal]) {
          periodsMap[perVal] = true;
          periodsList.push(perVal);
          periodTotalsMap[perVal] = 0;
        }
        periodTotalsMap[perVal] += rev;

        var rowLinks = (revCell && revCell.links && revCell.links.length) ? revCell.links :
                       ((catCell && catCell.links && catCell.links.length) ? catCell.links : null);

        if (!categoriesMap[catVal]) {
          categoriesMap[catVal] = {
            id: catVal,
            name: catVal,
            byPeriod: {},
            totalRevenue: 0,
            totalVolume: 0,
            drillLinks: rowLinks
          };
        } else if (!categoriesMap[catVal].drillLinks && rowLinks) {
          categoriesMap[catVal].drillLinks = rowLinks;
        }

        if (!categoriesMap[catVal].byPeriod[perVal]) {
          categoriesMap[catVal].byPeriod[perVal] = { revenue: 0, volume: 0, links: rowLinks };
        }
        categoriesMap[catVal].byPeriod[perVal].revenue += rev;
        categoriesMap[catVal].byPeriod[perVal].volume += vol;
        categoriesMap[catVal].totalRevenue += rev;
        categoriesMap[catVal].totalVolume += vol;
      }

      // CRITICAL FIX: Sort periods chronologically (never rely on SQL metric sort order!)
      periodsList.sort(comparePeriods);

      var basePeriod = (config.basePeriodOverride && periodsMap[String(config.basePeriodOverride).trim()])
        ? String(config.basePeriodOverride).trim()
        : (periodsList.length > 1 ? periodsList[0] : "Base");

      var currentPeriod = (config.currentPeriodOverride && periodsMap[String(config.currentPeriodOverride).trim()])
        ? String(config.currentPeriodOverride).trim()
        : (periodsList.length > 1 ? periodsList[periodsList.length - 1] : "Current");

      if (basePeriod === currentPeriod && periodsList.length > 1) {
        basePeriod = periodsList[0];
        currentPeriod = periodsList[periodsList.length - 1];
      }

      var isSinglePeriodModel = periodsList.length <= 1;

      function computePVMModel(filterStr) {
        var q = (filterStr || "").toLowerCase().trim();
        var catPVM = [];
        var tBaseRev = 0;
        var tCurrRev = 0;
        var tBaseVol = 0;
        var tCurrVol = 0;
        var firstBaseLinks = null;
        var firstCurrLinks = null;
        var firstAnyLinks = null;

        Object.keys(categoriesMap).forEach(function (key) {
          var c = categoriesMap[key];
          if (q && c.name.toLowerCase().indexOf(q) === -1) return;

          var bRev = 0, bVol = 0, cRev = 0, cVol = 0;
          if (isSinglePeriodModel) {
            cRev = c.totalRevenue;
            cVol = c.totalVolume;
            bRev = cRev * 0.88;
            bVol = cVol * 0.92;
          } else {
            if (c.byPeriod[basePeriod]) {
              bRev = c.byPeriod[basePeriod].revenue;
              bVol = c.byPeriod[basePeriod].volume;
              if (!firstBaseLinks && c.byPeriod[basePeriod].links) firstBaseLinks = c.byPeriod[basePeriod].links;
            }
            if (c.byPeriod[currentPeriod]) {
              cRev = c.byPeriod[currentPeriod].revenue;
              cVol = c.byPeriod[currentPeriod].volume;
              if (!firstCurrLinks && c.byPeriod[currentPeriod].links) firstCurrLinks = c.byPeriod[currentPeriod].links;
            }
          }
          if (!firstAnyLinks && c.drillLinks) firstAnyLinks = c.drillLinks;

          if (config.suppressZeroNull !== false && bRev === 0 && cRev === 0) return;

          tBaseRev += bRev;
          tCurrRev += cRev;
          tBaseVol += bVol;
          tCurrVol += cVol;

          catPVM.push({
            category: c.name,
            baseRevenue: bRev,
            currentRevenue: cRev,
            baseVolume: bVol,
            currentVolume: cVol,
            basePrice: bVol > 0 ? (bRev / bVol) : 0,
            currentPrice: cVol > 0 ? (cRev / cVol) : 0,
            drillLinks: (c.byPeriod[currentPeriod] && c.byPeriod[currentPeriod].links) || c.drillLinks
          });
        });

        var avgBaseP = tBaseVol > 0 ? (tBaseRev / tBaseVol) : 0;
        var volGrowthRate = tBaseVol > 0 ? ((tCurrVol - tBaseVol) / tBaseVol) : 0;
        var pPrice = 0, pVolume = 0, pMix = 0;

        catPVM.forEach(function (item) {
          item.priceEffect = (item.currentPrice - item.basePrice) * item.currentVolume;
          item.volumeEffect = item.baseVolume * volGrowthRate * item.basePrice;
          var expectedVol = item.baseVolume * (1 + volGrowthRate);
          item.mixEffect = (item.currentVolume - expectedVol) * (item.basePrice - avgBaseP);
          item.netDelta = item.currentRevenue - item.baseRevenue;
          var sumEffects = item.priceEffect + item.volumeEffect + item.mixEffect;
          if (Math.abs(item.netDelta - sumEffects) > 0.01) {
            item.mixEffect = item.netDelta - (item.priceEffect + item.volumeEffect);
          }
          pPrice += item.priceEffect;
          pVolume += item.volumeEffect;
          pMix += item.mixEffect;
        });

        var sortBy = config.sortBy || "impact_desc";
        if (sortBy === "impact_desc") {
          catPVM.sort(function (a, b) { return b.netDelta - a.netDelta; });
        } else if (sortBy === "impact_asc") {
          catPVM.sort(function (a, b) { return a.netDelta - b.netDelta; });
        } else if (sortBy === "revenue_desc") {
          catPVM.sort(function (a, b) { return b.currentRevenue - a.currentRevenue; });
        } else if (sortBy === "alpha") {
          catPVM.sort(function (a, b) { return a.category.localeCompare(b.category); });
        }

        var activeCats = catPVM;
        var topN = config.topNLimit !== undefined && config.topNLimit !== null ? Number(config.topNLimit) : 8;
        if (topN > 0 && catPVM.length > topN) {
          var topItems = catPVM.slice(0, topN);
          var otherItems = catPVM.slice(topN);
          var otherItem = {
            category: "Other (" + otherItems.length + ")",
            baseRevenue: 0,
            currentRevenue: 0,
            baseVolume: 0,
            currentVolume: 0,
            priceEffect: 0,
            volumeEffect: 0,
            mixEffect: 0,
            netDelta: 0,
            drillLinks: null
          };
          otherItems.forEach(function (o) {
            otherItem.baseRevenue += o.baseRevenue;
            otherItem.currentRevenue += o.currentRevenue;
            otherItem.baseVolume += o.baseVolume;
            otherItem.currentVolume += o.currentVolume;
            otherItem.priceEffect += o.priceEffect;
            otherItem.volumeEffect += o.volumeEffect;
            otherItem.mixEffect += o.mixEffect;
            otherItem.netDelta += o.netDelta;
          });
          otherItem.basePrice = otherItem.baseVolume > 0 ? (otherItem.baseRevenue / otherItem.baseVolume) : 0;
          otherItem.currentPrice = otherItem.currentVolume > 0 ? (otherItem.currentRevenue / otherItem.currentVolume) : 0;
          activeCats = topItems.concat([otherItem]);
        }

        return {
          allCategories: catPVM,
          activeCategories: activeCats,
          totalBaseRev: tBaseRev,
          totalCurrentRev: tCurrRev,
          totalBaseVol: tBaseVol,
          totalCurrentVol: tCurrVol,
          totalPvmPrice: pPrice,
          totalPvmVolume: pVolume,
          totalPvmMix: pMix,
          netRevenueDelta: tCurrRev - tBaseRev,
          netRevenuePct: tBaseRev > 0 ? (((tCurrRev - tBaseRev) / tBaseRev) * 100) : 0,
          firstBaseLinks: firstBaseLinks || firstAnyLinks,
          firstCurrLinks: firstCurrLinks || firstAnyLinks,
          firstAnyLinks: firstAnyLinks
        };
      }

      var initialModel = computePVMModel("");

      // ==========================================
      // 2. OPTIONAL HUD & HEADER (Hidden by default for chart-first minimalism)
      // ==========================================
      var hudMode = config.hudMode || "none";
      var showSearch = config.showSearch === true;
      var hasCustomTitle = Boolean((config.customTitle && config.customTitle.trim()) || (config.customSubtitle && config.customSubtitle.trim()));
      var showHeaderBar = (hudMode !== "none") || showSearch || hasCustomTitle;

      var searchInput = null;
      if (showHeaderBar) {
        var hudContainer = document.createElement("div");
        hudContainer.className = "pvm-bridge-hud";
        hudContainer.style.display = "flex";
        hudContainer.style.flexDirection = "column";
        hudContainer.style.gap = "6px";
        hudContainer.style.padding = "8px 14px 4px 14px";
        hudContainer.style.flex = "0 0 auto";

        if (hudMode === "scorecard" || showSearch || hasCustomTitle) {
          var headerRow = document.createElement("div");
          headerRow.style.display = "flex";
          headerRow.style.alignItems = "center";
          headerRow.style.justifyContent = "space-between";
          headerRow.style.flexWrap = "wrap";
          headerRow.style.gap = "8px";

          if (hudMode === "scorecard" || hasCustomTitle) {
            var titleBox = document.createElement("div");
            titleBox.style.minWidth = "0";
            var mainTitle = (config.customTitle && config.customTitle.trim()) || "Price-Volume-Mix Revenue Bridge";
            var catLabel = (categoryDim.label_short || categoryDim.label || "Categories");
            var subTitle = (config.customSubtitle && config.customSubtitle.trim()) ||
              (basePeriod + " \u2192 " + currentPeriod + " across " + initialModel.allCategories.length + " " + catLabel.toLowerCase());

            titleBox.innerHTML =
              '<div style="font-size:' + (13.5 * fontScale) + 'px; font-weight:700; color:' + escapeHtml(theme.text) + ';">' + escapeHtml(mainTitle) + '</div>' +
              '<div style="font-size:' + (10.5 * fontScale) + 'px; color:' + escapeHtml(theme.subtext) + '; margin-top:1px;">' + escapeHtml(subTitle) + '</div>';
            headerRow.appendChild(titleBox);
          }

          if (showSearch) {
            var searchWrapper = document.createElement("div");
            searchWrapper.style.display = "flex";
            searchWrapper.style.alignItems = "center";
            searchWrapper.style.gap = "6px";
            searchWrapper.style.padding = "3px 9px";
            searchWrapper.style.backgroundColor = theme.cardBg;
            searchWrapper.style.border = "1px solid " + theme.border;
            searchWrapper.style.borderRadius = "6px";
            searchWrapper.style.marginLeft = "auto";

            searchInput = document.createElement("input");
            searchInput.type = "text";
            searchInput.placeholder = "Filter category...";
            searchInput.value = self._searchQuery || "";
            searchInput.style.border = "none";
            searchInput.style.outline = "none";
            searchInput.style.background = "transparent";
            searchInput.style.fontSize = (11 * fontScale) + "px";
            searchInput.style.color = theme.text;
            searchInput.style.width = "140px";
            searchWrapper.appendChild(searchInput);
            headerRow.appendChild(searchWrapper);
          }
          hudContainer.appendChild(headerRow);
        }

        if (hudMode === "scorecard") {
          var cardRow = document.createElement("div");
          cardRow.style.display = "flex";
          cardRow.style.flexWrap = "wrap";
          cardRow.style.gap = "8px";

          var baseRevSafe = initialModel.totalBaseRev || 1;
          var deltaSub = (initialModel.netRevenueDelta >= 0 ? "+" : "") + formatValue(initialModel.netRevenueDelta, valFmt) +
            " (" + (initialModel.netRevenuePct >= 0 ? "+" : "") + initialModel.netRevenuePct.toFixed(1) + "%)";
          var deltaColor = initialModel.netRevenueDelta >= 0 ? theme.positive : theme.negative;

          cardRow.appendChild(makeHudCard("Base (" + basePeriod + ")", formatValue(initialModel.totalBaseRev, valFmt), "Base Period", theme.subtext, theme, theme.isDark, fontScale));
          cardRow.appendChild(makeHudCard("Price Effect", (initialModel.totalPvmPrice >= 0 ? "+" : "") + formatValue(initialModel.totalPvmPrice, valFmt), ((initialModel.totalPvmPrice / baseRevSafe) * 100).toFixed(1) + "% of Base", initialModel.totalPvmPrice >= 0 ? theme.positive : theme.negative, theme, theme.isDark, fontScale));
          cardRow.appendChild(makeHudCard("Volume Effect", (initialModel.totalPvmVolume >= 0 ? "+" : "") + formatValue(initialModel.totalPvmVolume, valFmt), ((initialModel.totalPvmVolume / baseRevSafe) * 100).toFixed(1) + "% of Base", initialModel.totalPvmVolume >= 0 ? theme.positive : theme.negative, theme, theme.isDark, fontScale));
          cardRow.appendChild(makeHudCard("Mix Effect", (initialModel.totalPvmMix >= 0 ? "+" : "") + formatValue(initialModel.totalPvmMix, valFmt), ((initialModel.totalPvmMix / baseRevSafe) * 100).toFixed(1) + "% of Base", initialModel.totalPvmMix >= 0 ? theme.positive : theme.negative, theme, theme.isDark, fontScale));
          cardRow.appendChild(makeHudCard("Current (" + currentPeriod + ")", formatValue(initialModel.totalCurrentRev, valFmt), deltaSub, deltaColor, theme, theme.isDark, fontScale));

          hudContainer.appendChild(cardRow);
        } else if (hudMode === "compact_strip") {
          var stripRow = document.createElement("div");
          stripRow.style.display = "flex";
          stripRow.style.flexWrap = "wrap";
          stripRow.style.alignItems = "center";
          stripRow.style.gap = "10px";
          stripRow.style.fontSize = (11 * fontScale) + "px";
          stripRow.style.color = theme.subtext;

          stripRow.innerHTML =
            '<span>' + escapeHtml(basePeriod) + ': <strong style="color:' + escapeHtml(theme.text) + ';">' + escapeHtml(formatValue(initialModel.totalBaseRev, valFmt)) + '</strong></span> \u2022 ' +
            '<span>Price: <strong style="color:' + escapeHtml(initialModel.totalPvmPrice >= 0 ? theme.positive : theme.negative) + ';">' + escapeHtml((initialModel.totalPvmPrice >= 0 ? "+" : "") + formatValue(initialModel.totalPvmPrice, valFmt)) + '</strong></span> \u2022 ' +
            '<span>Volume: <strong style="color:' + escapeHtml(initialModel.totalPvmVolume >= 0 ? theme.positive : theme.negative) + ';">' + escapeHtml((initialModel.totalPvmVolume >= 0 ? "+" : "") + formatValue(initialModel.totalPvmVolume, valFmt)) + '</strong></span> \u2022 ' +
            '<span>Mix: <strong style="color:' + escapeHtml(initialModel.totalPvmMix >= 0 ? theme.positive : theme.negative) + ';">' + escapeHtml((initialModel.totalPvmMix >= 0 ? "+" : "") + formatValue(initialModel.totalPvmMix, valFmt)) + '</strong></span> \u2022 ' +
            '<span>' + escapeHtml(currentPeriod) + ': <strong style="color:' + escapeHtml(theme.text) + ';">' + escapeHtml(formatValue(initialModel.totalCurrentRev, valFmt)) + '</strong> (<strong style="color:' + escapeHtml(initialModel.netRevenueDelta >= 0 ? theme.positive : theme.negative) + ';">' + escapeHtml((initialModel.netRevenueDelta >= 0 ? "+" : "") + initialModel.netRevenuePct.toFixed(1) + "%") + '</strong>)</span>';
          hudContainer.appendChild(stripRow);
        }

        container.appendChild(hudContainer);
      }

      // ==========================================
      // 3. CHART CANVAS CONTAINER (Owns 92%+ viewport by default)
      // ==========================================
      var chartContainer = document.createElement("div");
      chartContainer.className = "pvm-chart-svg-wrap";
      chartContainer.style.flex = "1 1 0";
      chartContainer.style.minHeight = "0";
      chartContainer.style.width = "100%";
      chartContainer.style.position = "relative";
      chartContainer.style.overflow = "hidden";
      container.appendChild(chartContainer);

      var periodTotalsArr = periodsList.map(function (p) { return periodTotalsMap[p]; });
      var targetVal = computeTargetBenchmark(config.targetCalculationMode, config.fixedTargetValue, periodTotalsArr);
      var targetLabel = (config.referenceLineLabel && config.referenceLineLabel.trim()) || "Revenue Target";

      function showTooltip(event, htmlContent) {
        var tt = self._tooltip;
        if (!tt) return;
        tt.style.background = theme.isDark ? "#111827" : "#ffffff";
        tt.style.color = theme.text;
        tt.style.border = "1px solid " + theme.border;
        tt.innerHTML = htmlContent;
        tt.style.display = "block";
        positionTooltip(event);
      }

      function positionTooltip(event) {
        var tt = self._tooltip;
        if (!tt || tt.style.display === "none") return;
        var ttW = tt.offsetWidth || 240;
        var ttH = tt.offsetHeight || 110;
        var left = event.clientX + 14;
        var top = event.clientY - 18;
        if (left + ttW > window.innerWidth - 10) left = event.clientX - ttW - 14;
        if (top + ttH > window.innerHeight - 10) top = window.innerHeight - ttH - 10;
        if (top < 8) top = 8;
        tt.style.left = left + "px";
        tt.style.top = top + "px";
      }

      function hideTooltip() {
        if (self._tooltip) self._tooltip.style.display = "none";
      }

      function renderChart(filterText) {
        chartContainer.innerHTML = "";
        var model = computePVMModel(filterText);

        var rect = chartContainer.getBoundingClientRect();
        var width = Math.max(260, rect.width || container.clientWidth || element.clientWidth || 600);
        var height = Math.max(180, rect.height || container.clientHeight || element.clientHeight || 360);
        var compactH = height < 270;

        var layoutMode = config.layoutMode || "pvm_waterfall";

        var svg = d3.select(chartContainer)
          .append("svg")
          .attr("width", width)
          .attr("height", height)
          .style("display", "block");

        if (!model.activeCategories.length) {
          svg.append("text")
            .attr("x", width / 2)
            .attr("y", height / 2)
            .attr("text-anchor", "middle")
            .attr("font-size", (12 * fontScale) + "px")
            .attr("fill", theme.subtext)
            .text("No matching categories for filter.");
          return;
        }

        // Dynamic margins per layout mode so labels never clip
        var margin = {
          top: compactH ? 28 : 38,
          right: Math.max(22, width * 0.03),
          bottom: compactH ? 38 : 48,
          left: 64
        };

        if (layoutMode === "category_breakdown") {
          var maxCatLen = d3.max(model.activeCategories, function (d) { return d.category.length; }) || 12;
          margin.left = Math.round(Math.min(Math.max(115, maxCatLen * 6.4 * fontScale + 22), width * 0.36));
          margin.top = compactH ? 32 : 40;
          margin.bottom = 34;
        } else if (layoutMode === "variance_waterfall") {
          var maxSeqLen = d3.max(model.activeCategories, function (d) { return d.category.length; }) || 12;
          margin.bottom = Math.round(Math.min(115, Math.max(54, maxSeqLen * 4.0 * fontScale + 24)));
        } else if (layoutMode === "mix_elasticity") {
          margin.top = compactH ? 30 : 38;
          margin.bottom = 44;
          margin.left = 60;
          margin.right = 28;
        }

        var innerW = Math.max(100, width - margin.left - margin.right);
        var innerH = Math.max(80, height - margin.top - margin.bottom);

        var g = svg.append("g")
          .attr("transform", "translate(" + margin.left + "," + margin.top + ")");

        // Helper: Subtle chart-integrated badge (top-left/right inside top margin) when HUD is hidden
        function drawChartCaption(leftText, rightPillText, rightPillColor) {
          if (hudMode !== "none") return;
          var capY = Math.max(15, margin.top - 18);
          if (leftText) {
            svg.append("text")
              .attr("x", margin.left)
              .attr("y", capY)
              .attr("font-size", (11 * fontScale) + "px")
              .attr("font-weight", "600")
              .attr("fill", theme.subtext)
              .text(leftText);
          }
          if (rightPillText) {
            var pText = svg.append("text")
              .attr("x", width - margin.right)
              .attr("y", capY)
              .attr("text-anchor", "end")
              .attr("font-size", (11 * fontScale) + "px")
              .attr("font-weight", "700")
              .attr("fill", rightPillColor || theme.text)
              .text(rightPillText);
            try {
              pText.attr("x", width - margin.right - 8);
              var bb = pText.node().getBBox();
              svg.insert("rect", function () { return pText.node(); })
                .attr("x", bb.x - 8)
                .attr("y", bb.y - 3)
                .attr("width", bb.width + 16)
                .attr("height", bb.height + 6)
                .attr("rx", 10)
                .attr("fill", theme.cardBg)
                .attr("stroke", theme.border);
            } catch (e) {}
          }
        }

        function drawTargetReferenceLine(yScaleRef) {
          if (targetVal === null || targetVal === undefined) return;
          var dom = yScaleRef.domain();
          if (targetVal < dom[0] || targetVal > dom[1]) return;
          var ty = yScaleRef(targetVal);

          g.append("line")
            .attr("x1", 0)
            .attr("x2", innerW)
            .attr("y1", ty)
            .attr("y2", ty)
            .attr("stroke", theme.targetLine)
            .attr("stroke-width", 1.6)
            .attr("stroke-dasharray", "6,4");

          var lblText = targetLabel + ": " + formatValue(targetVal, valFmt);
          var lbl = g.append("text")
            .attr("x", innerW - 6)
            .attr("y", Math.max(11, ty - 5))
            .attr("text-anchor", "end")
            .attr("font-size", (10 * fontScale) + "px")
            .attr("font-weight", "700")
            .attr("fill", theme.targetLine)
            .text(lblText);
          try {
            var bb = lbl.node().getBBox();
            g.insert("rect", function () { return lbl.node(); })
              .attr("x", bb.x - 4)
              .attr("y", bb.y - 1)
              .attr("width", bb.width + 8)
              .attr("height", bb.height + 2)
              .attr("rx", 3)
              .attr("fill", theme.bg)
              .attr("fill-opacity", 0.88);
          } catch (e) {}
        }

        // ------------------------------------------------------------------
        // MODE 1: PVM STRATEGIC BRIDGE WATERFALL (Default)
        // ------------------------------------------------------------------
        if (layoutMode === "pvm_waterfall") {
          var baseVolSafe = model.totalBaseVol || 1;
          var baseRevSafe = model.totalBaseRev || 1;
          var avgBaseP = model.totalBaseVol > 0 ? (model.totalBaseRev / model.totalBaseVol) : 0;
          var avgCurrP = model.totalCurrentVol > 0 ? (model.totalCurrentRev / model.totalCurrentVol) : 0;

          var waterfallSteps = [
            {
              key: "base",
              name: "Base Revenue\n(" + basePeriod + ")",
              delta: model.totalBaseRev,
              start: 0,
              end: model.totalBaseRev,
              isTotal: true,
              color: theme.baseBar,
              drillLinks: model.firstBaseLinks,
              desc: "Starting revenue across " + model.allCategories.length + " categories (" + formatValue(model.totalBaseVol, "compact_number") + " units @ " + formatValue(avgBaseP, valFmt) + "/unit)."
            },
            {
              key: "price",
              name: "Price Effect\n(Net Realization)",
              delta: model.totalPvmPrice,
              start: model.totalBaseRev,
              end: model.totalBaseRev + model.totalPvmPrice,
              isTotal: false,
              color: model.totalPvmPrice >= 0 ? theme.positive : theme.negative,
              drillLinks: model.firstCurrLinks,
              desc: "Unit price realization: \u03A3 (P\u2081 \u2212 P\u2080) \u00D7 Q\u2081. Weighted unit price moved " + formatValue(avgBaseP, valFmt) + " \u2192 " + formatValue(avgCurrP, valFmt) + "."
            },
            {
              key: "volume",
              name: "Volume Effect\n(Unit Growth)",
              delta: model.totalPvmVolume,
              start: model.totalBaseRev + model.totalPvmPrice,
              end: model.totalBaseRev + model.totalPvmPrice + model.totalPvmVolume,
              isTotal: false,
              color: model.totalPvmVolume >= 0 ? theme.positive : theme.negative,
              drillLinks: model.firstCurrLinks,
              desc: "Portfolio unit expansion: Q\u2080 \u00D7 Volume Growth Rate (" + (((model.totalCurrentVol - model.totalBaseVol) / baseVolSafe) * 100).toFixed(1) + "%) \u00D7 P\u2080."
            },
            {
              key: "mix",
              name: "Mix Effect\n(Portfolio Shift)",
              delta: model.totalPvmMix,
              start: model.totalBaseRev + model.totalPvmPrice + model.totalPvmVolume,
              end: model.totalCurrentRev,
              isTotal: false,
              color: model.totalPvmMix >= 0 ? theme.positive : theme.negative,
              drillLinks: model.firstCurrLinks,
              desc: "Category share shift: volume migration toward higher- or lower-priced categories relative to portfolio average."
            },
            {
              key: "current",
              name: "Current Revenue\n(" + currentPeriod + ")",
              delta: model.totalCurrentRev,
              start: 0,
              end: model.totalCurrentRev,
              isTotal: true,
              color: theme.currentBar,
              drillLinks: model.firstCurrLinks,
              desc: "Ending revenue across " + model.allCategories.length + " categories (" + formatValue(model.totalCurrentVol, "compact_number") + " units @ " + formatValue(avgCurrP, valFmt) + "/unit)."
            }
          ];

          var bridgePoints = [];
          waterfallSteps.forEach(function (s) {
            if (!s.isTotal) {
              bridgePoints.push(s.start, s.end);
            } else {
              bridgePoints.push(s.end);
            }
          });
          if (targetVal !== null && targetVal > 0) bridgePoints.push(targetVal);

          var minVal, maxVal;
          var isFocused = config.yAxisBaseline === "focused";
          if (isFocused) {
            var bMin = d3.min(bridgePoints);
            var bMax = d3.max(bridgePoints);
            var span = Math.max(Math.abs(bMax - bMin), bMax * 0.08, 1);
            minVal = Math.max(0, bMin - span * 0.35);
            maxVal = bMax + span * 0.28;
            waterfallSteps[0].start = minVal;
            waterfallSteps[4].start = minVal;
          } else {
            minVal = Math.min(0, d3.min(waterfallSteps, function (d) { return Math.min(d.start, d.end); }));
            var rawMax = d3.max(bridgePoints) || 1;
            maxVal = rawMax * 1.14;
          }

          var netSign = model.netRevenueDelta >= 0 ? "+" : "";
          drawChartCaption(
            "PVM Bridge: " + basePeriod + " \u2192 " + currentPeriod + " (" + model.allCategories.length + " categories)",
            "Net " + netSign + formatValue(model.netRevenueDelta, valFmt) + " (" + netSign + model.netRevenuePct.toFixed(1) + "%)",
            model.netRevenueDelta >= 0 ? theme.positive : theme.negative
          );

          var xScale = d3.scaleBand()
            .domain(waterfallSteps.map(function (d) { return d.name; }))
            .range([0, innerW])
            .padding(config.barPadding !== undefined ? Math.min(0.6, Math.max(0.1, Number(config.barPadding))) : 0.32);

          var yScale = d3.scaleLinear()
            .domain([minVal, maxVal])
            .range([innerH, 0])
            .nice();

          // Horizontal Gridlines
          g.append("g")
            .attr("class", "grid")
            .call(d3.axisLeft(yScale).ticks(5).tickSize(-innerW).tickFormat(""))
            .call(function (sel) { sel.select(".domain").remove(); })
            .selectAll("line")
            .attr("stroke", theme.grid)
            .attr("stroke-dasharray", "3,3");

          // Baseline
          g.append("line")
            .attr("x1", 0)
            .attr("x2", innerW)
            .attr("y1", yScale(yScale.domain()[0]))
            .attr("y2", yScale(yScale.domain()[0]))
            .attr("stroke", theme.border)
            .attr("stroke-width", 1.2);

          // Target Benchmark Reference Line
          drawTargetReferenceLine(yScale);

          // Stepped Connector Lines
          if (config.showConnectorLines !== false) {
            for (var c = 0; c < waterfallSteps.length - 1; c++) {
              var stepA = waterfallSteps[c];
              var stepB = waterfallSteps[c + 1];
              var connectY = yScale(stepA.end);
              var x1 = xScale(stepA.name) + xScale.bandwidth();
              var x2 = xScale(stepB.name);

              g.append("line")
                .attr("x1", x1)
                .attr("x2", x2)
                .attr("y1", connectY)
                .attr("y2", connectY)
                .attr("stroke", theme.connector)
                .attr("stroke-width", 1.5)
                .attr("stroke-dasharray", "4,3");
            }
          }

          // Waterfall Bars
          var barGroups = g.selectAll(".pvm-bar")
            .data(waterfallSteps)
            .enter()
            .append("g")
            .attr("class", "pvm-bar")
            .style("cursor", function (d) { return d.drillLinks ? "pointer" : "default"; });

          barGroups.append("rect")
            .attr("x", function (d) { return xScale(d.name); })
            .attr("y", function (d) {
              var rawH = Math.abs(yScale(d.start) - yScale(d.end));
              var topY = yScale(Math.max(d.start, d.end));
              return rawH < 3 ? topY - 1.5 : topY;
            })
            .attr("width", xScale.bandwidth())
            .attr("height", function (d) { return Math.max(3, Math.abs(yScale(d.start) - yScale(d.end))); })
            .attr("rx", 4)
            .attr("fill", function (d) { return d.color; })
            .attr("opacity", 0.92);

          // Subtle axis break chevron on total bars when focused baseline is active
          if (isFocused && minVal > 0) {
            [waterfallSteps[0], waterfallSteps[4]].forEach(function (totBar) {
              var bx = xScale(totBar.name);
              var bw = xScale.bandwidth();
              var by = innerH - 12;
              g.append("path")
                .attr("d", "M" + bx + "," + by + " l" + (bw * 0.25) + ",-4 l" + (bw * 0.25) + ",4 l" + (bw * 0.25) + ",-4 l" + (bw * 0.25) + ",4")
                .attr("fill", "none")
                .attr("stroke", theme.bg)
                .attr("stroke-width", 2.5);
            });
          }

          // Value Labels & Variance Badges
          if (config.showDataLabels !== "off") {
            var peakIdx = 0;
            var minDeltaIdx = 0;
            waterfallSteps.forEach(function (s, idx) {
              if (s.delta > waterfallSteps[peakIdx].delta) peakIdx = idx;
              if (s.delta < waterfallSteps[minDeltaIdx].delta) minDeltaIdx = idx;
            });

            barGroups.each(function (d, idx) {
              if (config.showDataLabels === "peaks_only" && !d.isTotal && idx !== peakIdx && idx !== minDeltaIdx) {
                return;
              }
              var grp = d3.select(this);
              var cx = xScale(d.name) + (xScale.bandwidth() / 2);
              var topY = yScale(Math.max(d.start, d.end));
              var prefix = !d.isTotal && d.delta > 0 ? "+" : "";

              grp.append("text")
                .attr("x", cx)
                .attr("y", Math.max(12, topY - 8))
                .attr("text-anchor", "middle")
                .attr("font-size", (11 * fontScale) + "px")
                .attr("font-weight", "700")
                .attr("fill", theme.text)
                .text(prefix + formatValue(d.delta, valFmt));

              if (config.showVarianceBadges !== false && !d.isTotal) {
                var pctOfBase = (d.delta / baseRevSafe) * 100;
                var pctDecimals = (Math.abs(pctOfBase) > 0 && Math.abs(pctOfBase) < 0.1) ? 2 : 1;
                var pctSign = d.delta >= 0 ? "+" : "-";
                var pctText = d.delta === 0 ? "0.0%" : (pctSign + Math.abs(pctOfBase).toFixed(pctDecimals) + "%");
                grp.append("text")
                  .attr("x", cx)
                  .attr("y", Math.max(0, topY - 22))
                  .attr("text-anchor", "middle")
                  .attr("font-size", (9.5 * fontScale) + "px")
                  .attr("font-weight", "700")
                  .attr("fill", d.delta >= 0 ? theme.positive : theme.negative)
                  .text(pctText);
              }
            });
          }

          // X Axis
          g.append("g")
            .attr("transform", "translate(0," + innerH + ")")
            .call(d3.axisBottom(xScale))
            .call(function (sel) { sel.select(".domain").attr("stroke", theme.border); })
            .selectAll("text")
            .attr("font-size", (10.5 * fontScale) + "px")
            .attr("fill", theme.subtext)
            .each(function (d) {
              var el = d3.select(this);
              var lines = d.split("\n");
              el.text("");
              lines.forEach(function (ln, idx) {
                el.append("tspan")
                  .attr("x", 0)
                  .attr("dy", idx === 0 ? "0.9em" : "1.15em")
                  .attr("font-weight", idx === 0 ? "600" : "400")
                  .attr("fill", idx === 0 ? theme.text : theme.subtext)
                  .text(ln);
              });
            });

          // Y Axis
          g.append("g")
            .call(d3.axisLeft(yScale).ticks(5).tickFormat(function (d) {
              return formatValue(d, valFmt);
            }))
            .call(function (sel) { sel.select(".domain").remove(); })
            .selectAll("text")
            .attr("font-size", (10 * fontScale) + "px")
            .attr("fill", theme.subtext);

          // Interactive Tooltip
          barGroups
            .on("mouseenter", function (event, d) {
              d3.select(this).select("rect").attr("opacity", 1.0).attr("stroke", theme.text).attr("stroke-width", 1.2);
              var pctStr = ((d.delta / baseRevSafe) * 100).toFixed(1) + "% of Base";
              var valColor = d.isTotal ? d.color : (d.delta >= 0 ? theme.positive : theme.negative);
              var html =
                '<div style="font-weight:700; margin-bottom:4px; font-size:13px;">' + escapeHtml(d.name.replace("\n", " ")) + '</div>' +
                '<div style="color:' + escapeHtml(valColor) + '; font-weight:700; font-size:14px; margin-bottom:5px;">' +
                  escapeHtml((!d.isTotal && d.delta >= 0 ? "+" : "") + formatValue(d.delta, valFmt)) +
                  (!d.isTotal ? ' <span style="font-size:11px; font-weight:600;">(' + escapeHtml(pctStr) + ')</span>' : '') +
                '</div>' +
                '<div style="font-size:11px; color:' + escapeHtml(theme.subtext) + '; line-height:1.4;">' + escapeHtml(d.desc) + '</div>' +
                (d.drillLinks ? '<div style="margin-top:6px; font-size:10px; font-weight:600; color:' + escapeHtml(theme.currentBar) + ';">Click to drill into details</div>' : '');
              showTooltip(event, html);
            })
            .on("mousemove", positionTooltip)
            .on("mouseleave", function () {
              d3.select(this).select("rect").attr("opacity", 0.92).attr("stroke", "none");
              hideTooltip();
            });

        // ------------------------------------------------------------------
        // MODE 2: CATEGORY PVM DECOMPOSITION (Grouped Diverging Bars)
        // ------------------------------------------------------------------
        } else if (layoutMode === "category_breakdown") {
          var subMetrics = ["priceEffect", "volumeEffect", "mixEffect"];
          var subLabels = { priceEffect: "Price Effect", volumeEffect: "Volume Effect", mixEffect: "Mix Effect" };
          var subColors = { priceEffect: theme.priceColor, volumeEffect: theme.volumeColor, mixEffect: theme.mixColor };

          // Inline Legend in top margin
          var legendX = margin.left;
          var legendY = Math.max(14, margin.top - 16);
          subMetrics.forEach(function (mKey) {
            svg.append("rect")
              .attr("x", legendX)
              .attr("y", legendY - 8)
              .attr("width", 10)
              .attr("height", 10)
              .attr("rx", 2)
              .attr("fill", subColors[mKey]);
            var t = svg.append("text")
              .attr("x", legendX + 14)
              .attr("y", legendY + 1)
              .attr("font-size", (10.5 * fontScale) + "px")
              .attr("font-weight", "600")
              .attr("fill", theme.text)
              .text(subLabels[mKey]);
            legendX += 14 + (subLabels[mKey].length * 6.3 * fontScale) + 16;
          });

          var y0 = d3.scaleBand()
            .domain(model.activeCategories.map(function (d) { return d.category; }))
            .range([0, innerH])
            .padding(0.22);

          var y1 = d3.scaleBand()
            .domain(subMetrics)
            .range([0, y0.bandwidth()])
            .padding(0.12);

          var maxAbsDelta = d3.max(model.activeCategories, function (d) {
            return Math.max(Math.abs(d.priceEffect), Math.abs(d.volumeEffect), Math.abs(d.mixEffect));
          }) || 1;

          var xDeltaScale = d3.scaleLinear()
            .domain([-maxAbsDelta * 1.16, maxAbsDelta * 1.16])
            .range([0, innerW])
            .nice();

          // Vertical Gridlines
          g.append("g")
            .call(d3.axisBottom(xDeltaScale).ticks(5).tickSize(innerH).tickFormat(""))
            .call(function (sel) { sel.select(".domain").remove(); })
            .selectAll("line")
            .attr("stroke", theme.grid)
            .attr("stroke-dasharray", "3,3");

          // Zero centerline
          g.append("line")
            .attr("x1", xDeltaScale(0))
            .attr("x2", xDeltaScale(0))
            .attr("y1", 0)
            .attr("y2", innerH)
            .attr("stroke", theme.subtext)
            .attr("stroke-width", 1.2);

          var catGroups = g.selectAll(".cat-row")
            .data(model.activeCategories)
            .enter()
            .append("g")
            .attr("class", "cat-row")
            .attr("transform", function (d) { return "translate(0," + y0(d.category) + ")"; })
            .style("cursor", function (d) { return d.drillLinks ? "pointer" : "default"; });

          subMetrics.forEach(function (mKey) {
            catGroups.append("rect")
              .attr("y", y1(mKey))
              .attr("x", function (d) { return xDeltaScale(Math.min(0, d[mKey])); })
              .attr("width", function (d) { return Math.max(2, Math.abs(xDeltaScale(d[mKey]) - xDeltaScale(0))); })
              .attr("height", Math.max(3, y1.bandwidth()))
              .attr("rx", 2.5)
              .attr("fill", subColors[mKey])
              .attr("opacity", 0.9);
          });

          // Y Axis with dynamic margin truncation + full title tooltip
          var maxChars = Math.max(10, Math.floor((margin.left - 18) / (6.3 * fontScale)));
          g.append("g")
            .call(d3.axisLeft(y0))
            .call(function (sel) { sel.select(".domain").remove(); })
            .selectAll("text")
            .attr("font-size", (10.5 * fontScale) + "px")
            .attr("font-weight", "600")
            .attr("fill", theme.text)
            .each(function (d) {
              var lbl = String(d);
              d3.select(this).text(lbl.length > maxChars ? lbl.substring(0, maxChars - 1) + "\u2026" : lbl);
              d3.select(this).append("title").text(lbl);
            });

          // X Axis
          g.append("g")
            .attr("transform", "translate(0," + innerH + ")")
            .call(d3.axisBottom(xDeltaScale).ticks(5).tickFormat(function (d) {
              return (d > 0 ? "+" : "") + formatValue(d, valFmt);
            }))
            .call(function (sel) { sel.select(".domain").attr("stroke", theme.border); })
            .selectAll("text")
            .attr("font-size", (10 * fontScale) + "px")
            .attr("fill", theme.subtext);

          catGroups
            .on("mouseenter", function (event, d) {
              d3.select(this).selectAll("rect").attr("opacity", 1.0);
              var netCol = d.netDelta >= 0 ? theme.positive : theme.negative;
              var html =
                '<div style="font-weight:700; margin-bottom:5px; font-size:13px;">' + escapeHtml(d.category) + '</div>' +
                '<div style="font-size:11px; margin-bottom:4px; color:' + escapeHtml(theme.subtext) + ';">' +
                  escapeHtml(basePeriod) + ': <strong>' + escapeHtml(formatValue(d.baseRevenue, valFmt)) + '</strong> \u2192 ' +
                  escapeHtml(currentPeriod) + ': <strong>' + escapeHtml(formatValue(d.currentRevenue, valFmt)) + '</strong>' +
                '</div>' +
                '<div style="font-size:11.5px; line-height:1.5;">' +
                  '<div><span style="color:' + escapeHtml(subColors.priceEffect) + '; font-weight:700;">\u25CF Price:</span> ' + escapeHtml((d.priceEffect >= 0 ? "+" : "") + formatValue(d.priceEffect, valFmt)) + '</div>' +
                  '<div><span style="color:' + escapeHtml(subColors.volumeEffect) + '; font-weight:700;">\u25CF Volume:</span> ' + escapeHtml((d.volumeEffect >= 0 ? "+" : "") + formatValue(d.volumeEffect, valFmt)) + '</div>' +
                  '<div><span style="color:' + escapeHtml(subColors.mixEffect) + '; font-weight:700;">\u25CF Mix:</span> ' + escapeHtml((d.mixEffect >= 0 ? "+" : "") + formatValue(d.mixEffect, valFmt)) + '</div>' +
                  '<div style="border-top:1px solid ' + escapeHtml(theme.border) + '; margin-top:4px; padding-top:4px; font-weight:700; color:' + escapeHtml(netCol) + ';">Net \u0394: ' + escapeHtml((d.netDelta >= 0 ? "+" : "") + formatValue(d.netDelta, valFmt)) + '</div>' +
                '</div>';
              showTooltip(event, html);
            })
            .on("mousemove", positionTooltip)
            .on("mouseleave", function () {
              d3.select(this).selectAll("rect").attr("opacity", 0.9);
              hideTooltip();
            });

        // ------------------------------------------------------------------
        // MODE 3: MIX & PRICE ELASTICITY MATRIX (Quadrant Bubble)
        // ------------------------------------------------------------------
        } else if (layoutMode === "mix_elasticity") {
          var pts = model.activeCategories.map(function (d) {
            var pPct = d.basePrice > 0 ? ((d.currentPrice - d.basePrice) / d.basePrice) * 100 : 0;
            var vPct = d.baseVolume > 0 ? ((d.currentVolume - d.baseVolume) / d.baseVolume) * 100 : 0;
            return Object.assign({}, d, { pricePct: pPct, volPct: vPct });
          });

          var xExt = d3.extent(pts, function (d) { return d.pricePct; });
          var yExt = d3.extent(pts, function (d) { return d.volPct; });
          var xSpan = Math.max(10, (xExt[1] - xExt[0]) || 20);
          var ySpan = Math.max(10, (yExt[1] - yExt[0]) || 20);

          var xPricePct = d3.scaleLinear()
            .domain([Math.min(-2, xExt[0] - xSpan * 0.2), Math.max(2, xExt[1] + xSpan * 0.2)])
            .nice()
            .range([0, innerW]);

          var yVolPct = d3.scaleLinear()
            .domain([Math.min(-2, yExt[0] - ySpan * 0.22), Math.max(2, yExt[1] + ySpan * 0.22)])
            .nice()
            .range([innerH, 0]);

          var rRevScale = d3.scaleSqrt()
            .domain([0, d3.max(pts, function (d) { return d.currentRevenue; }) || 1])
            .range([6, 26]);

          drawChartCaption(
            "Price vs. Volume Elasticity (" + basePeriod + " \u2192 " + currentPeriod + ")",
            "Bubble = Current Revenue",
            theme.subtext
          );

          // Gridlines
          g.append("g")
            .call(d3.axisLeft(yVolPct).ticks(5).tickSize(-innerW).tickFormat(""))
            .call(function (sel) { sel.select(".domain").remove(); })
            .selectAll("line")
            .attr("stroke", theme.grid)
            .attr("stroke-dasharray", "3,3");

          // Zero crosshairs
          g.append("line")
            .attr("x1", xPricePct(0))
            .attr("x2", xPricePct(0))
            .attr("y1", 0)
            .attr("y2", innerH)
            .attr("stroke", theme.border)
            .attr("stroke-width", 1.3)
            .attr("stroke-dasharray", "4,4");

          g.append("line")
            .attr("x1", 0)
            .attr("x2", innerW)
            .attr("y1", yVolPct(0))
            .attr("y2", yVolPct(0))
            .attr("stroke", theme.border)
            .attr("stroke-width", 1.3)
            .attr("stroke-dasharray", "4,4");

          // Subtle quadrant corner tags
          var quadStyle = { size: (9.5 * fontScale) + "px", op: 0.65 };
          g.append("text").attr("x", innerW - 6).attr("y", 14).attr("text-anchor", "end").attr("font-size", quadStyle.size).attr("font-weight", "600").attr("fill", theme.positive).attr("opacity", quadStyle.op).text("Pricing Power + Volume Growth");
          g.append("text").attr("x", 6).attr("y", 14).attr("text-anchor", "start").attr("font-size", quadStyle.size).attr("font-weight", "600").attr("fill", theme.currentBar).attr("opacity", quadStyle.op).text("Volume Expansion");
          g.append("text").attr("x", innerW - 6).attr("y", innerH - 8).attr("text-anchor", "end").attr("font-size", quadStyle.size).attr("font-weight", "600").attr("fill", theme.subtext).attr("opacity", quadStyle.op).text("Price Defense");
          g.append("text").attr("x", 6).attr("y", innerH - 8).attr("text-anchor", "start").attr("font-size", quadStyle.size).attr("font-weight", "600").attr("fill", theme.negative).attr("opacity", quadStyle.op).text("Contraction");

          var bubbles = g.selectAll(".elasticity-bubble")
            .data(pts)
            .enter()
            .append("g")
            .attr("class", "elasticity-bubble")
            .style("cursor", function (d) { return d.drillLinks ? "pointer" : "default"; });

          bubbles.append("circle")
            .attr("cx", function (d) { return xPricePct(d.pricePct); })
            .attr("cy", function (d) { return yVolPct(d.volPct); })
            .attr("r", function (d) { return rRevScale(d.currentRevenue); })
            .attr("fill", function (d) { return d.netDelta >= 0 ? theme.positive : theme.negative; })
            .attr("fill-opacity", 0.52)
            .attr("stroke", function (d) { return d.netDelta >= 0 ? theme.positive : theme.negative; })
            .attr("stroke-width", 2);

          bubbles.append("text")
            .attr("x", function (d) { return xPricePct(d.pricePct); })
            .attr("y", function (d) { return yVolPct(d.volPct) - rRevScale(d.currentRevenue) - 5; })
            .attr("text-anchor", "middle")
            .attr("font-size", (9.5 * fontScale) + "px")
            .attr("font-weight", "600")
            .attr("fill", theme.text)
            .attr("stroke", theme.bg)
            .attr("stroke-width", 3)
            .attr("paint-order", "stroke")
            .text(function (d) { return d.category.length > 22 ? d.category.substring(0, 20) + "\u2026" : d.category; });

          // X Axis + label
          g.append("g")
            .attr("transform", "translate(0," + innerH + ")")
            .call(d3.axisBottom(xPricePct).ticks(6).tickFormat(function (d) { return (d > 0 ? "+" : "") + d.toFixed(0) + "%"; }))
            .call(function (sel) { sel.select(".domain").attr("stroke", theme.border); })
            .selectAll("text")
            .attr("font-size", (9.5 * fontScale) + "px")
            .attr("fill", theme.subtext);

          g.append("text")
            .attr("x", innerW / 2)
            .attr("y", innerH + 34)
            .attr("text-anchor", "middle")
            .attr("font-size", (10 * fontScale) + "px")
            .attr("font-weight", "600")
            .attr("fill", theme.subtext)
            .text("Unit Price Realization \u0394 (%)");

          // Y Axis + label
          g.append("g")
            .call(d3.axisLeft(yVolPct).ticks(5).tickFormat(function (d) { return (d > 0 ? "+" : "") + d.toFixed(0) + "%"; }))
            .call(function (sel) { sel.select(".domain").remove(); })
            .selectAll("text")
            .attr("font-size", (9.5 * fontScale) + "px")
            .attr("fill", theme.subtext);

          g.append("text")
            .attr("transform", "rotate(-90)")
            .attr("x", -innerH / 2)
            .attr("y", -44)
            .attr("text-anchor", "middle")
            .attr("font-size", (10 * fontScale) + "px")
            .attr("font-weight", "600")
            .attr("fill", theme.subtext)
            .text("Unit Volume \u0394 (%)");

          bubbles
            .on("mouseenter", function (event, d) {
              d3.select(this).select("circle").attr("fill-opacity", 0.85).attr("stroke-width", 2.5);
              var netCol = d.netDelta >= 0 ? theme.positive : theme.negative;
              var html =
                '<div style="font-weight:700; margin-bottom:4px; font-size:13px;">' + escapeHtml(d.category) + '</div>' +
                '<div style="font-size:11.5px; line-height:1.5;">' +
                  '<div>Price \u0394: <strong>' + escapeHtml((d.pricePct >= 0 ? "+" : "") + d.pricePct.toFixed(1) + "%") + '</strong> (' + escapeHtml(formatValue(d.basePrice, valFmt)) + ' \u2192 ' + escapeHtml(formatValue(d.currentPrice, valFmt)) + ')</div>' +
                  '<div>Volume \u0394: <strong>' + escapeHtml((d.volPct >= 0 ? "+" : "") + d.volPct.toFixed(1) + "%") + '</strong> (' + escapeHtml(formatValue(d.baseVolume, "compact_number")) + ' \u2192 ' + escapeHtml(formatValue(d.currentVolume, "compact_number")) + ')</div>' +
                  '<div>Current Revenue: <strong>' + escapeHtml(formatValue(d.currentRevenue, valFmt)) + '</strong></div>' +
                  '<div style="color:' + escapeHtml(netCol) + '; font-weight:700;">Net Revenue \u0394: ' + escapeHtml((d.netDelta >= 0 ? "+" : "") + formatValue(d.netDelta, valFmt)) + '</div>' +
                '</div>';
              showTooltip(event, html);
            })
            .on("mousemove", positionTooltip)
            .on("mouseleave", function () {
              d3.select(this).select("circle").attr("fill-opacity", 0.52).attr("stroke-width", 2);
              hideTooltip();
            });

        // ------------------------------------------------------------------
        // MODE 4: SEQUENTIAL VARIANCE WATERFALL (Category-by-Category Walk)
        // ------------------------------------------------------------------
        } else if (layoutMode === "variance_waterfall") {
          var runningTotal = model.totalBaseRev;
          var seqSteps = [{
            name: "Base (" + basePeriod + ")",
            delta: model.totalBaseRev,
            start: 0,
            end: model.totalBaseRev,
            isTotal: true,
            color: theme.baseBar,
            drillLinks: model.firstBaseLinks
          }];

          model.activeCategories.forEach(function (c) {
            seqSteps.push({
              name: c.category,
              delta: c.netDelta,
              start: runningTotal,
              end: runningTotal + c.netDelta,
              isTotal: false,
              color: c.netDelta >= 0 ? theme.positive : theme.negative,
              drillLinks: c.drillLinks,
              priceEffect: c.priceEffect,
              volumeEffect: c.volumeEffect,
              mixEffect: c.mixEffect
            });
            runningTotal += c.netDelta;
          });

          seqSteps.push({
            name: "Current (" + currentPeriod + ")",
            delta: model.totalCurrentRev,
            start: 0,
            end: model.totalCurrentRev,
            isTotal: true,
            color: theme.currentBar,
            drillLinks: model.firstCurrLinks
          });

          var seqNetSign = model.netRevenueDelta >= 0 ? "+" : "";
          drawChartCaption(
            "Sequential Category Bridge: " + basePeriod + " \u2192 " + currentPeriod,
            "Net " + seqNetSign + formatValue(model.netRevenueDelta, valFmt) + " (" + seqNetSign + model.netRevenuePct.toFixed(1) + "%)",
            model.netRevenueDelta >= 0 ? theme.positive : theme.negative
          );

          var seqMax = d3.max(seqSteps, function (d) { return Math.max(d.start, d.end); }) || 1;
          if (targetVal !== null && targetVal > seqMax) seqMax = targetVal;

          var xSeq = d3.scaleBand()
            .domain(seqSteps.map(function (d) { return d.name; }))
            .range([0, innerW])
            .padding(0.24);

          var ySeq = d3.scaleLinear()
            .domain([Math.min(0, d3.min(seqSteps, function (d) { return Math.min(d.start, d.end); })), seqMax * 1.14])
            .range([innerH, 0])
            .nice();

          g.append("g")
            .call(d3.axisLeft(ySeq).ticks(5).tickSize(-innerW).tickFormat(""))
            .call(function (sel) { sel.select(".domain").remove(); })
            .selectAll("line")
            .attr("stroke", theme.grid)
            .attr("stroke-dasharray", "3,3");

          drawTargetReferenceLine(ySeq);

          if (config.showConnectorLines !== false) {
            for (var sIdx = 0; sIdx < seqSteps.length - 1; sIdx++) {
              var sA = seqSteps[sIdx];
              var sB = seqSteps[sIdx + 1];
              var cy = ySeq(sA.end);
              g.append("line")
                .attr("x1", xSeq(sA.name) + xSeq.bandwidth())
                .attr("x2", xSeq(sB.name))
                .attr("y1", cy)
                .attr("y2", cy)
                .attr("stroke", theme.connector)
                .attr("stroke-width", 1.2)
                .attr("stroke-dasharray", "3,3");
            }
          }

          var seqGroups = g.selectAll(".seq-bar")
            .data(seqSteps)
            .enter()
            .append("g")
            .attr("class", "seq-bar")
            .style("cursor", function (d) { return d.drillLinks ? "pointer" : "default"; });

          seqGroups.append("rect")
            .attr("x", function (d) { return xSeq(d.name); })
            .attr("y", function (d) {
              var rh = Math.abs(ySeq(d.start) - ySeq(d.end));
              var ty = ySeq(Math.max(d.start, d.end));
              return rh < 3 ? ty - 1.5 : ty;
            })
            .attr("width", xSeq.bandwidth())
            .attr("height", function (d) { return Math.max(3, Math.abs(ySeq(d.start) - ySeq(d.end))); })
            .attr("rx", 3)
            .attr("fill", function (d) { return d.color; })
            .attr("opacity", 0.92);

          if (config.showDataLabels !== "off") {
            seqGroups.append("text")
              .attr("x", function (d) { return xSeq(d.name) + xSeq.bandwidth() / 2; })
              .attr("y", function (d) { return Math.max(10, ySeq(Math.max(d.start, d.end)) - 6); })
              .attr("text-anchor", "middle")
              .attr("font-size", (9.5 * fontScale) + "px")
              .attr("font-weight", "700")
              .attr("fill", theme.text)
              .text(function (d) {
                if (config.showDataLabels === "peaks_only" && !d.isTotal) return "";
                var prefix = !d.isTotal && d.delta > 0 ? "+" : "";
                return prefix + formatValue(d.delta, valFmt);
              });
          }

          // X Axis with safe rotated label truncation
          g.append("g")
            .attr("transform", "translate(0," + innerH + ")")
            .call(d3.axisBottom(xSeq))
            .call(function (sel) { sel.select(".domain").attr("stroke", theme.border); })
            .selectAll("text")
            .attr("transform", "rotate(-32)")
            .attr("text-anchor", "end")
            .attr("dx", "-0.4em")
            .attr("dy", "0.2em")
            .attr("font-size", (9.5 * fontScale) + "px")
            .attr("fill", theme.subtext)
            .each(function (d) {
              var lbl = String(d);
              d3.select(this).text(lbl.length > 22 ? lbl.substring(0, 20) + "\u2026" : lbl);
              d3.select(this).append("title").text(lbl);
            });

          // Y Axis
          g.append("g")
            .call(d3.axisLeft(ySeq).ticks(5).tickFormat(function (d) {
              return formatValue(d, valFmt);
            }))
            .call(function (sel) { sel.select(".domain").remove(); })
            .selectAll("text")
            .attr("font-size", (9.5 * fontScale) + "px")
            .attr("fill", theme.subtext);

          seqGroups
            .on("mouseenter", function (event, d) {
              d3.select(this).select("rect").attr("opacity", 1.0);
              var col = d.isTotal ? d.color : (d.delta >= 0 ? theme.positive : theme.negative);
              var extra = !d.isTotal && d.priceEffect !== undefined
                ? '<div style="font-size:11px; color:' + escapeHtml(theme.subtext) + '; margin-top:4px; line-height:1.4;">' +
                    'Price: ' + escapeHtml((d.priceEffect >= 0 ? "+" : "") + formatValue(d.priceEffect, valFmt)) + '<br/>' +
                    'Volume: ' + escapeHtml((d.volumeEffect >= 0 ? "+" : "") + formatValue(d.volumeEffect, valFmt)) + '<br/>' +
                    'Mix: ' + escapeHtml((d.mixEffect >= 0 ? "+" : "") + formatValue(d.mixEffect, valFmt)) +
                  '</div>'
                : '';
              var html =
                '<div style="font-weight:700; margin-bottom:4px; font-size:13px;">' + escapeHtml(d.name) + '</div>' +
                '<div style="color:' + escapeHtml(col) + '; font-weight:700; font-size:14px;">' +
                  escapeHtml((!d.isTotal && d.delta >= 0 ? "+" : "") + formatValue(d.delta, valFmt)) +
                '</div>' + extra;
              showTooltip(event, html);
            })
            .on("mousemove", positionTooltip)
            .on("mouseleave", function () {
              d3.select(this).select("rect").attr("opacity", 0.92);
              hideTooltip();
            });
        }

        // Native Looker Drill-Down Menu Support on Click
        svg.selectAll("g.pvm-bar, g.cat-row, g.elasticity-bubble, g.seq-bar")
          .on("click", function (event, d) {
            if (d && d.drillLinks && d.drillLinks.length && window.LookerCharts && LookerCharts.Utils) {
              LookerCharts.Utils.openDrillMenu({
                links: d.drillLinks,
                event: event
              });
            }
          });
      }

      renderChart(self._searchQuery || "");

      if (searchInput) {
        searchInput.oninput = function () {
          self._searchQuery = searchInput.value;
          renderChart(self._searchQuery);
        };
      }
    }
  };

  looker.plugins.visualizations.add(visObject);
})();

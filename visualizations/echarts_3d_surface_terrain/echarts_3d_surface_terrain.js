/**
 * Interactive 3D Surface & Volatility Terrain (ECharts GL)
 * Looker Custom Visualization
 * Built with Apache ECharts 5 + ECharts-GL (WebGL)
 *
 * Visual Paradigm:
 * - True interactive rotatable WebGL 3D continuous topographic surface,
 *   volumetric 3D pillar matrix, and 3D isometric point cloud.
 * - Supports:
 *     (A) Continuous numeric X x Y -> Z grids (e.g. Load x Concurrency -> P99 Latency,
 *         Strike Moneyness x Tenor -> Implied Volatility, Price x Discount -> Margin)
 *     (B) Categorical / ordinal X x Y -> Z grids (e.g. Day of Week x Hour, Cohort x Period)
 *     (C) Pivoted Looker queries (1 X-Dimension + 1 Pivot + 1 Measure)
 *     (D) Multi-measure matrices (1 X-Dimension + N numeric measures)
 * - Optional 4th variable encoding via `colorMeasureOverride` (Height = Z, Color = 4th metric).
 * - Chart-first minimalism: 92%+ of viewport dedicated directly to the 3D terrain canvas
 *   (`hudMode` defaults to `hidden`; light-mode publication theme by default).
 * - Strict 2-tab option schema (`Display` and `Style`) with dynamic query-driven
 *   field-role dropdowns via Looker `registerOptions`, debounced ResizeObserver (<4px guard),
 *   XSS-safe `escapeHtml`, guarded `clearErrors`/`addError`, and `LookerCharts.Utils.openDrillMenu`.
 */

(function () {
  var ECHARTS_URL = "https://cdn.jsdelivr.net/npm/echarts@5.5.1/dist/echarts.min.js";
  var ECHARTS_GL_URL = "https://cdn.jsdelivr.net/npm/echarts-gl@2.0.9/dist/echarts-gl.min.js";

  var COLOR_RAMPS = {
    spectral_terrain: ["#1d4ed8", "#0284c7", "#0d9488", "#84cc16", "#facc15", "#f97316", "#dc2626"],
    viridis_plasma: ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"],
    ocean_thermal: ["#0c4a6e", "#0369a1", "#06b6d4", "#67e8f9", "#fef08a", "#fb923c", "#b91c1c"],
    emerald_amber_crimson: ["#047857", "#10b981", "#a3e635", "#facc15", "#f97316", "#dc2626", "#991b1b"],
    cobalt_ice: ["#1e3a8a", "#2563eb", "#38bdf8", "#bae6fd", "#f8fafc"]
  };

  var THEMES = {
    publication_light: {
      isDark: false,
      bg: "#ffffff",
      text: "#0f172a",
      subtext: "#64748b",
      axisLine: "#334155",
      splitLine: "rgba(148, 163, 184, 0.28)",
      wireframe: "rgba(15, 23, 42, 0.26)",
      tooltipBg: "rgba(255, 255, 255, 0.96)",
      tooltipBorder: "#cbd5e1",
      cardBg: "#f8fafc",
      border: "#e2e8f0"
    },
    warm_ivory: {
      isDark: false,
      bg: "#fcfbf7",
      text: "#1c1917",
      subtext: "#78716c",
      axisLine: "#44403c",
      splitLine: "rgba(120, 113, 108, 0.24)",
      wireframe: "rgba(41, 37, 36, 0.25)",
      tooltipBg: "rgba(252, 251, 247, 0.96)",
      tooltipBorder: "#d6d3d1",
      cardBg: "#f5f5f4",
      border: "#e7e5e4"
    },
    slate_dark: {
      isDark: true,
      bg: "#0b1120",
      text: "#f8fafc",
      subtext: "#94a3b8",
      axisLine: "#94a3b8",
      splitLine: "rgba(148, 163, 184, 0.18)",
      wireframe: "rgba(248, 250, 252, 0.22)",
      tooltipBg: "rgba(15, 23, 42, 0.95)",
      tooltipBorder: "#334155",
      cardBg: "#1e293b",
      border: "#334155"
    }
  };

  var CAMERA_PRESETS = {
    isometric: { alpha: 27, beta: 40, distance: 204 },
    low_angle: { alpha: 14, beta: 52, distance: 198 },
    top_down: { alpha: 84, beta: 0, distance: 192 },
    side_profile: { alpha: 10, beta: 88, distance: 208 }
  };

  var WEEKDAYS = {
    monday: 1, mon: 1, tuesday: 2, tue: 2, wednesday: 3, wed: 3,
    thursday: 4, thu: 4, friday: 5, fri: 5, saturday: 6, sat: 6, sunday: 7, sun: 7
  };

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function shortLabel(fld) {
    if (!fld) return "";
    return fld.label_short || fld.label || fld.name || "";
  }

  function formatValue(val, fmt) {
    if (val === null || val === undefined || !isFinite(val)) return "—";
    var abs = Math.abs(val);
    if (fmt === "ms") {
      return (abs >= 100 ? val.toFixed(1) : val.toFixed(2)) + " ms";
    }
    if (fmt === "percent") {
      return val.toFixed(2) + "%";
    }
    if (fmt === "currency") {
      if (abs >= 1e9) return "$" + (val / 1e9).toFixed(2) + "B";
      if (abs >= 1e6) return "$" + (val / 1e6).toFixed(2) + "M";
      if (abs >= 1e3) return "$" + (val / 1e3).toFixed(1) + "K";
      return "$" + (abs < 10 ? val.toFixed(2) : Math.round(val).toLocaleString());
    }
    if (fmt === "compact" || abs >= 1e4) {
      if (abs >= 1e9) return (val / 1e9).toFixed(2) + "B";
      if (abs >= 1e6) return (val / 1e6).toFixed(2) + "M";
      if (abs >= 1e3) return (val / 1e3).toFixed(1) + "K";
    }
    if (abs === 0) return "0";
    if (abs < 10) return val.toFixed(2);
    if (abs < 1000) return Number(val.toFixed(1)).toLocaleString();
    return Math.round(val).toLocaleString();
  }

  function resolveField(list, overrideVal, fallbackIdx) {
    if (!list || !list.length) return null;
    if (overrideVal !== undefined && overrideVal !== null && String(overrideVal).trim() !== "") {
      var target = String(overrideVal).trim();
      for (var i = 0; i < list.length; i++) {
        var f = list[i];
        if (f.name === target || f.label === target || f.label_short === target) return f;
      }
      var idx = parseInt(target, 10);
      if (!isNaN(idx) && idx >= 1 && idx <= list.length) return list[idx - 1];
    }
    if (fallbackIdx >= 0 && fallbackIdx < list.length) return list[fallbackIdx];
    return null;
  }

  function extractCell(row, fieldName) {
    if (!row || !fieldName || !(fieldName in row)) return { raw: null, num: null, rendered: null, links: [] };
    var cell = row[fieldName];
    if (cell === null || cell === undefined) return { raw: null, num: null, rendered: null, links: [] };
    if (typeof cell === "number" || typeof cell === "string") {
      var n0 = Number(cell);
      return { raw: cell, num: (cell !== "" && isFinite(n0)) ? n0 : null, rendered: String(cell), links: [] };
    }
    if (typeof cell === "object" && "value" in cell) {
      var v = cell.value;
      var num = (v === null || v === undefined || v === "") ? null : Number(v);
      return {
        raw: v,
        num: isFinite(num) ? num : null,
        rendered: cell.rendered || (v !== null && v !== undefined ? String(v) : null),
        links: Array.isArray(cell.links) ? cell.links : []
      };
    }
    return { raw: null, num: null, rendered: null, links: [] };
  }

  function resolvePivotCell(measureObj, pivotKey) {
    if (!measureObj || typeof measureObj !== "object") return null;
    if (pivotKey in measureObj) {
      var direct = measureObj[pivotKey];
      if (direct && typeof direct === "object" && ("value" in direct)) return direct;
      if (typeof direct === "number" || direct === null) return { value: direct };
    }
    var keys = Object.keys(measureObj);
    for (var i = 0; i < keys.length; i++) {
      var inner = measureObj[keys[i]];
      if (inner && typeof inner === "object" && (pivotKey in inner)) {
        var nested = inner[pivotKey];
        if (nested && typeof nested === "object" && ("value" in nested)) return nested;
        if (typeof nested === "number" || nested === null) return { value: nested };
      }
    }
    return null;
  }

  function collectRowLinks(row, fields, pivots) {
    var seen = {};
    var out = [];
    function pushLinks(arr) {
      if (!Array.isArray(arr)) return;
      for (var i = 0; i < arr.length; i++) {
        var lnk = arr[i];
        var k = (lnk.url || "") + "|" + (lnk.label || "");
        if (!seen[k]) {
          seen[k] = true;
          out.push(lnk);
        }
      }
    }
    var dims = (fields.dimensions && fields.dimensions.length) ? fields.dimensions : (fields.dimension_like || []);
    var meas = (fields.measures && fields.measures.length) ? fields.measures : (fields.measure_like || []);
    dims.forEach(function (d) {
      var c = row[d.name];
      if (c && Array.isArray(c.links)) pushLinks(c.links);
    });
    meas.forEach(function (m) {
      var c = row[m.name];
      if (!c) return;
      if (Array.isArray(c.links)) pushLinks(c.links);
      if (pivots && pivots.length) {
        pivots.forEach(function (p) {
          var pc = resolvePivotCell(c, p.key);
          if (pc && Array.isArray(pc.links)) pushLinks(pc.links);
        });
      }
    });
    return out;
  }

  function smartAxisSort(values) {
    if (!values.length) return { values: [], isNumeric: false };
    var allNum = values.every(function (v) {
      return v !== null && v !== undefined && v !== "" && isFinite(Number(v));
    });
    if (allNum) {
      var nums = values.map(function (v) { return Number(v); });
      nums.sort(function (a, b) { return a - b; });
      return { values: nums, isNumeric: true };
    }
    var allWeek = values.every(function (v) {
      return String(v).toLowerCase() in WEEKDAYS;
    });
    var copy = values.slice();
    if (allWeek) {
      copy.sort(function (a, b) {
        return WEEKDAYS[String(a).toLowerCase()] - WEEKDAYS[String(b).toLowerCase()];
      });
    }
    return { values: copy, isNumeric: false };
  }

  function hasWebGLSupport() {
    try {
      var c = document.createElement("canvas");
      return !!(c.getContext("webgl2") || c.getContext("webgl") || c.getContext("experimental-webgl"));
    } catch (e) {
      return false;
    }
  }

  function hasEChartsGL(ec) {
    if (!ec) return false;
    try {
      if (typeof ec.getCoordinateSystemDimensions === "function") {
        // ECharts 5 exposes coordinate system dimension metadata or internal constructors
      }
      if (ec.PRIORITY && ec.PRIORITY.SERIES && ec.PRIORITY.SERIES.SURFACE) return true;
    } catch (e) {}
    return !!(window.__echartsGLScriptLoaded || (ec && ec.graphic && ec.registerAction && document.querySelector('script[src*="echarts-gl"]')));
  }

  function loadScriptSeq(url, cb) {
    var existing = document.querySelector('script[src="' + url + '"]');
    if (existing && existing.getAttribute("data-loaded") === "1") {
      cb(null);
      return;
    }
    var s = document.createElement("script");
    s.src = url;
    s.async = false;
    s.onload = function () {
      s.setAttribute("data-loaded", "1");
      cb(null);
    };
    s.onerror = function () {
      cb(new Error("Failed to load script: " + url));
    };
    document.head.appendChild(s);
  }

  looker.plugins.visualizations.add({
    id: "echarts_3d_surface_terrain",
    label: "Interactive 3D Surface & Volatility Terrain (ECharts GL)",
    options: {
      // ================================================================
      // TAB 1: DISPLAY (Geometry mode, field roles, lighting & camera)
      // ================================================================
      displayMode: {
        type: "string",
        label: "3D Geometry Mode",
        display: "select",
        values: [
          { "Topographic Surface + Wireframe": "surface_wireframe" },
          { "Smooth Shaded Terrain": "smooth_terrain" },
          { "3D Volumetric Bar Pillars": "bar3d_pillars" },
          { "3D Isometric Scatter Cloud": "scatter3d_iso" }
        ],
        default: "surface_wireframe",
        section: "Display",
        order: 1
      },
      xDimOverride: {
        type: "string",
        label: "X-Axis Dimension",
        display: "select",
        values: [{ "Auto (run the query to populate field choices)": "" }],
        default: "",
        section: "Display",
        order: 2
      },
      yDimOverride: {
        type: "string",
        label: "Y-Axis Dimension (or Pivot)",
        display: "select",
        values: [{ "Auto (run the query to populate field choices)": "" }],
        default: "",
        section: "Display",
        order: 3
      },
      zMeasureOverride: {
        type: "string",
        label: "Z-Axis Height Measure",
        display: "select",
        values: [{ "Auto (run the query to populate field choices)": "" }],
        default: "",
        section: "Display",
        order: 4
      },
      colorMeasureOverride: {
        type: "string",
        label: "Surface Color Measure (Optional 4th Dim)",
        display: "select",
        values: [{ "Auto (Match Z-Axis Height)": "" }],
        default: "",
        section: "Display",
        order: 5
      },
      showWireframe: {
        type: "boolean",
        label: "Show Surface Mesh Wireframe",
        default: true,
        section: "Display",
        order: 6
      },
      shadingMode: {
        type: "string",
        label: "3D Lighting & Shading",
        display: "select",
        values: [
          { "Lambert Directional Lighting": "lambert" },
          { "PBR Realistic Shading": "realistic" },
          { "Flat Elevation Color": "color" }
        ],
        default: "lambert",
        section: "Display",
        order: 7
      },
      cameraPreset: {
        type: "string",
        label: "Camera Angle Preset",
        display: "select",
        values: [
          { "Isometric 3/4 Overview": "isometric" },
          { "Low Ridge Horizon": "low_angle" },
          { "Top-Down Elevation Map": "top_down" },
          { "Side Cross-Section Profile": "side_profile" }
        ],
        default: "isometric",
        section: "Display",
        order: 8
      },
      autoRotate: {
        type: "boolean",
        label: "Slow Orbit Auto-Rotate",
        default: false,
        section: "Display",
        order: 9
      },
      showColorBar: {
        type: "boolean",
        label: "Show Continuous Elevation Colorbar",
        default: true,
        section: "Display",
        order: 10
      },
      showAxisGrid: {
        type: "boolean",
        label: "Show 3D Axis Box & Gridlines",
        default: true,
        section: "Display",
        order: 11
      },
      hudMode: {
        type: "string",
        label: "Summary Strip (Chart-First Default Hidden)",
        display: "select",
        values: [
          { "Hidden (90%+ Pure 3D Stage)": "hidden" },
          { "Compact Footer Strip": "compact" }
        ],
        default: "hidden",
        section: "Display",
        order: 12
      },

      // ================================================================
      // TAB 2: STYLE (Theme, gradient ramp, proportions & typography)
      // ================================================================
      colorTheme: {
        type: "string",
        label: "Canvas Theme",
        display: "select",
        values: [
          { "Publication Light": "publication_light" },
          { "Warm Ivory Paper": "warm_ivory" },
          { "Obsidian Dark": "slate_dark" }
        ],
        default: "publication_light",
        section: "Style",
        order: 1
      },
      colorRamp: {
        type: "string",
        label: "Elevation Color Ramp",
        display: "select",
        values: [
          { "Spectral Terrain (Blue -> Teal -> Gold -> Crimson)": "spectral_terrain" },
          { "Viridis Scientific": "viridis_plasma" },
          { "Ocean Thermal": "ocean_thermal" },
          { "Emerald-Amber-Crimson": "emerald_amber_crimson" },
          { "Cobalt Ice": "cobalt_ice" },
          { "Custom 3-Stop Gradient": "custom_ramp" }
        ],
        default: "spectral_terrain",
        section: "Style",
        order: 2
      },
      customLowColor: {
        type: "string",
        label: "Custom Low-Valley Color",
        display: "color",
        default: "#1d4ed8",
        section: "Style",
        order: 3
      },
      customMidColor: {
        type: "string",
        label: "Custom Mid-Slope Color",
        display: "color",
        default: "#10b981",
        section: "Style",
        order: 4
      },
      customHighColor: {
        type: "string",
        label: "Custom Peak-Ridge Color",
        display: "color",
        default: "#dc2626",
        section: "Style",
        order: 5
      },
      surfaceOpacity: {
        type: "string",
        label: "Surface Opacity",
        display: "select",
        values: [
          { "Solid (96%)": "0.96" },
          { "Translucent (85%)": "0.85" },
          { "Glass Mesh (70%)": "0.70" }
        ],
        default: "0.96",
        section: "Style",
        order: 6
      },
      boxDepthRatio: {
        type: "string",
        label: "Stage Aspect Ratio",
        display: "select",
        values: [
          { "Balanced Square (1:1)": "1.0" },
          { "Wide Terrain Stage (1.35:1)": "1.35" },
          { "Compact Cube (0.8:1)": "0.8" }
        ],
        default: "1.0",
        section: "Style",
        order: 7
      },
      zScaleRatio: {
        type: "string",
        label: "Vertical Z Exaggeration",
        display: "select",
        values: [
          { "Balanced Elevation (0.58x)": "0.58" },
          { "Dramatic Peaks (0.82x)": "0.82" },
          { "Subtle Relief (0.38x)": "0.38" }
        ],
        default: "0.58",
        section: "Style",
        order: 8
      },
      valueFormat: {
        type: "string",
        label: "Z-Value Number Format",
        display: "select",
        values: [
          { "Auto Detect": "auto" },
          { "Compact Number (K / M)": "compact" },
          { "Currency ($)": "currency" },
          { "Percentage (%)": "percent" },
          { "Milliseconds (ms)": "ms" }
        ],
        default: "auto",
        section: "Style",
        order: 9
      },
      fontScale: {
        type: "string",
        label: "Typography Scale",
        display: "select",
        values: [
          { "Compact": "compact" },
          { "Standard": "standard" },
          { "Presentation Large": "large" }
        ],
        default: "standard",
        section: "Style",
        order: 10
      },
      customTitle: {
        type: "string",
        label: "Chart Title Override (Optional)",
        default: "",
        section: "Style",
        order: 11
      }
    },

    _registerDynamicFieldOptions: function (queryResponse) {
      if (!queryResponse || !queryResponse.fields || typeof this.trigger !== "function") return;
      var fields = queryResponse.fields;
      var dims = (fields.dimensions && fields.dimensions.length) ? fields.dimensions : (fields.dimension_like || []);
      var meas = (fields.measures && fields.measures.length) ? fields.measures : (fields.measure_like || []);
      var calcs = fields.table_calculations || [];
      var measAndCalcs = meas.concat(calcs);

      var sig = dims.map(function (f) { return f.name; }).join("|") + "::" +
        measAndCalcs.map(function (f) { return f.name; }).join("|");
      if (this._lastFieldsSignature === sig) return;
      this._lastFieldsSignature = sig;

      function buildList(list, autoText) {
        var out = [];
        var o0 = {};
        o0[autoText] = "";
        out.push(o0);
        var used = {};
        list.forEach(function (f) {
          var lbl = f.label_short || f.label || f.name;
          if (used[lbl]) lbl = f.label || f.name;
          if (used[lbl]) lbl = f.name;
          used[lbl] = true;
          var item = {};
          item[lbl] = f.name;
          out.push(item);
        });
        return out;
      }

      var newOpts = {};
      Object.keys(this.options).forEach(function (k) {
        newOpts[k] = Object.assign({}, this.options[k]);
      }, this);

      var xAuto = dims[0] ? ("Auto → " + shortLabel(dims[0])) : "Auto (Dimension 1)";
      var yAuto = dims[1] ? ("Auto → " + shortLabel(dims[1])) : "Auto (Dimension 2 / Pivot)";
      var zAuto = measAndCalcs[0] ? ("Auto → " + shortLabel(measAndCalcs[0])) : "Auto (Measure 1)";

      newOpts.xDimOverride.values = buildList(dims, xAuto);
      newOpts.yDimOverride.values = buildList(dims, yAuto);
      newOpts.zMeasureOverride.values = buildList(measAndCalcs, zAuto);
      newOpts.colorMeasureOverride.values = buildList(measAndCalcs, "Auto (Match Z-Axis Height)");

      try {
        this.trigger("registerOptions", newOpts);
      } catch (e) {}
    },

    create: function (element) {
      var self = this;
      // Preserve Looker's container bounds; never force element width/height to 100%
      element.style.boxSizing = "border-box";
      element.style.padding = "0";
      element.style.overflow = "hidden";
      element.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif";
      element.innerHTML = "";

      var root = document.createElement("div");
      root.className = "ec3d-root";
      root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;position:relative;";

      var header = document.createElement("div");
      header.className = "ec3d-header";
      header.style.cssText = "flex:0 0 auto;display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:8px 14px 2px 14px;min-height:0;";

      var stage = document.createElement("div");
      stage.className = "ec3d-stage";
      stage.style.cssText = "flex:1 1 0;min-height:0;width:100%;position:relative;overflow:hidden;";

      var footer = document.createElement("div");
      footer.className = "ec3d-footer";
      footer.style.cssText = "flex:0 0 auto;display:none;align-items:center;justify-content:space-between;gap:10px;padding:6px 14px;font-size:11px;";

      root.appendChild(header);
      root.appendChild(stage);
      root.appendChild(footer);
      element.appendChild(root);

      this._root = root;
      this._header = header;
      this._stage = stage;
      this._footer = footer;
      this._chart = null;
      this._lastW = 0;
      this._lastH = 0;
      this._resizeTimer = null;

      if (typeof ResizeObserver !== "undefined") {
        this._ro = new ResizeObserver(function (entries) {
          var rect = entries && entries[0] && entries[0].contentRect;
          var w = rect ? rect.width : element.clientWidth;
          var h = rect ? rect.height : element.clientHeight;
          if (Math.abs(w - self._lastW) < 4 && Math.abs(h - self._lastH) < 4) return;
          self._lastW = w;
          self._lastH = h;
          if (self._resizeTimer) clearTimeout(self._resizeTimer);
          self._resizeTimer = setTimeout(function () {
            if (self._chart) {
              try { self._chart.resize(); } catch (e) {}
            }
            if (self._lastData && self._lastQueryResponse) {
              self.updateAsync(self._lastData, element, self._lastConfig, self._lastQueryResponse, self._lastDetails, function () {});
            }
          }, 90);
        });
        this._ro.observe(element);
      }
    },

    destroy: function () {
      if (this._ro) {
        try { this._ro.disconnect(); } catch (e) {}
      }
      if (this._chart) {
        try { this._chart.dispose(); } catch (e) {}
        this._chart = null;
      }
    },

    _ensureLibraries: function (cb) {
      var self = this;
      var ec = window.echarts;
      if (ec && self._glVerified) {
        cb(null, ec);
        return;
      }
      function checkOrLoadGL(echartsObj) {
        // Test whether grid3D/surface is already registered on echartsObj
        try {
          var probe = document.createElement("div");
          probe.style.cssText = "width:10px;height:10px;position:absolute;left:-9999px;top:-9999px;";
          document.body.appendChild(probe);
          var tmp = echartsObj.init(probe);
          var ok = true;
          try {
            tmp.setOption({ xAxis3D: {}, yAxis3D: {}, zAxis3D: {}, grid3D: {}, series: [{ type: "surface", data: [[0,0,0],[0,1,0],[1,0,0],[1,1,0]] }] });
          } catch (err) {
            ok = false;
          }
          // Even if setOption caught internally, check component model existence
          var hasGrid = ok && tmp.getModel && !!tmp.getModel().getComponent("grid3D");
          tmp.dispose();
          document.body.removeChild(probe);
          if (hasGrid) {
            self._glVerified = true;
            cb(null, echartsObj);
            return;
          }
        } catch (e) {}

        loadScriptSeq(ECHARTS_GL_URL, function (err) {
          if (err) {
            cb(err);
            return;
          }
          self._glVerified = true;
          cb(null, window.echarts || echartsObj);
        });
      }

      if (ec) {
        checkOrLoadGL(ec);
      } else {
        loadScriptSeq(ECHARTS_URL, function (err) {
          if (err || !window.echarts) {
            cb(err || new Error("Apache ECharts failed to initialize."));
            return;
          }
          checkOrLoadGL(window.echarts);
        });
      }
    },

    _render2DFallback: function (gridModel, theme, rampColors, titleText, done) {
      // Pure HTML5 Canvas 2D contour/heatmap fallback ONLY if WebGL is disabled in a restricted environment
      var stage = this._stage;
      stage.innerHTML = "";
      var W = Math.max(240, stage.clientWidth || 640);
      var H = Math.max(180, stage.clientHeight || 420);
      var canvas = document.createElement("canvas");
      var dpr = window.devicePixelRatio || 1;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.cssText = "width:100%;height:100%;display:block;";
      stage.appendChild(canvas);

      var ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, W, H);

      var pad = { l: 54, r: 24, t: 18, b: 44 };
      var pw = Math.max(40, W - pad.l - pad.r);
      var ph = Math.max(40, H - pad.t - pad.b);
      var nx = gridModel.xVals.length;
      var ny = gridModel.yVals.length;
      var cw = pw / Math.max(1, nx);
      var ch = ph / Math.max(1, ny);
      var span = (gridModel.cMax - gridModel.cMin) || 1;

      function interpColor(t) {
        var clamped = Math.max(0, Math.min(1, t));
        var idx = clamped * (rampColors.length - 1);
        var i0 = Math.floor(idx);
        return rampColors[Math.min(rampColors.length - 1, i0)];
      }

      gridModel.cells.forEach(function (cell) {
        var t = (cell.cVal - gridModel.cMin) / span;
        ctx.fillStyle = interpColor(t);
        var x = pad.l + cell.xi * cw;
        var y = pad.t + (ny - 1 - cell.yi) * ch;
        ctx.fillRect(x, y, Math.ceil(cw), Math.ceil(ch));
      });

      ctx.fillStyle = theme.subtext;
      ctx.font = "11px sans-serif";
      ctx.fillText(gridModel.xLabel + " × " + gridModel.yLabel + " (WebGL unavailable — 2D elevation fallback)", pad.l, H - 14);
      done();
    },

    updateAsync: function (data, element, config, queryResponse, details, done) {
      var self = this;
      self._lastData = data;
      self._lastConfig = config || {};
      self._lastQueryResponse = queryResponse;
      self._lastDetails = details;

      if (this.clearErrors) {
        try { this.clearErrors(); } catch (e) {}
      }

      if (!queryResponse || !queryResponse.fields) {
        done();
        return;
      }

      this._registerDynamicFieldOptions(queryResponse);

      var finish = function () {
        if (typeof done === "function") done();
      };

      var cfg = config || {};
      var themeKey = cfg.colorTheme || "publication_light";
      var theme = THEMES[themeKey] || THEMES.publication_light;
      var fontScale = cfg.fontScale || "standard";
      var baseFs = fontScale === "compact" ? 10.5 : (fontScale === "large" ? 13.5 : 11.5);

      this._root.style.background = theme.bg;
      this._root.style.color = theme.text;

      if (!data || !data.length) {
        this._header.innerHTML = "";
        this._footer.style.display = "none";
        if (this._chart) {
          try { this._chart.clear(); } catch (e) {}
        }
        this._stage.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:' +
          theme.subtext + ';font-size:13px;">Run a query with 2 dimensions (or 1 dimension + 1 pivot) and 1+ numeric measures to render the 3D surface.</div>';
        finish();
        return;
      }

      // Extract fields
      var fields = queryResponse.fields;
      var dims = (fields.dimensions && fields.dimensions.length) ? fields.dimensions : (fields.dimension_like || []);
      var meas = (fields.measures && fields.measures.length) ? fields.measures : (fields.measure_like || []);
      var calcs = fields.table_calculations || [];
      var measAndCalcs = meas.concat(calcs);
      var pivots = queryResponse.pivots || [];

      var xDim = resolveField(dims, cfg.xDimOverride, 0);
      var yDim = (pivots.length > 0 && !cfg.yDimOverride) ? null : resolveField(dims, cfg.yDimOverride, dims.length > 1 ? 1 : -1);
      if (yDim && xDim && yDim.name === xDim.name && dims.length > 1) {
        yDim = dims[1];
      }
      var zMeas = resolveField(measAndCalcs, cfg.zMeasureOverride, 0);
      var colorMeas = cfg.colorMeasureOverride ? resolveField(measAndCalcs, cfg.colorMeasureOverride, -1) : null;
      if (colorMeas && zMeas && colorMeas.name === zMeas.name) colorMeas = null;

      // Optional extra string dimension (e.g. scaling_regime) for tooltip enrichment
      var extraDim = null;
      for (var di = 0; di < dims.length; di++) {
        if ((!xDim || dims[di].name !== xDim.name) && (!yDim || dims[di].name !== yDim.name)) {
          extraDim = dims[di];
          break;
        }
      }

      if (!xDim || !zMeas) {
        if (this.addError) {
          try {
            this.addError({ title: "Incomplete Query", message: "Select at least 1 dimension and 1 numeric measure." });
          } catch (e) {}
        }
        finish();
        return;
      }

      // Build normalized observation triplets: { xRaw, yRaw, zVal, cVal, regime, links }
      var obs = [];
      var usePivots = pivots.length > 0 && (!yDim || yDim.name === xDim.name);
      var useMultiMeasureMatrix = !usePivots && !yDim && measAndCalcs.length >= 2;

      if (usePivots) {
        data.forEach(function (row) {
          var xc = extractCell(row, xDim.name);
          if (xc.raw === null || xc.raw === undefined) return;
          var zObj = row[zMeas.name];
          var rowLinks = collectRowLinks(row, fields, pivots);
          var reg = extraDim ? extractCell(row, extraDim.name).rendered : null;
          pivots.forEach(function (piv) {
            var pc = resolvePivotCell(zObj, piv.key);
            if (!pc || pc.value === null || pc.value === undefined || pc.value === "") return;
            var zv = Number(pc.value);
            if (!isFinite(zv)) return;
            var cv = zv;
            if (colorMeas && row[colorMeas.name]) {
              var pcc = resolvePivotCell(row[colorMeas.name], piv.key);
              if (pcc && pcc.value !== null && isFinite(Number(pcc.value))) cv = Number(pcc.value);
            }
            var pivLabel = piv.key;
            if (piv.data) {
              var pk = Object.keys(piv.data);
              if (pk.length) pivLabel = pk.map(function (k) { return piv.data[k]; }).join(" · ");
            }
            obs.push({
              xRaw: xc.raw,
              xLabel: xc.rendered || String(xc.raw),
              yRaw: pivLabel,
              yLabel: String(pivLabel),
              zVal: zv,
              cVal: cv,
              regime: reg,
              links: (Array.isArray(pc.links) && pc.links.length) ? pc.links : rowLinks
            });
          });
        });
      } else if (useMultiMeasureMatrix) {
        data.forEach(function (row) {
          var xc = extractCell(row, xDim.name);
          if (xc.raw === null || xc.raw === undefined) return;
          var rowLinks = collectRowLinks(row, fields, pivots);
          measAndCalcs.forEach(function (mf) {
            var mc = extractCell(row, mf.name);
            if (mc.num === null) return;
            obs.push({
              xRaw: xc.raw,
              xLabel: xc.rendered || String(xc.raw),
              yRaw: shortLabel(mf),
              yLabel: shortLabel(mf),
              zVal: mc.num,
              cVal: mc.num,
              regime: null,
              links: mc.links.length ? mc.links : rowLinks
            });
          });
        });
      } else {
        if (!yDim) {
          if (this.addError) {
            try {
              this.addError({ title: "Need 2nd Dimension or Pivot", message: "Select 2 dimensions (X and Y) or pivot a dimension to form a 3D surface." });
            } catch (e) {}
          }
          finish();
          return;
        }
        data.forEach(function (row) {
          var xc = extractCell(row, xDim.name);
          var yc = extractCell(row, yDim.name);
          var zc = extractCell(row, zMeas.name);
          if (xc.raw === null || yc.raw === null || zc.num === null) return;
          var cc = colorMeas ? extractCell(row, colorMeas.name) : null;
          var cv = (cc && cc.num !== null) ? cc.num : zc.num;
          var reg = extraDim ? extractCell(row, extraDim.name).rendered : null;
          var rowLinks = collectRowLinks(row, fields, pivots);
          obs.push({
            xRaw: xc.raw,
            xLabel: xc.rendered || String(xc.raw),
            yRaw: yc.raw,
            yLabel: yc.rendered || String(yc.raw),
            zVal: zc.num,
            cVal: cv,
            regime: reg,
            links: zc.links.length ? zc.links : rowLinks
          });
        });
      }

      if (!obs.length) {
        this._stage.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:' +
          theme.subtext + ';font-size:13px;">No numeric surface coordinates found in query results.</div>';
        finish();
        return;
      }

      // Collect unique X and Y axes and sort naturally
      var xMap = {};
      var yMap = {};
      obs.forEach(function (o) {
        var xk = String(o.xRaw);
        var yk = String(o.yRaw);
        if (!(xk in xMap)) xMap[xk] = o.xRaw;
        if (!(yk in yMap)) yMap[yk] = o.yRaw;
      });
      var xSorted = smartAxisSort(Object.keys(xMap).map(function (k) { return xMap[k]; }));
      var ySorted = smartAxisSort(Object.keys(yMap).map(function (k) { return yMap[k]; }));

      var xIdxMap = {};
      var yIdxMap = {};
      xSorted.values.forEach(function (v, i) { xIdxMap[String(v)] = i; });
      ySorted.values.forEach(function (v, i) { yIdxMap[String(v)] = i; });

      // Aggregate duplicate (x, y) cells cleanly via mean
      var cellAcc = {};
      obs.forEach(function (o) {
        var xi = xIdxMap[String(o.xRaw)];
        var yi = yIdxMap[String(o.yRaw)];
        var key = xi + "|" + yi;
        if (!cellAcc[key]) {
          cellAcc[key] = {
            xi: xi, yi: yi, xRaw: o.xRaw, yRaw: o.yRaw,
            xLabel: o.xLabel, yLabel: o.yLabel,
            zSum: 0, cSum: 0, count: 0,
            regime: o.regime, links: o.links, interpolated: false
          };
        }
        cellAcc[key].zSum += o.zVal;
        cellAcc[key].cSum += o.cVal;
        cellAcc[key].count += 1;
        if (!cellAcc[key].links.length && o.links.length) cellAcc[key].links = o.links;
      });

      var nx = xSorted.values.length;
      var ny = ySorted.values.length;
      var gridMatrix = [];
      var observedCells = [];
      var zMin = Infinity, zMax = -Infinity, cMin = Infinity, cMax = -Infinity;
      var peakCell = null, valleyCell = null;

      for (var xi = 0; xi < nx; xi++) {
        gridMatrix[xi] = [];
        for (var yi = 0; yi < ny; yi++) {
          var key = xi + "|" + yi;
          if (cellAcc[key]) {
            var acc = cellAcc[key];
            var zv = acc.zSum / acc.count;
            var cv = acc.cSum / acc.count;
            var cellObj = {
              xi: xi, yi: yi,
              xVal: xSorted.isNumeric ? Number(acc.xRaw) : xi,
              yVal: ySorted.isNumeric ? Number(acc.yRaw) : yi,
              xLabel: acc.xLabel,
              yLabel: acc.yLabel,
              zVal: zv,
              cVal: cv,
              regime: acc.regime,
              links: acc.links,
              interpolated: false
            };
            gridMatrix[xi][yi] = cellObj;
            observedCells.push(cellObj);
            if (zv < zMin) { zMin = zv; valleyCell = cellObj; }
            if (zv > zMax) { zMax = zv; peakCell = cellObj; }
            if (cv < cMin) cMin = cv;
            if (cv > cMax) cMax = cv;
          } else {
            gridMatrix[xi][yi] = null;
          }
        }
      }

      // Fill missing cells via inverse-distance neighbor interpolation for continuous surface rendering
      var fullSurfaceCells = [];
      for (var xi2 = 0; xi2 < nx; xi2++) {
        for (var yi2 = 0; yi2 < ny; yi2++) {
          var c0 = gridMatrix[xi2][yi2];
          if (c0) {
            fullSurfaceCells.push(c0);
          } else {
            var wSum = 0, zW = 0, cW = 0;
            observedCells.forEach(function (oc) {
              var d2 = (oc.xi - xi2) * (oc.xi - xi2) + (oc.yi - yi2) * (oc.yi - yi2);
              var w = 1 / Math.max(0.25, d2);
              wSum += w;
              zW += oc.zVal * w;
              cW += oc.cVal * w;
            });
            var zvInterp = wSum ? (zW / wSum) : 0;
            var cvInterp = wSum ? (cW / wSum) : 0;
            fullSurfaceCells.push({
              xi: xi2, yi: yi2,
              xVal: xSorted.isNumeric ? Number(xSorted.values[xi2]) : xi2,
              yVal: ySorted.isNumeric ? Number(ySorted.values[yi2]) : yi2,
              xLabel: String(xSorted.values[xi2]),
              yLabel: String(ySorted.values[yi2]),
              zVal: zvInterp,
              cVal: cvInterp,
              regime: "Interpolated",
              links: [],
              interpolated: true
            });
          }
        }
      }

      var xTitle = shortLabel(xDim);
      var yTitle = usePivots ? "Pivot Cohort" : (useMultiMeasureMatrix ? "Metric Slice" : shortLabel(yDim));
      var zTitle = shortLabel(zMeas);
      var cTitle = colorMeas ? shortLabel(colorMeas) : zTitle;

      var fmtMode = cfg.valueFormat || "auto";
      if (fmtMode === "auto") {
        var zn = (zMeas.name || "").toLowerCase();
        if (zn.indexOf("usd") >= 0 || zn.indexOf("cost") >= 0 || zn.indexOf("price") >= 0 || zn.indexOf("rev") >= 0) fmtMode = "currency";
        else if (zn.indexOf("pct") >= 0 || zn.indexOf("rate") >= 0) fmtMode = "percent";
        else if (zn.indexOf("_ms") >= 0 || zn.indexOf("latency") >= 0) fmtMode = "ms";
      }

      // Slim, unobtrusive chart-first title line (<=28px)
      var titleText = (cfg.customTitle && cfg.customTitle.trim()) ? cfg.customTitle.trim() : (zTitle + " Terrain");
      var peakStr = peakCell ? (formatValue(peakCell.zVal, fmtMode) + " at (" + peakCell.xLabel + ", " + peakCell.yLabel + ")") : "—";
      var valleyStr = valleyCell ? (formatValue(valleyCell.zVal, fmtMode) + " at (" + valleyCell.xLabel + ", " + valleyCell.yLabel + ")") : "—";

      this._header.innerHTML =
        '<div style="font-size:' + (baseFs + 2.5) + 'px;font-weight:700;color:' + theme.text + ';letter-spacing:-0.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
          escapeHtml(titleText) +
        '</div>' +
        '<div style="font-size:' + Math.max(10, baseFs - 1) + 'px;color:' + theme.subtext + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;">' +
          'Peak ' + escapeHtml(peakStr) + ' &nbsp;&middot;&nbsp; Valley ' + escapeHtml(valleyStr) +
        '</div>';

      // Optional compact footer strip (hidden by default)
      if (cfg.hudMode === "compact") {
        var meanZ = observedCells.reduce(function (s, c) { return s + c.zVal; }, 0) / Math.max(1, observedCells.length);
        this._footer.style.display = "flex";
        this._footer.style.background = theme.cardBg;
        this._footer.style.borderTop = "1px solid " + theme.border;
        this._footer.style.color = theme.subtext;
        this._footer.innerHTML =
          '<span>Grid: <strong style="color:' + theme.text + ';">' + nx + ' &times; ' + ny + '</strong> (' + observedCells.length + ' pts)</span>' +
          '<span>Mean ' + escapeHtml(zTitle) + ': <strong style="color:' + theme.text + ';">' + escapeHtml(formatValue(meanZ, fmtMode)) + '</strong></span>' +
          '<span>Drag to orbit &middot; Scroll to zoom &middot; Click surface to drill</span>';
      } else {
        this._footer.style.display = "none";
      }

      // Color ramp
      var rampKey = cfg.colorRamp || "spectral_terrain";
      var rampColors = (rampKey === "custom_ramp")
        ? [cfg.customLowColor || "#1d4ed8", cfg.customMidColor || "#10b981", cfg.customHighColor || "#dc2626"]
        : (COLOR_RAMPS[rampKey] || COLOR_RAMPS.spectral_terrain);

      var gridModel = {
        xVals: xSorted.values,
        yVals: ySorted.values,
        xLabel: xTitle,
        yLabel: yTitle,
        zLabel: zTitle,
        cLabel: cTitle,
        cells: observedCells,
        cMin: cMin,
        cMax: cMax
      };

      if (!hasWebGLSupport()) {
        this._render2DFallback(gridModel, theme, rampColors, titleText, finish);
        return;
      }

      this._ensureLibraries(function (err, ec) {
        if (err || !ec) {
          self._render2DFallback(gridModel, theme, rampColors, titleText, finish);
          return;
        }

        // Clear fallback placeholder if present before initializing ECharts
        if (!self._chart) {
          self._stage.innerHTML = "";
          self._chart = ec.init(self._stage, null, { renderer: "canvas" });
          self._chart.on("click", function (params) {
            if (!params || !self._pointMeta) return;
            var meta = self._pointMeta[params.dataIndex];
            var links = meta && meta.links ? meta.links : null;
            if (links && links.length && typeof LookerCharts !== "undefined" && LookerCharts.Utils && LookerCharts.Utils.openDrillMenu) {
              var ev = (params.event && params.event.event) ? params.event.event : params.event;
              LookerCharts.Utils.openDrillMenu({ links: links, event: ev });
            }
          });
        }

        var mode = cfg.displayMode || "surface_wireframe";
        var showWire = (mode === "surface_wireframe") ? (cfg.showWireframe !== false) : false;
        var shading = cfg.shadingMode || "lambert";
        var cam = CAMERA_PRESETS[cfg.cameraPreset || "isometric"] || CAMERA_PRESETS.isometric;
        var opacity = parseFloat(cfg.surfaceOpacity || "0.96");
        var depthRatio = parseFloat(cfg.boxDepthRatio || "1.0");
        var zScale = parseFloat(cfg.zScaleRatio || "0.58");
        var showGrid = cfg.showAxisGrid !== false;
        var showColorBar = cfg.showColorBar !== false;

        var boxW = 94;
        var boxD = Math.round(94 * depthRatio);
        var boxH = Math.round(90 * zScale);

        var isSurfaceMode = (mode === "surface_wireframe" || mode === "smooth_terrain");
        var useNumericAxes = isSurfaceMode && xSorted.isNumeric && ySorted.isNumeric;
        var hasColorDim = !!colorMeas;

        self._pointMeta = [];
        var seriesData = [];

        if (isSurfaceMode) {
          // ECharts-GL surface expects numeric arrays ordered by y inner, x outer
          fullSurfaceCells.forEach(function (c) {
            seriesData.push(hasColorDim ? [c.xVal, c.yVal, c.zVal, c.cVal] : [c.xVal, c.yVal, c.zVal]);
            self._pointMeta.push({
              xLabel: c.xLabel,
              yLabel: c.yLabel,
              regime: c.regime,
              interpolated: c.interpolated,
              links: c.links || []
            });
          });
        } else {
          observedCells.forEach(function (c) {
            seriesData.push(hasColorDim ? [c.xi, c.yi, c.zVal, c.cVal] : [c.xi, c.yi, c.zVal]);
            self._pointMeta.push({
              xLabel: c.xLabel,
              yLabel: c.yLabel,
              regime: c.regime,
              interpolated: false,
              links: c.links || []
            });
          });
        }

        var xAxisCfg = useNumericAxes
          ? {
              type: "value",
              name: xTitle,
              nameGap: 24,
              min: xSorted.values[0],
              max: xSorted.values[nx - 1],
              nameTextStyle: { color: theme.text, fontSize: baseFs, fontWeight: 600 },
              axisLabel: {
                color: theme.subtext,
                fontSize: Math.max(9, baseFs - 1.5),
                margin: 10,
                formatter: function (v) {
                  if (nx > 6 && (Math.abs(v - xSorted.values[0]) < 1e-6 || Math.abs(v - xSorted.values[nx - 1]) < 1e-6)) return "";
                  return formatValue(v, "auto");
                }
              },
              axisLine: { show: showGrid, lineStyle: { color: theme.axisLine, width: 1.2 } },
              splitLine: { show: showGrid, lineStyle: { color: theme.splitLine } }
            }
          : {
              type: "category",
              name: xTitle,
              nameGap: 24,
              data: xSorted.values.map(function (v) { return String(v); }),
              nameTextStyle: { color: theme.text, fontSize: baseFs, fontWeight: 600 },
              axisLabel: { color: theme.subtext, fontSize: Math.max(9, baseFs - 1.5), margin: 10, interval: nx > 14 ? Math.ceil(nx / 7) - 1 : 0 },
              axisLine: { show: showGrid, lineStyle: { color: theme.axisLine, width: 1.2 } },
              splitLine: { show: showGrid, lineStyle: { color: theme.splitLine } }
            };

        var yAxisCfg = useNumericAxes
          ? {
              type: "value",
              name: yTitle,
              nameGap: 26,
              min: ySorted.values[0],
              max: ySorted.values[ny - 1],
              nameTextStyle: { color: theme.text, fontSize: baseFs, fontWeight: 600 },
              axisLabel: {
                color: theme.subtext,
                fontSize: Math.max(9, baseFs - 1.5),
                margin: 10,
                formatter: function (v) {
                  if (ny > 6 && (Math.abs(v - ySorted.values[0]) < 1e-6 || Math.abs(v - ySorted.values[ny - 1]) < 1e-6)) return "";
                  return formatValue(v, "auto");
                }
              },
              axisLine: { show: showGrid, lineStyle: { color: theme.axisLine, width: 1.2 } },
              splitLine: { show: showGrid, lineStyle: { color: theme.splitLine } }
            }
          : {
              type: "category",
              name: yTitle,
              nameGap: 26,
              data: ySorted.values.map(function (v) { return String(v); }),
              nameTextStyle: { color: theme.text, fontSize: baseFs, fontWeight: 600 },
              axisLabel: { color: theme.subtext, fontSize: Math.max(9, baseFs - 1.5), margin: 10, interval: ny > 14 ? Math.ceil(ny / 7) - 1 : 0 },
              axisLine: { show: showGrid, lineStyle: { color: theme.axisLine, width: 1.2 } },
              splitLine: { show: showGrid, lineStyle: { color: theme.splitLine } }
            };

        var zAxisCfg = {
          type: "value",
          name: zTitle,
          nameGap: 32,
          nameTextStyle: { color: theme.text, fontSize: baseFs, fontWeight: 600 },
          axisLabel: {
            color: theme.subtext,
            fontSize: Math.max(9, baseFs - 1.5),
            margin: 10,
            formatter: function (v) {
              if (Math.abs(v) < 1e-6) return fmtMode === "ms" ? "0 ms" : (fmtMode === "currency" ? "$0" : (fmtMode === "percent" ? "0%" : "0"));
              return formatValue(v, fmtMode);
            }
          },
          axisLine: { show: showGrid, lineStyle: { color: theme.axisLine, width: 1.2 } },
          splitLine: { show: showGrid, lineStyle: { color: theme.splitLine } }
        };

        var seriesObj;
        if (isSurfaceMode) {
          seriesObj = {
            type: "surface",
            name: zTitle,
            dimensions: hasColorDim ? ["x", "y", "z", "color"] : ["x", "y", "z"],
            data: seriesData,
            dataShape: [ny, nx],
            shading: shading,
            wireframe: {
              show: showWire,
              lineStyle: { color: theme.wireframe, width: 0.7 }
            },
            itemStyle: { opacity: opacity }
          };
          if (shading === "realistic") {
            seriesObj.realisticMaterial = { roughness: 0.42, metalness: 0.08 };
          }
        } else if (mode === "bar3d_pillars") {
          seriesObj = {
            type: "bar3D",
            name: zTitle,
            dimensions: hasColorDim ? ["x", "y", "z", "color"] : ["x", "y", "z"],
            data: seriesData,
            shading: shading,
            bevelSize: 0.22,
            bevelSmoothness: 2,
            barSize: Math.max(2.5, Math.min(8, 72 / Math.max(nx, ny))),
            itemStyle: { opacity: opacity },
            emphasis: {
              label: { show: false },
              itemStyle: { color: theme.isDark ? "#fde047" : "#0f172a" }
            }
          };
        } else {
          var cSpan = (cMax - cMin) || 1;
          seriesObj = {
            type: "scatter3D",
            name: zTitle,
            dimensions: hasColorDim ? ["x", "y", "z", "color"] : ["x", "y", "z"],
            data: seriesData,
            symbolSize: function (val) {
              var cv = hasColorDim ? val[3] : val[2];
              var t = (cv - cMin) / cSpan;
              return 7 + Math.max(0, Math.min(1, t)) * 13;
            },
            itemStyle: { opacity: opacity, borderColor: theme.bg, borderWidth: 0.6 },
            emphasis: {
              itemStyle: { borderColor: theme.text, borderWidth: 2 }
            }
          };
        }

        var option = {
          backgroundColor: theme.bg,
          animation: false,
          tooltip: {
            show: true,
            confine: true,
            backgroundColor: theme.tooltipBg,
            borderColor: theme.tooltipBorder,
            borderWidth: 1,
            textStyle: { color: theme.text, fontSize: 12 },
            formatter: function (params) {
              if (!params) return "";
              var val = Array.isArray(params.data) ? params.data : (params.value || []);
              var meta = (self._pointMeta && self._pointMeta[params.dataIndex]) ? self._pointMeta[params.dataIndex] : {};
              var lines = [];
              if (meta.regime) {
                lines.push('<div style="font-weight:700;margin-bottom:4px;color:' + theme.text + ';">' + escapeHtml(meta.regime) + '</div>');
              }
              lines.push('<div><span style="color:' + theme.subtext + ';">' + escapeHtml(xTitle) + ':</span> <strong>' + escapeHtml(meta.xLabel !== undefined ? meta.xLabel : val[0]) + '</strong></div>');
              lines.push('<div><span style="color:' + theme.subtext + ';">' + escapeHtml(yTitle) + ':</span> <strong>' + escapeHtml(meta.yLabel !== undefined ? meta.yLabel : val[1]) + '</strong></div>');
              lines.push('<div><span style="color:' + theme.subtext + ';">' + escapeHtml(zTitle) + ':</span> <strong>' + escapeHtml(formatValue(val[2], fmtMode)) + '</strong></div>');
              if (hasColorDim) {
                lines.push('<div><span style="color:' + theme.subtext + ';">' + escapeHtml(cTitle) + ':</span> <strong>' + escapeHtml(formatValue(val[3], "auto")) + '</strong></div>');
              }
              if (meta.links && meta.links.length) {
                lines.push('<div style="margin-top:4px;font-size:10.5px;color:#2563eb;font-weight:600;">Click to drill into records</div>');
              }
              return lines.join("");
            }
          },
          visualMap: {
            show: showColorBar,
            dimension: hasColorDim ? 3 : 2,
            min: cMin,
            max: (cMax === cMin) ? (cMin + 1) : cMax,
            calculable: false,
            realtime: true,
            orient: "vertical",
            right: 16,
            top: "middle",
            itemWidth: 12,
            itemHeight: Math.min(200, Math.max(90, Math.round((self._stage.clientHeight || 400) * 0.44))),
            text: [formatValue(cMax, hasColorDim ? "auto" : fmtMode), formatValue(cMin, hasColorDim ? "auto" : fmtMode)],
            textStyle: { color: theme.subtext, fontSize: Math.max(9.5, baseFs - 1) },
            inRange: { color: rampColors }
          },
          xAxis3D: xAxisCfg,
          yAxis3D: yAxisCfg,
          zAxis3D: zAxisCfg,
          grid3D: {
            boxWidth: boxW,
            boxDepth: boxD,
            boxHeight: boxH,
            top: "2%",
            bottom: "8%",
            left: "2%",
            right: showColorBar ? "8%" : "2%",
            axisPointer: {
              show: true,
              lineStyle: { color: theme.isDark ? "#38bdf8" : "#1d4ed8", width: 1.2 }
            },
            light: {
              main: { intensity: 1.12, shadow: false, alpha: 42, beta: 36 },
              ambient: { intensity: 0.48 }
            },
            viewControl: {
              projection: "perspective",
              alpha: cam.alpha,
              beta: cam.beta,
              distance: cam.distance,
              minDistance: 95,
              maxDistance: 360,
              autoRotate: !!cfg.autoRotate,
              autoRotateSpeed: 8,
              damping: 0.85
            }
          },
          series: [seriesObj]
        };

        try {
          self._chart.setOption(option, true);
          self._chart.resize();
        } catch (renderErr) {
          if (self.addError) {
            try { self.addError({ title: "3D Surface Render Error", message: renderErr.message }); } catch (e) {}
          }
        }

        // Wait one animation frame so WebGL flushes before Looker PNG capture
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(function () {
            setTimeout(finish, 60);
          });
        } else {
          setTimeout(finish, 80);
        }
      });
    }
  });
})();

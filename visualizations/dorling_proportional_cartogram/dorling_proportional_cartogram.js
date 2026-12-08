/**
 * Dorling Proportional-Circle Geographic Cartogram - Looker Custom Visualization
 * Built with D3.js v7 Force Simulation + TopoJSON Client
 *
 * Visual Paradigm:
 * - Replaces distorted tiny/huge land polygons with non-overlapping force-packed
 *   proportional circles (or Demers squares) anchored near geographic centroids.
 * - Eliminates visual bias where geographically large, low-population regions
 *   visually dominate dense economic/population centers.
 * - Supports both US States (Albers USA) and World Countries (Natural Earth)
 *   with automatic scope detection and multi-code resolution (name, ISO2/3, FIPS, abbr).
 * - 4 Display Modes:
 *     1. 'dorling_circles'  : Classic non-overlapping force-packed Dorling circles (default)
 *     2. 'dorling_tethered' : Dorling circles with emphasized geographic centroid anchor tethers
 *     3. 'demers_squares'   : Demers proportional square cartogram (AABB collision-packed)
 *     4. 'centroid_bubbles' : Unpacked geographic centroids (before-packing comparison)
 * - Chart-first minimalism: 90%+ viewport owned by the cartogram canvas by default
 *   (optional compact summary strip hidden by default).
 * - Strict 2-tab options ('Display' and 'Style') with dynamic query-driven field-role
 *   dropdowns via Looker `registerOptions`, debounced ResizeObserver (<4px guard),
 *   XSS-safe `escapeHtml`, guarded `clearErrors`/`addError`, and `LookerCharts.Utils.openDrillMenu`.
 */

(function () {
  var US_TOPOJSON_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";
  var WORLD_TOPOJSON_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  var US_STATES = {
    "01": { abbr: "AL", name: "Alabama" },
    "02": { abbr: "AK", name: "Alaska" },
    "04": { abbr: "AZ", name: "Arizona" },
    "05": { abbr: "AR", name: "Arkansas" },
    "06": { abbr: "CA", name: "California" },
    "08": { abbr: "CO", name: "Colorado" },
    "09": { abbr: "CT", name: "Connecticut" },
    "10": { abbr: "DE", name: "Delaware" },
    "11": { abbr: "DC", name: "District of Columbia" },
    "12": { abbr: "FL", name: "Florida" },
    "13": { abbr: "GA", name: "Georgia" },
    "15": { abbr: "HI", name: "Hawaii" },
    "16": { abbr: "ID", name: "Idaho" },
    "17": { abbr: "IL", name: "Illinois" },
    "18": { abbr: "IN", name: "Indiana" },
    "19": { abbr: "IA", name: "Iowa" },
    "20": { abbr: "KS", name: "Kansas" },
    "21": { abbr: "KY", name: "Kentucky" },
    "22": { abbr: "LA", name: "Louisiana" },
    "23": { abbr: "ME", name: "Maine" },
    "24": { abbr: "MD", name: "Maryland" },
    "25": { abbr: "MA", name: "Massachusetts" },
    "26": { abbr: "MI", name: "Michigan" },
    "27": { abbr: "MN", name: "Minnesota" },
    "28": { abbr: "MS", name: "Mississippi" },
    "29": { abbr: "MO", name: "Missouri" },
    "30": { abbr: "MT", name: "Montana" },
    "31": { abbr: "NE", name: "Nebraska" },
    "32": { abbr: "NV", name: "Nevada" },
    "33": { abbr: "NH", name: "New Hampshire" },
    "34": { abbr: "NJ", name: "New Jersey" },
    "35": { abbr: "NM", name: "New Mexico" },
    "36": { abbr: "NY", name: "New York" },
    "37": { abbr: "NC", name: "North Carolina" },
    "38": { abbr: "ND", name: "North Dakota" },
    "39": { abbr: "OH", name: "Ohio" },
    "40": { abbr: "OK", name: "Oklahoma" },
    "41": { abbr: "OR", name: "Oregon" },
    "42": { abbr: "PA", name: "Pennsylvania" },
    "44": { abbr: "RI", name: "Rhode Island" },
    "45": { abbr: "SC", name: "South Carolina" },
    "46": { abbr: "SD", name: "South Dakota" },
    "47": { abbr: "TN", name: "Tennessee" },
    "48": { abbr: "TX", name: "Texas" },
    "49": { abbr: "UT", name: "Utah" },
    "50": { abbr: "VT", name: "Vermont" },
    "51": { abbr: "VA", name: "Virginia" },
    "53": { abbr: "WA", name: "Washington" },
    "54": { abbr: "WV", name: "West Virginia" },
    "55": { abbr: "WI", name: "Wisconsin" },
    "56": { abbr: "WY", name: "Wyoming" }
  };

  var US_ABBR_TO_FIPS = {};
  var US_NAME_TO_FIPS = {};
  Object.keys(US_STATES).forEach(function (fips) {
    var s = US_STATES[fips];
    US_ABBR_TO_FIPS[s.abbr] = fips;
    US_NAME_TO_FIPS[s.name.toLowerCase()] = fips;
  });
  US_NAME_TO_FIPS["washington dc"] = "11";
  US_NAME_TO_FIPS["washington, dc"] = "11";
  US_NAME_TO_FIPS["washington d.c."] = "11";
  US_NAME_TO_FIPS["d.c."] = "11";

  function resolveUSState(input) {
    if (input === null || input === undefined) return null;
    var raw = String(input).trim();
    if (!raw) return null;
    var upper = raw.toUpperCase();
    if (US_ABBR_TO_FIPS[upper]) {
      var f = US_ABBR_TO_FIPS[upper];
      return { fips: f, code: US_STATES[f].abbr, name: US_STATES[f].name };
    }
    var lower = raw.toLowerCase();
    if (US_NAME_TO_FIPS[lower]) {
      var f2 = US_NAME_TO_FIPS[lower];
      return { fips: f2, code: US_STATES[f2].abbr, name: US_STATES[f2].name };
    }
    if (/^\d{1,2}$/.test(raw)) {
      var padded = raw.length === 1 ? "0" + raw : raw;
      if (US_STATES[padded]) {
        return { fips: padded, code: US_STATES[padded].abbr, name: US_STATES[padded].name };
      }
    }
    return null;
  }

  // Compact ISO 3166-1 numeric / alpha-2 / alpha-3 / common name map matching world-atlas@2/countries-110m.json
  var WORLD_COUNTRIES = [
    ["4", "AF", "AFG", "Afghanistan"], ["8", "AL", "ALB", "Albania"], ["12", "DZ", "DZA", "Algeria"],
    ["24", "AO", "AGO", "Angola"], ["32", "AR", "ARG", "Argentina"], ["51", "AM", "ARM", "Armenia"],
    ["36", "AU", "AUS", "Australia"], ["40", "AT", "AUT", "Austria"], ["31", "AZ", "AZE", "Azerbaijan"],
    ["44", "BS", "BHS", "Bahamas"], ["50", "BD", "BGD", "Bangladesh"], ["112", "BY", "BLR", "Belarus"],
    ["56", "BE", "BEL", "Belgium"], ["84", "BZ", "BLZ", "Belize"], ["204", "BJ", "BEN", "Benin"],
    ["64", "BT", "BTN", "Bhutan"], ["68", "BO", "BOL", "Bolivia"], ["70", "BA", "BIH", "Bosnia and Herzegovina"],
    ["72", "BW", "BWA", "Botswana"], ["76", "BR", "BRA", "Brazil"], ["96", "BN", "BRN", "Brunei"],
    ["100", "BG", "BGR", "Bulgaria"], ["854", "BF", "BFA", "Burkina Faso"], ["108", "BI", "BDI", "Burundi"],
    ["116", "KH", "KHM", "Cambodia"], ["120", "CM", "CMR", "Cameroon"], ["124", "CA", "CAN", "Canada"],
    ["140", "CF", "CAF", "Central African Republic"], ["148", "TD", "TCD", "Chad"], ["152", "CL", "CHL", "Chile"],
    ["156", "CN", "CHN", "China"], ["170", "CO", "COL", "Colombia"], ["178", "CG", "COG", "Congo"],
    ["180", "CD", "COD", "Dem. Rep. Congo"], ["188", "CR", "CRI", "Costa Rica"], ["384", "CI", "CIV", "Cote d'Ivoire"],
    ["191", "HR", "HRV", "Croatia"], ["192", "CU", "CUB", "Cuba"], ["196", "CY", "CYP", "Cyprus"],
    ["203", "CZ", "CZE", "Czechia"], ["208", "DK", "DNK", "Denmark"], ["262", "DJ", "DJI", "Djibouti"],
    ["214", "DO", "DOM", "Dominican Rep."], ["218", "EC", "ECU", "Ecuador"], ["818", "EG", "EGY", "Egypt"],
    ["222", "SV", "SLV", "El Salvador"], ["226", "GQ", "GNQ", "Eq. Guinea"], ["232", "ER", "ERI", "Eritrea"],
    ["233", "EE", "EST", "Estonia"], ["748", "SZ", "SWZ", "eSwatini"], ["231", "ET", "ETH", "Ethiopia"],
    ["242", "FJ", "FJI", "Fiji"], ["246", "FI", "FIN", "Finland"], ["250", "FR", "FRA", "France"],
    ["266", "GA", "GAB", "Gabon"], ["270", "GM", "GMB", "Gambia"], ["268", "GE", "GEO", "Georgia"],
    ["276", "DE", "DEU", "Germany"], ["288", "GH", "GHA", "Ghana"], ["300", "GR", "GRC", "Greece"],
    ["304", "GL", "GRL", "Greenland"], ["320", "GT", "GTM", "Guatemala"], ["324", "GN", "GIN", "Guinea"],
    ["624", "GW", "GNB", "Guinea-Bissau"], ["328", "GY", "GUY", "Guyana"], ["332", "HT", "HTI", "Haiti"],
    ["340", "HN", "HND", "Honduras"], ["348", "HU", "HUN", "Hungary"], ["352", "IS", "ISL", "Iceland"],
    ["356", "IN", "IND", "India"], ["360", "ID", "IDN", "Indonesia"], ["364", "IR", "IRN", "Iran"],
    ["368", "IQ", "IRQ", "Iraq"], ["372", "IE", "IRL", "Ireland"], ["376", "IL", "ISR", "Israel"],
    ["380", "IT", "ITA", "Italy"], ["388", "JM", "JAM", "Jamaica"], ["392", "JP", "JPN", "Japan"],
    ["400", "JO", "JOR", "Jordan"], ["398", "KZ", "KAZ", "Kazakhstan"], ["404", "KE", "KEN", "Kenya"],
    ["408", "KP", "PRK", "North Korea"], ["410", "KR", "KOR", "South Korea"], ["414", "KW", "KWT", "Kuwait"],
    ["417", "KG", "KGZ", "Kyrgyzstan"], ["418", "LA", "LAO", "Laos"], ["428", "LV", "LVA", "Latvia"],
    ["422", "LB", "LBN", "Lebanon"], ["426", "LS", "LSO", "Lesotho"], ["430", "LR", "LBR", "Liberia"],
    ["434", "LY", "LBY", "Libya"], ["440", "LT", "LTU", "Lithuania"], ["442", "LU", "LUX", "Luxembourg"],
    ["807", "MK", "MKD", "North Macedonia"], ["450", "MG", "MDG", "Madagascar"], ["454", "MW", "MWI", "Malawi"],
    ["458", "MY", "MYS", "Malaysia"], ["466", "ML", "MLI", "Mali"], ["478", "MR", "MRT", "Mauritania"],
    ["484", "MX", "MEX", "Mexico"], ["498", "MD", "MDA", "Moldova"], ["496", "MN", "MNG", "Mongolia"],
    ["499", "ME", "MNE", "Montenegro"], ["504", "MA", "MAR", "Morocco"], ["508", "MZ", "MOZ", "Mozambique"],
    ["104", "MM", "MMR", "Myanmar"], ["516", "NA", "NAM", "Namibia"], ["524", "NP", "NPL", "Nepal"],
    ["528", "NL", "NLD", "Netherlands"], ["540", "NC", "NCL", "New Caledonia"], ["554", "NZ", "NZL", "New Zealand"],
    ["558", "NI", "NIC", "Nicaragua"], ["562", "NE", "NER", "Niger"], ["566", "NG", "NGA", "Nigeria"],
    ["578", "NO", "NOR", "Norway"], ["512", "OM", "OMN", "Oman"], ["586", "PK", "PAK", "Pakistan"],
    ["275", "PS", "PSE", "Palestine"], ["591", "PA", "PAN", "Panama"], ["598", "PG", "PNG", "Papua New Guinea"],
    ["600", "PY", "PRY", "Paraguay"], ["604", "PE", "PER", "Peru"], ["608", "PH", "PHL", "Philippines"],
    ["616", "PL", "POL", "Poland"], ["620", "PT", "PRT", "Portugal"], ["630", "PR", "PRI", "Puerto Rico"],
    ["634", "QA", "QAT", "Qatar"], ["642", "RO", "ROU", "Romania"], ["643", "RU", "RUS", "Russia"],
    ["646", "RW", "RWA", "Rwanda"], ["682", "SA", "SAU", "Saudi Arabia"], ["686", "SN", "SEN", "Senegal"],
    ["688", "RS", "SRB", "Serbia"], ["694", "SL", "SLE", "Sierra Leone"], ["702", "SG", "SGP", "Singapore"],
    ["703", "SK", "SVK", "Slovakia"], ["705", "SI", "SVN", "Slovenia"], ["90", "SB", "SLB", "Solomon Is."],
    ["706", "SO", "SOM", "Somalia"], ["710", "ZA", "ZAF", "South Africa"], ["728", "SS", "SSD", "S. Sudan"],
    ["724", "ES", "ESP", "Spain"], ["144", "LK", "LKA", "Sri Lanka"], ["729", "SD", "SDN", "Sudan"],
    ["740", "SR", "SUR", "Suriname"], ["752", "SE", "SWE", "Sweden"], ["756", "CH", "CHE", "Switzerland"],
    ["760", "SY", "SYR", "Syria"], ["158", "TW", "TWN", "Taiwan"], ["762", "TJ", "TJK", "Tajikistan"],
    ["834", "TZ", "TZA", "Tanzania"], ["764", "TH", "THA", "Thailand"], ["626", "TL", "TLS", "Timor-Leste"],
    ["768", "TG", "TGO", "Togo"], ["780", "TT", "TTO", "Trinidad and Tobago"], ["788", "TN", "TUN", "Tunisia"],
    ["792", "TR", "TUR", "Turkey"], ["795", "TM", "TKM", "Turkmenistan"], ["800", "UG", "UGA", "Uganda"],
    ["804", "UA", "UKR", "Ukraine"], ["784", "AE", "ARE", "United Arab Emirates"], ["826", "GB", "GBR", "United Kingdom"],
    ["840", "US", "USA", "United States"], ["858", "UY", "URY", "Uruguay"], ["860", "UZ", "UZB", "Uzbekistan"],
    ["862", "VE", "VEN", "Venezuela"], ["704", "VN", "VNM", "Vietnam"], ["732", "EH", "ESH", "W. Sahara"],
    ["887", "YE", "YEM", "Yemen"], ["894", "ZM", "ZMB", "Zambia"], ["716", "ZW", "ZWE", "Zimbabwe"]
  ];

  var COUNTRY_BY_NUM = {};
  var COUNTRY_BY_TOKEN = {};
  WORLD_COUNTRIES.forEach(function (c) {
    var obj = { num: c[0], iso2: c[1], iso3: c[2], name: c[3] };
    COUNTRY_BY_NUM[c[0]] = obj;
    COUNTRY_BY_TOKEN[c[1].toUpperCase()] = obj;
    COUNTRY_BY_TOKEN[c[2].toUpperCase()] = obj;
    COUNTRY_BY_TOKEN[c[3].toLowerCase()] = obj;
  });

  var COUNTRY_ALIASES = {
    "united states of america": "USA",
    "u.s.a.": "USA",
    "u.s.": "USA",
    "uk": "GBR",
    "great britain": "GBR",
    "england": "GBR",
    "brasil": "BRA",
    "espana": "ESP",
    "españa": "ESP",
    "korea, republic of": "KOR",
    "republic of korea": "KOR",
    "korea": "KOR",
    "russian federation": "RUS",
    "viet nam": "VNM",
    "czech republic": "CZE",
    "the netherlands": "NLD",
    "holland": "NLD",
    "türkiye": "TUR",
    "turkiye": "TUR",
    "uae": "ARE",
    "democratic republic of the congo": "COD",
    "dr congo": "COD",
    "drc": "COD",
    "ivory coast": "CIV",
    "côte d'ivoire": "CIV",
    "taiwan, province of china": "TWN",
    "iran, islamic republic of": "IRN",
    "venezuela, bolivarian republic of": "VEN",
    "bolivia, plurinational state of": "BOL",
    "tanzania, united republic of": "TZA",
    "syrian arab republic": "SYR",
    "lao people's democratic republic": "LAO",
    "moldova, republic of": "MDA"
  };

  function resolveCountry(input) {
    if (input === null || input === undefined) return null;
    var raw = String(input).trim();
    if (!raw) return null;
    var upper = raw.toUpperCase();
    if (COUNTRY_BY_TOKEN[upper]) return COUNTRY_BY_TOKEN[upper];
    var lower = raw.toLowerCase();
    if (COUNTRY_BY_TOKEN[lower]) return COUNTRY_BY_TOKEN[lower];
    if (COUNTRY_ALIASES[lower] && COUNTRY_BY_TOKEN[COUNTRY_ALIASES[lower]]) {
      return COUNTRY_BY_TOKEN[COUNTRY_ALIASES[lower]];
    }
    if (/^\d{1,3}$/.test(raw)) {
      var n = String(parseInt(raw, 10));
      if (COUNTRY_BY_NUM[n]) return COUNTRY_BY_NUM[n];
    }
    return null;
  }

  var THEMES = {
    publication_light: {
      isDark: false,
      bg: "#ffffff",
      ghostFill: "#f1f5f9",
      ghostStroke: "#cbd5e1",
      tetherStroke: "#64748b",
      anchorDot: "#475569",
      circleStroke: "#ffffff",
      hoverStroke: "#0f172a",
      text: "#0f172a",
      subtext: "#64748b",
      legendBg: "rgba(255, 255, 255, 0.90)",
      border: "#e2e8f0",
      cardBg: "#f8fafc"
    },
    warm_ivory: {
      isDark: false,
      bg: "#fcfbf7",
      ghostFill: "#f3efe6",
      ghostStroke: "#d6d0c4",
      tetherStroke: "#78716c",
      anchorDot: "#57534e",
      circleStroke: "#fcfbf7",
      hoverStroke: "#1c1917",
      text: "#1c1917",
      subtext: "#78716c",
      legendBg: "rgba(252, 251, 247, 0.92)",
      border: "#e7e5e4",
      cardBg: "#f5f5f4"
    },
    slate_dark: {
      isDark: true,
      bg: "#0b1120",
      ghostFill: "#162033",
      ghostStroke: "#334155",
      tetherStroke: "#94a3b8",
      anchorDot: "#cbd5e1",
      circleStroke: "#0b1120",
      hoverStroke: "#f8fafc",
      text: "#f8fafc",
      subtext: "#94a3b8",
      legendBg: "rgba(15, 23, 42, 0.88)",
      border: "#334155",
      cardBg: "#1e293b"
    }
  };

  var COLOR_SCALES = {
    viridis_teal: ["#d9f0e6", "#9ad9c5", "#4bb8a9", "#1d8a8e", "#114b5f"],
    google_blue: ["#dbeafe", "#93c5fd", "#3b82f6", "#1d4ed8", "#1e3a8a"],
    amber_crimson: ["#fef3c7", "#fcd34d", "#f97316", "#dc2626", "#7f1d1d"],
    emerald_forest: ["#dcfce7", "#86efac", "#22c55e", "#15803d", "#14532d"],
    diverging_rd_bu: ["#2563eb", "#93c5fd", "#e2e8f0", "#fca5a5", "#dc2626"],
    categorical_google: ["#1a73e8", "#0d9488", "#f59e0b", "#e11d48", "#7c3aed", "#0284c7", "#16a34a", "#64748b"]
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

  function contrastTextColor(hex) {
    if (!hex || typeof hex !== "string") return "#0f172a";
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
    if (!m) {
      var rgbM = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(hex);
      if (!rgbM) return "#0f172a";
      var lumR = (0.299 * Number(rgbM[1]) + 0.587 * Number(rgbM[2]) + 0.114 * Number(rgbM[3])) / 255;
      return lumR > 0.56 ? "#0f172a" : "#ffffff";
    }
    var r = parseInt(m[1], 16);
    var g = parseInt(m[2], 16);
    var b = parseInt(m[3], 16);
    var lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.56 ? "#0f172a" : "#ffffff";
  }

  function inferValueFormat(fieldObj, requestedFmt) {
    if (requestedFmt && requestedFmt !== "auto") return requestedFmt;
    if (!fieldObj) return "compact_number";
    var vf = (fieldObj.value_format || "").toLowerCase();
    var nm = ((fieldObj.name || "") + " " + (fieldObj.label || "")).toLowerCase();
    if (vf.indexOf("$") !== -1 || vf.indexOf("usd") !== -1 || /price|revenue|sales|spend|cost|margin|arr|mrr|amount/.test(nm)) {
      return "compact_currency";
    }
    if (vf.indexOf("%") !== -1 || /pct|percent|rate|ratio|margin_pct|share/.test(nm)) {
      return "percent";
    }
    return "compact_number";
  }

  function formatValue(val, fmt) {
    if (val === null || val === undefined || !isFinite(val)) return "—";
    if (fmt === "percent") {
      var pVal = Math.abs(val) <= 1.05 ? val * 100 : val;
      return pVal.toFixed(1) + "%";
    }
    var abs = Math.abs(val);
    var prefix = fmt === "compact_currency" ? "$" : "";
    if (abs >= 1e9) return prefix + (val / 1e9).toFixed(2) + "B";
    if (abs >= 1e6) return prefix + (val / 1e6).toFixed(2) + "M";
    if (abs >= 1e3) return prefix + (val / 1e3).toFixed(1) + "K";
    if (abs === 0) return prefix + "0";
    if (abs < 10) return prefix + val.toFixed(2);
    if (fmt === "compact_currency" && abs < 1000) return prefix + val.toFixed(2);
    return prefix + Math.round(val).toLocaleString();
  }

  function shortLabel(fld) {
    if (!fld) return "";
    return fld.label_short || fld.label || fld.name || "";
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
    if (!row || !fieldName || !row[fieldName]) return { value: null, rendered: null, links: [] };
    var cell = row[fieldName];
    if (typeof cell === "number" || typeof cell === "string") {
      return { value: cell, rendered: String(cell), links: [] };
    }
    if (cell && typeof cell === "object" && ("value" in cell)) {
      return {
        value: cell.value,
        rendered: cell.rendered || null,
        links: Array.isArray(cell.links) ? cell.links : []
      };
    }
    return { value: null, rendered: null, links: [] };
  }

  function collectRowLinks(row, fields) {
    var seen = {};
    var out = [];
    function push(arr) {
      if (!Array.isArray(arr)) return;
      for (var i = 0; i < arr.length; i++) {
        var lnk = arr[i];
        var key = (lnk.url || "") + "|" + (lnk.label || "");
        if (!seen[key]) {
          seen[key] = true;
          out.push(lnk);
        }
      }
    }
    var dims = (fields.dimensions && fields.dimensions.length) ? fields.dimensions : (fields.dimension_like || []);
    var meas = (fields.measures && fields.measures.length) ? fields.measures : (fields.measure_like || []);
    dims.forEach(function (d) { if (row[d.name]) push(row[d.name].links); });
    meas.forEach(function (m) { if (row[m.name]) push(row[m.name].links); });
    return out;
  }

  var _topoCache = {};
  function fetchTopoJSON(url, topojsonLib, callback) {
    if (_topoCache[url]) {
      callback(_topoCache[url]);
      return;
    }
    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (topo) {
        var objKey = topo.objects.states ? "states" : (topo.objects.countries ? "countries" : Object.keys(topo.objects)[0]);
        var geo = topojsonLib.feature(topo, topo.objects[objKey]);
        _topoCache[url] = geo;
        callback(geo);
      })
      .catch(function (err) {
        console.error("TopoJSON load failed:", url, err);
        callback(null, err);
      });
  }

  function ensureDependencies(callback) {
    var hasD3 = window.d3 && typeof window.d3.forceSimulation === "function" && typeof window.d3.geoPath === "function";
    var hasTopo = window.topojson && typeof window.topojson.feature === "function";
    if (hasD3 && hasTopo) {
      callback(window.d3, window.topojson);
      return;
    }
    var pending = 0;
    var failed = false;
    function step(ok) {
      if (!ok) failed = true;
      pending--;
      if (pending <= 0) {
        if (failed || !window.d3 || !window.topojson) {
          callback(null, null);
        } else {
          callback(window.d3, window.topojson);
        }
      }
    }
    if (!hasD3) {
      pending++;
      var s1 = document.createElement("script");
      s1.src = "https://d3js.org/d3.v7.min.js";
      s1.onload = function () { step(true); };
      s1.onerror = function () { step(false); };
      document.head.appendChild(s1);
    }
    if (!hasTopo) {
      pending++;
      var s2 = document.createElement("script");
      s2.src = "https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js";
      s2.onload = function () { step(true); };
      s2.onerror = function () { step(false); };
      document.head.appendChild(s2);
    }
  }

  looker.plugins.visualizations.add({
    id: "dorling_proportional_cartogram",
    label: "Dorling Proportional-Circle Geographic Cartogram",
    options: {
      // ================================================================
      // TAB 1: DISPLAY (Geometry mode, scope, dynamic field roles, legend)
      // ================================================================
      displayMode: {
        type: "string",
        label: "Cartogram Mode",
        display: "select",
        values: [
          { "Dorling Packed Circles": "dorling_circles" },
          { "Dorling + Centroid Tethers": "dorling_tethered" },
          { "Demers Packed Squares": "demers_squares" },
          { "Unpacked Geo Centroids": "centroid_bubbles" }
        ],
        default: "dorling_circles",
        section: "Display",
        order: 1
      },
      geoScope: {
        type: "string",
        label: "Geographic Scope",
        display: "select",
        values: [
          { "Auto-Detect (US States or World)": "auto" },
          { "US States (Albers USA)": "us_states" },
          { "World Countries (Natural Earth)": "world_countries" }
        ],
        default: "auto",
        section: "Display",
        order: 2
      },
      geoDimOverride: {
        type: "string",
        label: "Geography Dimension (State / Country)",
        display: "select",
        values: [{ "Auto (run query to populate)": "" }],
        default: "",
        section: "Display",
        order: 3
      },
      sizeMeasureOverride: {
        type: "string",
        label: "Circle Area Measure (Size)",
        display: "select",
        values: [{ "Auto (run query to populate)": "" }],
        default: "",
        section: "Display",
        order: 4
      },
      colorMeasureOverride: {
        type: "string",
        label: "Fill Color Measure (Optional)",
        display: "select",
        values: [{ "Auto (2nd Measure or Size)": "" }],
        default: "",
        section: "Display",
        order: 5
      },
      groupDimOverride: {
        type: "string",
        label: "Category Color Group (Optional)",
        display: "select",
        values: [{ "None (Use Color Measure)": "" }],
        default: "",
        section: "Display",
        order: 6
      },
      showBasemapGhost: {
        type: "boolean",
        label: "Show Ghost Geographic Outlines",
        default: true,
        section: "Display",
        order: 7
      },
      showDisplacementTethers: {
        type: "boolean",
        label: "Show Centroid Displacement Tethers",
        default: true,
        section: "Display",
        order: 8
      },
      labelMode: {
        type: "string",
        label: "In-Circle Labels",
        display: "select",
        values: [
          { "Auto-Fit Codes & Values": "auto_fit" },
          { "Region Codes Only": "codes_only" },
          { "Codes + Compact Values": "codes_and_values" },
          { "None (Tooltip Only)": "none" }
        ],
        default: "auto_fit",
        section: "Display",
        order: 9
      },
      showLegend: {
        type: "boolean",
        label: "Show Size & Color Key",
        default: true,
        section: "Display",
        order: 10
      },
      hudMode: {
        type: "string",
        label: "Summary Strip (Chart-First Default Hidden)",
        display: "select",
        values: [
          { "Hidden (90%+ Pure Cartogram Canvas)": "hidden" },
          { "Compact Inline Footer": "compact" }
        ],
        default: "hidden",
        section: "Display",
        order: 11
      },

      // ================================================================
      // TAB 2: STYLE (Theme, palette, packing geometry & typography)
      // ================================================================
      colorTheme: {
        type: "string",
        label: "Canvas Theme",
        display: "select",
        values: [
          { "Publication Light": "publication_light" },
          { "Warm Ivory Paper": "warm_ivory" },
          { "Slate Dark": "slate_dark" }
        ],
        default: "publication_light",
        section: "Style",
        order: 1
      },
      colorScale: {
        type: "string",
        label: "Color Ramp / Palette",
        display: "select",
        values: [
          { "Viridis Teal": "viridis_teal" },
          { "Google Blue": "google_blue" },
          { "Amber to Crimson": "amber_crimson" },
          { "Emerald Forest": "emerald_forest" },
          { "Diverging Blue-Red": "diverging_rd_bu" },
          { "Categorical Google": "categorical_google" }
        ],
        default: "viridis_teal",
        section: "Style",
        order: 2
      },
      scaleMode: {
        type: "string",
        label: "Color Scaling Method",
        display: "select",
        values: [
          { "Quantile Buckets": "quantile" },
          { "Continuous Linear": "continuous" },
          { "Square-Root Ramp": "sqrt" }
        ],
        default: "quantile",
        section: "Style",
        order: 3
      },
      circleScale: {
        type: "number",
        label: "Circle Area Scale Multiplier",
        default: 1.0,
        min: 0.6,
        max: 1.6,
        step: 0.1,
        section: "Style",
        order: 4
      },
      circlePadding: {
        type: "number",
        label: "Collision Gap Padding (px)",
        default: 2,
        min: 0,
        max: 6,
        step: 0.5,
        section: "Style",
        order: 5
      },
      circleOpacity: {
        type: "number",
        label: "Fill Opacity (0.3 - 1.0)",
        default: 0.90,
        min: 0.3,
        max: 1.0,
        step: 0.05,
        section: "Style",
        order: 6
      },
      sizeValueFormat: {
        type: "string",
        label: "Area Measure Format",
        display: "select",
        values: [
          { "Auto Detect": "auto" },
          { "Compact Currency ($)": "compact_currency" },
          { "Compact Number": "compact_number" },
          { "Percentage (%)": "percent" }
        ],
        default: "auto",
        section: "Style",
        order: 7
      },
      colorValueFormat: {
        type: "string",
        label: "Color Measure Format",
        display: "select",
        values: [
          { "Auto Detect": "auto" },
          { "Compact Currency ($)": "compact_currency" },
          { "Compact Number": "compact_number" },
          { "Percentage (%)": "percent" }
        ],
        default: "auto",
        section: "Style",
        order: 8
      },
      fontScale: {
        type: "string",
        label: "Typography Scale",
        display: "select",
        values: [
          { "Compact": "compact" },
          { "Standard": "standard" },
          { "Large": "large" }
        ],
        default: "standard",
        section: "Style",
        order: 9
      },
      customChartTitle: {
        type: "string",
        label: "Optional Minimal Caption (Top-Left)",
        default: "",
        section: "Style",
        order: 10
      }
    },

    _registerDynamicFieldOptions: function (queryResponse) {
      var self = this;
      if (!queryResponse || !queryResponse.fields || typeof self.trigger !== "function") return;
      var f = queryResponse.fields;
      var dims = (f.dimensions && f.dimensions.length) ? f.dimensions : (f.dimension_like || []);
      var meas = (f.measures && f.measures.length) ? f.measures : (f.measure_like || []);
      if (!meas.length && f.table_calculations && f.table_calculations.length) meas = f.table_calculations;

      var signature = dims.map(function (d) { return d.name; }).join("|") + "::" +
        meas.map(function (m) { return m.name; }).join("|");
      if (self._dynamicFieldSignature === signature) return;
      self._dynamicFieldSignature = signature;

      if (!self._baseOptions) self._baseOptions = self.options || {};
      var newOptions = {};
      Object.keys(self._baseOptions).forEach(function (k) {
        newOptions[k] = Object.assign({}, self._baseOptions[k]);
      });

      function fieldLabel(fld) { return fld.label || fld.label_short || fld.name; }

      var ROLE_SPECS = {
        geoDimOverride: { role: "dimension", defaultIdx: 0, noneLabel: null },
        groupDimOverride: { role: "dimension", defaultIdx: -1, noneLabel: "None (Use Color Measure)" },
        sizeMeasureOverride: { role: "measure", defaultIdx: 0, noneLabel: null },
        colorMeasureOverride: { role: "measure", defaultIdx: meas.length > 1 ? 1 : 0, noneLabel: "Auto (2nd Measure or Size)" }
      };

      Object.keys(ROLE_SPECS).forEach(function (key) {
        var spec = ROLE_SPECS[key];
        if (!newOptions[key]) return;
        var list = spec.role === "measure" ? meas : dims;
        var autoField = spec.defaultIdx >= 0 ? list[spec.defaultIdx] : null;
        var autoLabel = spec.noneLabel && !autoField
          ? spec.noneLabel
          : (autoField ? ("Auto \u2192 " + fieldLabel(autoField)) : (spec.noneLabel || "Auto"));

        var values = [];
        var autoEntry = {};
        autoEntry[autoLabel] = "";
        values.push(autoEntry);

        var seen = {};
        list.forEach(function (fld) {
          var lbl = fieldLabel(fld);
          if (seen[lbl]) lbl = lbl + " (" + fld.name + ")";
          seen[lbl] = true;
          var entry = {};
          entry[lbl] = fld.name;
          values.push(entry);
        });

        newOptions[key].type = "string";
        newOptions[key].display = "select";
        newOptions[key].values = values;
        newOptions[key].default = "";
      });

      try {
        self.trigger("registerOptions", newOptions);
      } catch (e) {
        console.warn("registerOptions unavailable:", e);
      }
    },

    create: function (element, config) {
      var self = this;
      // Never set element.style.width/height to "100%" — Looker manages explicit pixel dimensions
      element.style.boxSizing = "border-box";
      element.style.padding = "0";
      element.style.overflow = "hidden";
      element.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, Helvetica, Arial, sans-serif";
      element.innerHTML = "";

      var root = document.createElement("div");
      root.className = "dpc-root";
      root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;position:relative;overflow:hidden;box-sizing:border-box;";
      element.appendChild(root);

      var canvasWrap = document.createElement("div");
      canvasWrap.className = "dpc-canvas-wrap";
      canvasWrap.style.cssText = "flex:1 1 0;min-height:0;min-width:0;position:relative;overflow:hidden;";
      root.appendChild(canvasWrap);

      var footerEl = document.createElement("div");
      footerEl.className = "dpc-footer";
      footerEl.style.cssText = "flex:0 0 auto;display:none;";
      root.appendChild(footerEl);

      var tooltip = document.createElement("div");
      tooltip.className = "dpc-tooltip";
      tooltip.style.cssText = "position:fixed;pointer-events:none;opacity:0;z-index:9999;transition:opacity 0.1s ease;" +
        "border-radius:8px;padding:9px 11px;font-size:12px;line-height:1.42;max-width:290px;" +
        "box-shadow:0 10px 26px rgba(15,23,42,0.18);";
      document.body.appendChild(tooltip);

      self._root = root;
      self._canvasWrap = canvasWrap;
      self._footerEl = footerEl;
      self._tooltip = tooltip;
      self._renderSeq = 0;

      self._lastSize = { w: 0, h: 0 };
      if (typeof ResizeObserver !== "undefined") {
        self._ro = new ResizeObserver(function () {
          var w = element.clientWidth;
          var h = element.clientHeight;
          if (Math.abs(w - self._lastSize.w) < 4 && Math.abs(h - self._lastSize.h) < 4) return;
          if (self._resizeTimer) clearTimeout(self._resizeTimer);
          self._resizeTimer = setTimeout(function () {
            if (self._lastData && self._lastConfig && self._lastQueryResponse) {
              self.updateAsync(self._lastData, element, self._lastConfig, self._lastQueryResponse, self._lastDetails, function () {});
            }
          }, 80);
        });
        self._ro.observe(element);
      }
    },

    updateAsync: function (data, element, config, queryResponse, details, done) {
      var self = this;
      var finishCalled = false;
      function finish() {
        if (!finishCalled) {
          finishCalled = true;
          if (typeof done === "function") done();
        }
      }

      self._registerDynamicFieldOptions(queryResponse);
      self._lastData = data;
      self._lastConfig = config;
      self._lastQueryResponse = queryResponse;
      self._lastDetails = details;
      self._lastSize = { w: element.clientWidth, h: element.clientHeight };

      if (self.clearErrors) try { self.clearErrors(); } catch (e) {}

      var themeKey = (config && config.colorTheme) || "publication_light";
      var theme = THEMES[themeKey] || THEMES.publication_light;
      self._root.style.background = theme.bg;
      self._root.style.color = theme.text;
      self._tooltip.style.background = theme.isDark ? "rgba(15,23,42,0.96)" : "rgba(255,255,255,0.97)";
      self._tooltip.style.color = theme.text;
      self._tooltip.style.border = "1px solid " + theme.border;

      var wrap = self._canvasWrap;
      var footerEl = self._footerEl;
      wrap.innerHTML = "";
      footerEl.innerHTML = "";
      footerEl.style.display = "none";
      self._tooltip.style.opacity = "0";

      if (!data || !data.length || !queryResponse || !queryResponse.fields) {
        wrap.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:' +
          theme.subtext + ';font-size:13px;">Run a query with a State/Country dimension and a numeric measure.</div>';
        finish();
        return;
      }

      var f = queryResponse.fields;
      var dims = (f.dimensions && f.dimensions.length) ? f.dimensions : (f.dimension_like || []);
      var meas = (f.measures && f.measures.length) ? f.measures : (f.measure_like || []);
      if (!meas.length && f.table_calculations && f.table_calculations.length) meas = f.table_calculations;

      var geoField = resolveField(dims, config.geoDimOverride, 0);
      var groupField = config.groupDimOverride ? resolveField(dims, config.groupDimOverride, -1) : null;
      var sizeField = resolveField(meas, config.sizeMeasureOverride, 0);
      var colorField = resolveField(meas, config.colorMeasureOverride, meas.length > 1 ? 1 : 0);

      if (!geoField || !sizeField) {
        if (self.addError) {
          try {
            self.addError({
              title: "Missing Required Fields",
              message: "Dorling Cartogram requires at least 1 Geographic dimension (State/Country) and 1 numeric measure."
            });
          } catch (e) {}
        }
        wrap.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:' +
          theme.subtext + ';font-size:13px;">Select 1 geographic dimension (State or Country) and 1 numeric measure.</div>';
        finish();
        return;
      }

      // Detect scope ('us_states' vs 'world_countries')
      var requestedScope = config.geoScope || "auto";
      var usHits = 0;
      var worldHits = 0;
      if (requestedScope === "auto") {
        data.forEach(function (row) {
          var v = extractCell(row, geoField.name).value;
          if (resolveUSState(v)) usHits++;
          if (resolveCountry(v)) worldHits++;
        });
      }
      var scope = requestedScope === "auto" ? (usHits >= worldHits ? "us_states" : "world_countries") : requestedScope;

      // Aggregate rows by resolved geographic key
      var aggMap = {};
      var extraFields = meas.filter(function (m) {
        return m.name !== sizeField.name && (!colorField || m.name !== colorField.name);
      }).slice(0, 3);

      data.forEach(function (row) {
        var geoCell = extractCell(row, geoField.name);
        var rawGeo = geoCell.value;
        var resolved = scope === "us_states" ? resolveUSState(rawGeo) : resolveCountry(rawGeo);
        if (!resolved) return;

        var key = scope === "us_states" ? resolved.fips : resolved.num;
        var sizeCell = extractCell(row, sizeField.name);
        var sizeNum = (sizeCell.value !== null && sizeCell.value !== undefined && sizeCell.value !== "") ? Number(sizeCell.value) : null;
        if (sizeNum === null || !isFinite(sizeNum) || sizeNum < 0) return;

        var colorNum = sizeNum;
        if (colorField) {
          var cCell = extractCell(row, colorField.name);
          var cn = (cCell.value !== null && cCell.value !== undefined && cCell.value !== "") ? Number(cCell.value) : null;
          colorNum = (cn !== null && isFinite(cn)) ? cn : null;
        }

        var grpVal = groupField ? extractCell(row, groupField.name).value : null;
        var links = collectRowLinks(row, f);

        if (!aggMap[key]) {
          aggMap[key] = {
            key: key,
            code: scope === "us_states" ? resolved.code : resolved.iso3,
            name: resolved.name,
            rawName: String(rawGeo || resolved.name),
            sizeVal: 0,
            colorSum: 0,
            colorCount: 0,
            group: grpVal !== null && grpVal !== undefined ? String(grpVal) : null,
            links: links,
            extras: {}
          };
        }
        var rec = aggMap[key];
        rec.sizeVal += sizeNum;
        if (colorNum !== null) {
          rec.colorSum += colorNum;
          rec.colorCount += 1;
        }
        if (links && links.length && !rec.links.length) rec.links = links;
        extraFields.forEach(function (ef) {
          var ec = extractCell(row, ef.name);
          var ev = (ec.value !== null && ec.value !== undefined && ec.value !== "") ? Number(ec.value) : null;
          if (ev !== null && isFinite(ev)) {
            if (!rec.extras[ef.name]) rec.extras[ef.name] = { label: shortLabel(ef), field: ef, sum: 0 };
            rec.extras[ef.name].sum += ev;
          }
        });
      });

      var records = Object.keys(aggMap).map(function (k) {
        var r = aggMap[k];
        r.colorVal = r.colorCount > 0 ? (r.colorSum / r.colorCount) : r.sizeVal;
        return r;
      });

      if (!records.length) {
        if (self.addError) {
          try {
            self.addError({
              title: "No Matching Geographic Entities",
              message: "None of the dimension values matched recognized " + (scope === "us_states" ? "US States" : "Countries") + "."
            });
          } catch (e) {}
        }
        wrap.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:' +
          theme.subtext + ';font-size:13px;">No matching ' + (scope === "us_states" ? "US States" : "Countries") + ' found in dimension.</div>';
        finish();
        return;
      }

      var mySeq = ++self._renderSeq;

      ensureDependencies(function (d3, topojsonLib) {
        if (mySeq !== self._renderSeq) { finish(); return; }
        if (!d3 || !topojsonLib) {
          wrap.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:' +
            theme.subtext + ';font-size:13px;">Failed to load D3.js / TopoJSON dependencies.</div>';
          finish();
          return;
        }

        var topoUrl = scope === "us_states" ? US_TOPOJSON_URL : WORLD_TOPOJSON_URL;
        fetchTopoJSON(topoUrl, topojsonLib, function (geojson, err) {
          if (mySeq !== self._renderSeq) { finish(); return; }
          if (!geojson || !geojson.features) {
            wrap.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:' +
              theme.subtext + ';font-size:13px;">Failed to load geographic boundaries (' + escapeHtml(err ? err.message : "network error") + ').</div>';
            finish();
            return;
          }

          renderCartogram(d3, geojson);
          finish();
        });
      });

      function renderCartogram(d3, geojson) {
        var W = Math.max(280, wrap.clientWidth || element.clientWidth || 680);
        var H = Math.max(200, wrap.clientHeight || element.clientHeight || 420);

        var fontScaleMap = { compact: 10.5, standard: 12, large: 13.5 };
        var baseFs = fontScaleMap[config.fontScale || "standard"] || 12;

        // Optional compact footer HUD (hidden by default for chart-first 90%+ viewport ownership)
        if (config.hudMode === "compact") {
          var totalSize = d3.sum(records, function (d) { return d.sizeVal; });
          var topRec = d3.greatest(records, function (d) { return d.sizeVal; });
          var sizeFmt0 = inferValueFormat(sizeField, config.sizeValueFormat);
          footerEl.style.display = "flex";
          footerEl.style.cssText = "flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;" +
            "padding:6px 14px;border-top:1px solid " + theme.border + ";background:" + theme.cardBg + ";font-size:" + Math.max(10.5, baseFs - 1) + "px;color:" + theme.subtext + ";";
          footerEl.innerHTML =
            '<span><strong style="color:' + theme.text + ';">' + records.length + '</strong> ' + (scope === "us_states" ? "states/DC" : "countries") + '</span>' +
            '<span>Total ' + escapeHtml(shortLabel(sizeField)) + ': <strong style="color:' + theme.text + ';">' + escapeHtml(formatValue(totalSize, sizeFmt0)) + '</strong></span>' +
            (topRec ? '<span>Leader: <strong style="color:' + theme.text + ';">' + escapeHtml(topRec.name) + '</strong> (' + escapeHtml(formatValue(topRec.sizeVal, sizeFmt0)) + ')</span>' : '');
          H = Math.max(180, wrap.clientHeight || (H - 32));
        }

        // Filter geometry features cleanly for projection framing
        var features = geojson.features.filter(function (feat) {
          var fid = String(feat.id || "");
          if (scope === "us_states") {
            var padded = fid.length === 1 ? "0" + fid : fid;
            return !!US_STATES[padded];
          }
          var numId = String(parseInt(fid, 10));
          // Exclude Antarctica unless explicitly queried
          if (numId === "10" && !aggMap["10"]) return false;
          return true;
        });

        var filteredGeo = { type: "FeatureCollection", features: features };
        var hasCaption = config.customChartTitle && String(config.customChartTitle).trim().length > 0;
        var padTop = hasCaption ? 34 : 14;
        var padBottom = config.showLegend !== false ? 52 : 16;
        var padSide = 22;

        var projection = scope === "us_states"
          ? d3.geoAlbersUsa().fitExtent([[padSide, padTop], [W - padSide, H - padBottom]], filteredGeo)
          : d3.geoNaturalEarth1().fitExtent([[padSide, padTop], [W - padSide, H - padBottom]], filteredGeo);
        var pathGen = d3.geoPath().projection(projection);

        // Build centroid lookup
        var centroidByKey = {};
        features.forEach(function (feat) {
          var c = pathGen.centroid(feat);
          if (!c || !isFinite(c[0]) || !isFinite(c[1])) return;
          var fid = String(feat.id || "");
          var k = scope === "us_states" ? (fid.length === 1 ? "0" + fid : fid) : String(parseInt(fid, 10));
          centroidByKey[k] = c;
        });

        var nodes = [];
        records.forEach(function (rec) {
          var c = centroidByKey[rec.key];
          if (!c) return;
          nodes.push(Object.assign({}, rec, {
            geoX: c[0],
            geoY: c[1],
            x: c[0],
            y: c[1]
          }));
        });

        if (!nodes.length) {
          wrap.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:' +
            theme.subtext + ';font-size:13px;">Could not project geographic centroids for queried entities.</div>';
          return;
        }

        // Compute true area-proportional radii (r ~ sqrt(value))
        var maxSizeVal = d3.max(nodes, function (d) { return d.sizeVal; }) || 1;
        var scaleMult = Math.max(0.5, Math.min(1.8, Number(config.circleScale) || 1.0));
        var mapDim = Math.min(W - padSide * 2, H - padTop - padBottom);
        // Auto-calibrate maxR so total packed circle area stays balanced (~34% of map frame)
        var sumSqrtRatio = d3.sum(nodes, function (d) { return Math.max(0, d.sizeVal) / maxSizeVal; }) || 1;
        var targetTotalArea = (W - padSide * 2) * (H - padTop - padBottom) * 0.34 * scaleMult;
        var autoMaxR = Math.sqrt(targetTotalArea / (Math.PI * sumSqrtRatio));
        var maxR = Math.max(18, Math.min(mapDim * 0.145 * scaleMult, autoMaxR));
        var minR = Math.max(4, Math.min(8, maxR * 0.12));
        var padding = Math.max(0, Math.min(8, config.circlePadding !== undefined ? Number(config.circlePadding) : 2));

        nodes.forEach(function (d) {
          var ratio = Math.max(0, d.sizeVal) / maxSizeVal;
          d.r = Math.max(minR, Math.sqrt(ratio) * maxR);
        });

        var displayMode = config.displayMode || "dorling_circles";
        var minX = padSide;
        var maxX = W - padSide;
        var minY = padTop;
        var maxY = H - padBottom;

        function clampNodes() {
          for (var i = 0; i < nodes.length; i++) {
            var nd = nodes[i];
            if (nd.x - nd.r < minX) nd.x = minX + nd.r;
            if (nd.x + nd.r > maxX) nd.x = maxX - nd.r;
            if (nd.y - nd.r < minY) nd.y = minY + nd.r;
            if (nd.y + nd.r > maxY) nd.y = maxY - nd.r;
          }
        }

        if (displayMode === "centroid_bubbles") {
          // Unpacked geographic centroids: draw largest underneath
          nodes.sort(function (a, b) { return b.r - a.r; });
        } else if (displayMode === "demers_squares") {
          // Demers proportional squares: area = (2r)^2 = 4 r^2, half-side = r * 0.886 (matches circle area pi*r^2)
          nodes.forEach(function (d) {
            d.halfSide = Math.max(minR * 0.9, d.r * 0.8862);
            d.r = d.halfSide; // used for clamping
          });
          // Deterministic spring-anchor + AABB square collision solver
          for (var iter = 0; iter < 240; iter++) {
            var alpha = 1 - iter / 260;
            for (var i = 0; i < nodes.length; i++) {
              var a = nodes[i];
              a.x += (a.geoX - a.x) * 0.085 * alpha;
              a.y += (a.geoY - a.y) * 0.085 * alpha;
            }
            for (var p = 0; p < 3; p++) {
              for (var i2 = 0; i2 < nodes.length; i2++) {
                for (var j = i2 + 1; j < nodes.length; j++) {
                  var n1 = nodes[i2];
                  var n2 = nodes[j];
                  var reqX = n1.halfSide + n2.halfSide + padding;
                  var reqY = n1.halfSide + n2.halfSide + padding;
                  var dx = n2.x - n1.x;
                  var dy = n2.y - n1.y;
                  var ox = reqX - Math.abs(dx);
                  var oy = reqY - Math.abs(dy);
                  if (ox > 0 && oy > 0) {
                    if (ox < oy) {
                      var sx = (dx >= 0 ? 1 : -1) * ox * 0.5;
                      n1.x -= sx; n2.x += sx;
                    } else {
                      var sy = (dy >= 0 ? 1 : -1) * oy * 0.5;
                      n1.y -= sy; n2.y += sy;
                    }
                  }
                }
              }
              clampNodes();
            }
          }
        } else {
          // Classic Dorling circular force-packing (deterministic synchronous ticks for instant + server PNG parity)
          var sim = d3.forceSimulation(nodes)
            .stop()
            .force("x", d3.forceX(function (d) { return d.geoX; }).strength(0.32))
            .force("y", d3.forceY(function (d) { return d.geoY; }).strength(0.32))
            .force("collide", d3.forceCollide(function (d) { return d.r + padding; }).strength(0.95).iterations(4));

          for (var t = 0; t < 220; t++) {
            sim.tick();
            clampNodes();
          }
          // Final pure-collision settle to eliminate residual overlaps after clamping
          sim.force("x", null).force("y", null);
          for (var t2 = 0; t2 < 25; t2++) {
            sim.tick();
            clampNodes();
          }
        }

        // Color scale construction
        var colorScaleKey = config.colorScale || "viridis_teal";
        var rampColors = COLOR_SCALES[colorScaleKey] || COLOR_SCALES.viridis_teal;
        var useCategorical = Boolean(groupField) || colorScaleKey === "categorical_google";
        var colorFn;
        var legendBuckets = [];

        if (groupField) {
          var groups = Array.from(new Set(nodes.map(function (d) { return d.group || "Other"; })));
          var catScale = d3.scaleOrdinal().domain(groups).range(COLOR_SCALES.categorical_google);
          colorFn = function (d) { return catScale(d.group || "Other"); };
          legendBuckets = groups.slice(0, 6).map(function (g) { return { label: g, color: catScale(g) }; });
        } else {
          var colorVals = nodes.map(function (d) { return d.colorVal; }).filter(function (v) { return isFinite(v); }).sort(d3.ascending);
          var cMin = colorVals.length ? colorVals[0] : 0;
          var cMax = colorVals.length ? colorVals[colorVals.length - 1] : 1;
          if (cMin === cMax) cMax = cMin + 1;

          var scaleMode = config.scaleMode || "quantile";
          if (scaleMode === "quantile" && !useCategorical) {
            var qScale = d3.scaleQuantile().domain(colorVals).range(rampColors);
            colorFn = function (d) { return qScale(d.colorVal); };
            var qs = qScale.quantiles();
            var edges = [cMin].concat(qs).concat([cMax]);
            for (var bi = 0; bi < rampColors.length; bi++) {
              legendBuckets.push({
                color: rampColors[bi],
                min: edges[bi],
                max: edges[bi + 1]
              });
            }
          } else {
            var interpColors = rampColors;
            var linScale = scaleMode === "sqrt"
              ? d3.scaleSqrt().domain(d3.range(interpColors.length).map(function (i) {
                  return cMin + (cMax - cMin) * (i / (interpColors.length - 1));
                })).range(interpColors).clamp(true)
              : d3.scaleLinear().domain(d3.range(interpColors.length).map(function (i) {
                  return cMin + (cMax - cMin) * (i / (interpColors.length - 1));
                })).range(interpColors).clamp(true);
            colorFn = function (d) { return linScale(d.colorVal); };
            legendBuckets = interpColors.map(function (c, i) {
              return {
                color: c,
                min: cMin + (cMax - cMin) * (i / interpColors.length),
                max: cMin + (cMax - cMin) * ((i + 1) / interpColors.length)
              };
            });
          }
        }

        // Build SVG
        var svg = d3.select(wrap)
          .append("svg")
          .attr("width", W)
          .attr("height", H)
          .attr("viewBox", "0 0 " + W + " " + H)
          .style("display", "block");

        // Optional minimal caption
        if (hasCaption) {
          svg.append("text")
            .attr("x", 16)
            .attr("y", 22)
            .attr("fill", theme.text)
            .attr("font-size", (baseFs + 2) + "px")
            .attr("font-weight", "700")
            .text(String(config.customChartTitle).trim());
        }

        // Layer 1: Faint ghost geography outlines
        if (config.showBasemapGhost !== false) {
          svg.append("g")
            .attr("class", "dpc-ghost-map")
            .attr("pointer-events", "none")
            .selectAll("path")
            .data(features)
            .join("path")
            .attr("d", pathGen)
            .attr("fill", theme.ghostFill)
            .attr("fill-opacity", theme.isDark ? 0.45 : 0.72)
            .attr("stroke", theme.ghostStroke)
            .attr("stroke-width", 0.75)
            .attr("stroke-linejoin", "round");
        }

        // Layer 2: Centroid displacement tethers
        var showTethers = displayMode !== "centroid_bubbles" &&
          (displayMode === "dorling_tethered" || config.showDisplacementTethers !== false);
        var tetherLayer = svg.append("g").attr("class", "dpc-tethers").attr("pointer-events", "none");
        if (showTethers) {
          var tetherOpacity = displayMode === "dorling_tethered" ? 0.65 : 0.34;
          var tetherThresh = displayMode === "dorling_tethered" ? 5 : 10;
          nodes.forEach(function (d) {
            var dist = Math.hypot(d.x - d.geoX, d.y - d.geoY);
            if (dist < tetherThresh) return;
            tetherLayer.append("line")
              .attr("x1", d.geoX).attr("y1", d.geoY)
              .attr("x2", d.x).attr("y2", d.y)
              .attr("stroke", theme.tetherStroke)
              .attr("stroke-width", displayMode === "dorling_tethered" ? 1.25 : 0.9)
              .attr("stroke-opacity", tetherOpacity)
              .attr("stroke-dasharray", displayMode === "dorling_tethered" ? "2,2" : "none");
            if (displayMode === "dorling_tethered") {
              tetherLayer.append("circle")
                .attr("cx", d.geoX).attr("cy", d.geoY)
                .attr("r", 2.2)
                .attr("fill", theme.anchorDot)
                .attr("fill-opacity", 0.75);
            }
          });
        }

        // Layer 3: Dorling / Demers Proportional Shapes
        var fillOpacity = Math.max(0.25, Math.min(1.0, config.circleOpacity !== undefined ? Number(config.circleOpacity) : 0.90));
        var sizeFmt = inferValueFormat(sizeField, config.sizeValueFormat);
        var colorFmt = inferValueFormat(colorField || sizeField, config.colorValueFormat);

        var nodeG = svg.append("g")
          .attr("class", "dpc-nodes")
          .selectAll("g.dpc-node")
          .data(nodes)
          .join("g")
          .attr("class", "dpc-node")
          .attr("transform", function (d) { return "translate(" + d.x + "," + d.y + ")"; })
          .style("cursor", function (d) { return (d.links && d.links.length) ? "pointer" : "default"; });

        if (displayMode === "demers_squares") {
          nodeG.append("rect")
            .attr("class", "dpc-shape")
            .attr("x", function (d) { return -d.halfSide; })
            .attr("y", function (d) { return -d.halfSide; })
            .attr("width", function (d) { return d.halfSide * 2; })
            .attr("height", function (d) { return d.halfSide * 2; })
            .attr("rx", 3)
            .attr("fill", function (d) { d._fill = colorFn(d); return d._fill; })
            .attr("fill-opacity", fillOpacity)
            .attr("stroke", theme.circleStroke)
            .attr("stroke-width", 1.3);
        } else {
          nodeG.append("circle")
            .attr("class", "dpc-shape")
            .attr("r", function (d) { return d.r; })
            .attr("fill", function (d) { d._fill = colorFn(d); return d._fill; })
            .attr("fill-opacity", fillOpacity)
            .attr("stroke", theme.circleStroke)
            .attr("stroke-width", 1.3);
        }

        // Layer 4: Contrast-aware in-shape labels
        var labelMode = config.labelMode || "auto_fit";
        if (labelMode !== "none") {
          nodeG.each(function (d) {
            var g = d3.select(this);
            var minCodeR = labelMode === "codes_and_values" ? 11 : 12.5;
            if (d.r < minCodeR) return;
            var txtCol = contrastTextColor(d._fill);
            var showVal = (labelMode === "codes_and_values" && d.r >= 19) || (labelMode === "auto_fit" && d.r >= 23);
            var codeFs = Math.max(8.5, Math.min(14, d.r * 0.44));

            g.append("text")
              .attr("y", showVal ? -codeFs * 0.28 : codeFs * 0.34)
              .attr("text-anchor", "middle")
              .attr("fill", txtCol)
              .attr("font-size", codeFs.toFixed(1) + "px")
              .attr("font-weight", "700")
              .attr("pointer-events", "none")
              .text(d.code);

            if (showVal) {
              var valFs = Math.max(7.5, Math.min(10.5, d.r * 0.27));
              g.append("text")
                .attr("y", valFs * 1.08)
                .attr("text-anchor", "middle")
                .attr("fill", txtCol)
                .attr("fill-opacity", 0.9)
                .attr("font-size", valFs.toFixed(1) + "px")
                .attr("font-weight", "500")
                .attr("pointer-events", "none")
                .text(formatValue(d.sizeVal, sizeFmt));
            }
          });
        }

        // Hover & Drill Menu Interaction
        nodeG
          .on("mouseenter", function (event, d) {
            d3.select(this).select(".dpc-shape")
              .attr("stroke", theme.hoverStroke)
              .attr("stroke-width", 2.2)
              .attr("fill-opacity", 1.0);

            var rowsHtml =
              '<div style="display:flex;justify-content:space-between;gap:12px;">' +
                '<span style="color:' + theme.subtext + ';">' + escapeHtml(shortLabel(sizeField)) + '</span>' +
                '<strong style="font-variant-numeric:tabular-nums;">' + escapeHtml(formatValue(d.sizeVal, sizeFmt)) + '</strong>' +
              '</div>';

            if (colorField && colorField.name !== sizeField.name) {
              rowsHtml +=
                '<div style="display:flex;justify-content:space-between;gap:12px;">' +
                  '<span style="color:' + theme.subtext + ';">' + escapeHtml(shortLabel(colorField)) + '</span>' +
                  '<strong style="font-variant-numeric:tabular-nums;">' + escapeHtml(formatValue(d.colorVal, colorFmt)) + '</strong>' +
                '</div>';
            }
            if (groupField && d.group) {
              rowsHtml +=
                '<div style="display:flex;justify-content:space-between;gap:12px;">' +
                  '<span style="color:' + theme.subtext + ';">' + escapeHtml(shortLabel(groupField)) + '</span>' +
                  '<strong>' + escapeHtml(d.group) + '</strong>' +
                '</div>';
            }
            Object.keys(d.extras).forEach(function (ek) {
              var ex = d.extras[ek];
              rowsHtml +=
                '<div style="display:flex;justify-content:space-between;gap:12px;">' +
                  '<span style="color:' + theme.subtext + ';">' + escapeHtml(ex.label) + '</span>' +
                  '<span style="font-variant-numeric:tabular-nums;">' + escapeHtml(formatValue(ex.sum, inferValueFormat(ex.field, "auto"))) + '</span>' +
                '</div>';
            });

            self._tooltip.innerHTML =
              '<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;border-bottom:1px solid ' + theme.border + ';padding-bottom:4px;">' +
                '<span style="width:9px;height:9px;border-radius:50%;background:' + d._fill + ';display:inline-block;flex-shrink:0;"></span>' +
                '<strong style="font-size:12.5px;">' + escapeHtml(d.name) + ' (' + escapeHtml(d.code) + ')</strong>' +
              '</div>' +
              rowsHtml +
              (d.links && d.links.length ? '<div style="margin-top:5px;font-size:10.5px;color:' + theme.subtext + ';">Click to drill down</div>' : '');
            self._tooltip.style.opacity = "1";
          })
          .on("mousemove", function (event) {
            var tw = self._tooltip.offsetWidth || 200;
            var th = self._tooltip.offsetHeight || 90;
            var left = Math.min(window.innerWidth - tw - 12, event.clientX + 14);
            var top = Math.max(10, Math.min(window.innerHeight - th - 12, event.clientY - 14));
            self._tooltip.style.left = left + "px";
            self._tooltip.style.top = top + "px";
          })
          .on("mouseleave", function () {
            d3.select(this).select(".dpc-shape")
              .attr("stroke", theme.circleStroke)
              .attr("stroke-width", 1.3)
              .attr("fill-opacity", fillOpacity);
            self._tooltip.style.opacity = "0";
          })
          .on("click", function (event, d) {
            if (d.links && d.links.length && window.LookerCharts && LookerCharts.Utils && typeof LookerCharts.Utils.openDrillMenu === "function") {
              LookerCharts.Utils.openDrillMenu({ links: d.links, event: event });
            }
          });

        // Layer 5: Minimal corner Size + Color Key (sits cleanly in bottom band, never covers shapes)
        if (config.showLegend !== false && W >= 320) {
          var legDiv = document.createElement("div");
          legDiv.style.cssText = "position:absolute;bottom:8px;left:12px;right:12px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;pointer-events:none;";

          // Left pill: Proportional Area Size Key
          var sizeKey = document.createElement("div");
          sizeKey.style.cssText = "display:inline-flex;align-items:center;gap:8px;padding:4px 10px;border-radius:6px;" +
            "background:" + theme.legendBg + ";border:1px solid " + theme.border + ";font-size:10.5px;color:" + theme.subtext + ";";
          var rLg = Math.min(11, Math.max(7, maxR * 0.26));
          var rSm = Math.max(3, rLg * 0.45);
          var minSizeVal = d3.min(nodes, function (d) { return d.sizeVal; }) || 0;
          sizeKey.innerHTML =
            '<span style="font-weight:600;color:' + theme.text + ';">Area: ' + escapeHtml(shortLabel(sizeField)) + '</span>' +
            '<span style="display:inline-flex;align-items:center;gap:4px;">' +
              '<span style="width:' + (rSm * 2) + 'px;height:' + (rSm * 2) + 'px;border-radius:50%;border:1.2px solid ' + theme.subtext + ';display:inline-block;"></span>' +
              '<span>' + escapeHtml(formatValue(minSizeVal, sizeFmt)) + '</span>' +
            '</span>' +
            '<span style="display:inline-flex;align-items:center;gap:4px;">' +
              '<span style="width:' + (rLg * 2) + 'px;height:' + (rLg * 2) + 'px;border-radius:50%;border:1.2px solid ' + theme.subtext + ';display:inline-block;"></span>' +
              '<span>' + escapeHtml(formatValue(maxSizeVal, sizeFmt)) + '</span>' +
            '</span>';
          legDiv.appendChild(sizeKey);

          // Right pill: Color Ramp or Category Key
          if (legendBuckets.length) {
            var colKey = document.createElement("div");
            colKey.style.cssText = "display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:6px;" +
              "background:" + theme.legendBg + ";border:1px solid " + theme.border + ";font-size:10.5px;color:" + theme.subtext + ";";
            if (groupField) {
              var itemsHtml = legendBuckets.map(function (b) {
                return '<span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:8px;height:8px;border-radius:50%;background:' + b.color + ';display:inline-block;"></span><span>' + escapeHtml(b.label) + '</span></span>';
              }).join("");
              colKey.innerHTML = '<span style="font-weight:600;color:' + theme.text + ';">' + escapeHtml(shortLabel(groupField)) + ':</span>' + itemsHtml;
            } else {
              var cTitle = colorField ? shortLabel(colorField) : shortLabel(sizeField);
              var swatches = legendBuckets.map(function (b) {
                return '<span style="width:14px;height:8px;background:' + b.color + ';display:inline-block;"></span>';
              }).join("");
              var bMin = legendBuckets[0].min;
              var bMax = legendBuckets[legendBuckets.length - 1].max;
              colKey.innerHTML =
                '<span style="font-weight:600;color:' + theme.text + ';">Color: ' + escapeHtml(cTitle) + '</span>' +
                '<span>' + escapeHtml(formatValue(bMin, colorFmt)) + '</span>' +
                '<span style="display:inline-flex;border-radius:2px;overflow:hidden;border:1px solid ' + theme.border + ';">' + swatches + '</span>' +
                '<span>' + escapeHtml(formatValue(bMax, colorFmt)) + '</span>';
            }
            legDiv.appendChild(colKey);
          }

          wrap.appendChild(legDiv);
        }
      }
    }
  });
})();

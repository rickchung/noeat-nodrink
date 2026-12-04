"use strict";

// 供 popup 判斷此分頁是否已注入過內容腳本，避免重複注入。
window.__btExtLoaded = true;

const BT_EXT_BASELINES = Object.freeze({
  population: 23_400_000,
  nurses: 190_000,
  healthPointAnnualCost: 80_000_000_000,
  firstHomeDownPayment: 3_000_000,
  socialHousingCostPerUnit: 5_000_000,
  newbornCostToUniversity: 5_000_000,
  schoolLunchAnnualCost: 18_000_000_000,
  taipowerAccumulatedDebt: 400_000_000_000,
  laborInsuranceAnnualCost: 143_000_000_000,
  minimumWageAnnualSalary: 343_000,
  minimumAmount: 1_000_000,
  scanDebounceMs: 300,
  maxTextLength: 20_000,
  maxMatchesPerNode: 200,
  maxPendingRoots: 500,
  minReferenceValue: 0.01,
  maxReferenceValue: 1e15,
});

const BT_EXT_EXCLUDED_SELECTOR = [
  "script",
  "style",
  "noscript",
  "template",
  "head",
  "title",
  "textarea",
  "input",
  "select",
  "option",
  "code",
  "pre",
  "kbd",
  "samp",
  "svg",
  "math",
  "[contenteditable]:not([contenteditable='false'])",
  "[role='textbox']",
  "[role='searchbox']",
  "[role='combobox']",
  "[data-bt-ext-amount]",
  ".bt-ext-host",
].join(", ");
const BT_EXT_INTERACTIVE_SELECTOR =
  "a[href], button, summary, label, [role='button'], [role='link'], [role='tab'], [onclick]";

// 金額 regex 刻意避免巢狀量詞：每一段「數字＋單位」必須以單位字元結尾，
// 數字長度也有上限，因此回溯成本與輸入長度成線性關係（不會 ReDoS）。
const BT_EXT_NUMBER_SOURCE = String.raw`(?!0\d)(?:\d{1,3}(?:,\d{3}){1,6}|\d{1,18})(?:\.\d{1,8})?`;
const BT_EXT_UNIT_SOURCE = "兆|億|萬|千|百|十";
const BT_EXT_PREFIX_SOURCE = String.raw`(?:新臺幣|新台幣|台幣|NTD|NT\$|\$)\s{0,2}`;
const BT_EXT_AMOUNT_PATTERN = new RegExp(
  String.raw`(?<!\d)(?<!\d[.,])(?:${BT_EXT_PREFIX_SOURCE})?(?:(?:${BT_EXT_NUMBER_SOURCE}\s{0,2}(?:${BT_EXT_UNIT_SOURCE}))+|${BT_EXT_NUMBER_SOURCE})(?:元|圓)?(?!\d)(?![.,]\d)`,
  "giu",
);
const BT_EXT_PART_PATTERN = new RegExp(
  `(${BT_EXT_NUMBER_SOURCE})\\s{0,2}(${BT_EXT_UNIT_SOURCE})?`,
  "gu",
);
const BT_EXT_UNIT_VALUES = Object.freeze({
  兆: 1_000_000_000_000,
  億: 100_000_000,
  萬: 10_000,
  千: 1_000,
  百: 100,
  十: 10,
});
const BT_EXT_SCALE_DEFINITIONS = Object.freeze([
  {
    id: "directCash",
    domain: "直接發錢",
    title: "全台普發現金",
    unit: "元",
    referenceValue: BT_EXT_BASELINES.population,
    referenceLabel: "全台人口數",
    precision: 0,
    kind: "directCash",
    controversy: "還稅於民（發錢最爽） vs. 國家長期建設",
  },
  {
    id: "nurseRaise",
    domain: "醫療崩潰",
    title: "全台護理師加薪幅度",
    unit: "萬元",
    referenceValue: BT_EXT_BASELINES.nurses,
    referenceLabel: "全台執業護理師人數",
    precision: 1,
    kind: "nurseRaise",
    controversy: "醫療血汗過勞 vs. 政府把錢花在別處",
  },
  {
    id: "healthPoint",
    domain: "醫療崩潰",
    title: "健保點值補齊「1 點 1 元」",
    unit: "年",
    referenceValue: BT_EXT_BASELINES.healthPointAnnualCost,
    referenceLabel: "每年補足點值所需經費",
    precision: 2,
    kind: "healthPoint",
    controversy: "醫界抗議點值打折 vs. 健保財務黑洞",
  },
  {
    id: "firstHome",
    domain: "世代正義",
    title: "年輕人買房頭期款",
    unit: "名",
    referenceValue: BT_EXT_BASELINES.firstHomeDownPayment,
    referenceLabel: "六都平均頭期款",
    precision: 0,
    kind: "firstHome",
    controversy: "年輕人買不起房 vs. 政府高價標案／基建",
  },
  {
    id: "socialHousing",
    domain: "世代正義",
    title: "興建只租不售社會住宅",
    unit: "戶",
    referenceValue: BT_EXT_BASELINES.socialHousingCostPerUnit,
    referenceLabel: "每戶興建成本",
    precision: 0,
    kind: "socialHousing",
    controversy: "居住正義跳票 vs. 預算優先順序",
  },
  {
    id: "newbornFund",
    domain: "少子化危機",
    title: "新生兒養育至大學畢業",
    unit: "名",
    referenceValue: BT_EXT_BASELINES.newbornCostToUniversity,
    referenceLabel: "每名新生兒養育成本",
    precision: 0,
    kind: "newbornFund",
    controversy: "少子化國安危機 vs. 育兒補助杯水車薪",
  },
  {
    id: "schoolLunch",
    domain: "教育福利",
    title: "全台國中小免費營養午餐",
    unit: "年",
    referenceValue: BT_EXT_BASELINES.schoolLunchAnnualCost,
    referenceLabel: "每年全台營養午餐經費",
    precision: 1,
    kind: "schoolLunch",
    controversy: "偏鄉／學童福利 vs. 煙火式大型活動",
  },
  {
    id: "taipowerDebt",
    domain: "民生經濟",
    title: "填補台電累積虧損",
    unit: "%",
    referenceValue: BT_EXT_BASELINES.taipowerAccumulatedDebt,
    referenceLabel: "台電近年累積虧損",
    precision: 0,
    kind: "taipowerDebt",
    controversy: "能源政策與電價調漲 vs. 財政補貼",
  },
  {
    id: "laborInsurance",
    domain: "勞工血汗",
    title: "全台勞工免繳勞保費",
    unit: "個月",
    referenceValue: BT_EXT_BASELINES.laborInsuranceAnnualCost,
    referenceLabel: "全台勞工每年勞保費估算",
    precision: 0,
    kind: "laborInsurance",
    controversy: "勞保破產危機與低薪 vs. 納稅錢去向",
  },
  {
    id: "minimumWage",
    domain: "基本工資",
    title: "基本工資不吃不喝年數",
    unit: "年",
    referenceValue: BT_EXT_BASELINES.minimumWageAnnualSalary,
    referenceLabel: "基本工資年薪",
    precision: 1,
    kind: "minimumWage",
    controversy: "受薪階級相對剝奪感 vs. 天文數字預算",
  },
]);
const BT_EXT_DEFAULT_VISIBLE_SCALES = BT_EXT_SCALE_DEFINITIONS.map(
  ({ id }) => id,
);
const BT_EXT_DATA_RESOURCES = Object.freeze([
  {
    label: "主計總處：政府預算與決算",
    url: "https://www.dgbas.gov.tw/cl.aspx?n=1153",
  },
  {
    label: "財政部：財政與稅務資訊",
    url: "https://www.mof.gov.tw/",
  },
  {
    label: "政府資料開放平台：預算、稅收資料集",
    url: "https://data.gov.tw/",
  },
  {
    label: "立法院：預算審查與議事資料",
    url: "https://www.ly.gov.tw/",
  },
]);

const BT_EXT_SOURCE_HINTS = Object.freeze({
  directCash: "內政部戶政司人口統計",
  nurseRaise: "衛生福利部護理人員統計",
  healthPoint: "衛生福利部中央健康保險署",
  firstHome: "內政部不動產資訊平台",
  socialHousing: "內政部國土管理署與各縣市政府社會住宅資料",
  newbornFund: "行政院主計總處統計",
  schoolLunch: "教育部國民及學前教育署",
  taipowerDebt: "台灣電力公司財務報告",
  laborInsurance: "勞動部勞工保險局",
  minimumWage: "勞動部基本工資公告",
});

// 資訊卡樣式內嵌於此，以 adoptedStyleSheets 套用到 Shadow DOM，
// 因此不需要 web_accessible_resources（網站無法再藉由探測資源網址得知是否安裝）。
const BT_EXT_CARD_CSS = `
.bt-ext-card {
  all: initial;
  box-sizing: border-box;
  display: block;
  width: min(360px, calc(100vw - 24px));
  max-height: min(620px, calc(100vh - 24px));
  overflow: auto;
  padding: 17px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 14px;
  background: linear-gradient(145deg, rgba(28, 39, 54, 0.98), rgba(17, 26, 39, 0.98));
  box-shadow: 0 16px 42px rgba(8, 15, 25, 0.32);
  color: #f5f7fa;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  backdrop-filter: blur(14px);
}

.bt-ext-heading,
.bt-ext-label,
.bt-ext-detail,
.bt-ext-value,
.bt-ext-total,
.bt-ext-hint {
  all: initial;
  display: block;
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
}

.bt-ext-heading {
  color: #c4cfda;
  font-size: 12px;
  font-weight: 600;
}

.bt-ext-total {
  margin: 3px 0 12px;
  color: #ffd28b;
  font-size: 23px;
  font-weight: 750;
  letter-spacing: -0.02em;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.bt-ext-row {
  all: initial;
  display: block;
  box-sizing: border-box;
  padding: 9px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
}

.bt-ext-label {
  color: #c4cfda;
  font-size: 11px;
}

.bt-ext-value {
  margin-top: 1px;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.bt-ext-detail {
  margin-top: 2px;
  color: #9daaba;
  font-size: 11px;
  line-height: 1.45;
}

.bt-ext-hint {
  margin-top: 7px;
  color: #8997a8;
  font-size: 10px;
  line-height: 1.5;
}

.bt-ext-resources {
  all: initial;
  display: block;
  box-sizing: border-box;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
}

.bt-ext-resource-heading {
  all: initial;
  display: block;
  color: #c4cfda;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
  font-size: 11px;
  font-weight: 650;
}

.bt-ext-resource-list {
  all: initial;
  display: block;
  margin: 5px 0 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
  list-style: none;
}

.bt-ext-resource-item {
  all: initial;
  display: block;
  margin-top: 4px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
}

.bt-ext-resource-link {
  all: initial;
  display: inline-block;
  color: #9dd5ff;
  cursor: pointer;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
  font-size: 11px;
  line-height: 1.45;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.bt-ext-resource-link:hover,
.bt-ext-resource-link:focus-visible {
  color: #fff;
  outline: 2px solid rgba(157, 213, 255, 0.55);
  outline-offset: 2px;
}
`;

let btExtEnabled = true;
let btExtScaleSettings = {};
let btExtCustomScales = [];
let btExtVisibleScales = [...BT_EXT_DEFAULT_VISIBLE_SCALES];
let btExtDisplayUnit = "directCash";
let btExtObserver;
let btExtDebounceTimer;
const btExtPendingRoots = new Set();
// 只信任自己建立的標記：marker 元素 -> 原始金額（不讀取頁面可竄改的 DOM 屬性）。
const btExtMarkers = new Map();
let btExtTooltipHost;
let btExtTooltip;
let btExtActiveTarget;
let btExtPinned = false;
let btExtHideTimer;

function btExtParseAmount(rawText) {
  const normalized = rawText
    .replace(/^(?:新臺幣|新台幣|台幣|NTD|NT\$|\$)\s{0,2}/iu, "")
    .replace(/(?:元|圓)$/u, "");

  let total = 0;
  let found = false;
  for (const match of normalized.matchAll(BT_EXT_PART_PATTERN)) {
    const value = Number(match[1].replace(/,/g, ""));
    if (!Number.isFinite(value)) {
      return 0;
    }
    total += value * (BT_EXT_UNIT_VALUES[match[2]] || 1);
    found = true;
  }

  return found && Number.isFinite(total) ? total : 0;
}

function btExtFormatNumber(value, maximumFractionDigits = 1) {
  if (!Number.isFinite(value)) {
    return "—";
  }
  return new Intl.NumberFormat("zh-TW", {
    maximumFractionDigits,
    minimumFractionDigits: 0,
  }).format(value);
}

function btExtCompactNumber(value) {
  if (!Number.isFinite(value)) {
    return "—";
  }
  if (value >= 1_000_000_000_000) {
    return `${btExtFormatNumber(value / 1_000_000_000_000)} 兆`;
  }
  if (value >= 100_000_000) {
    return `${btExtFormatNumber(value / 100_000_000)} 億`;
  }
  if (value >= 10_000) {
    return `${btExtFormatNumber(value / 10_000)} 萬`;
  }
  return btExtFormatNumber(value);
}

function btExtIsValidReference(value) {
  return (
    Number.isFinite(value) &&
    value >= BT_EXT_BASELINES.minReferenceValue &&
    value <= BT_EXT_BASELINES.maxReferenceValue
  );
}

function btExtNormalizeScaleSettings(savedSettings) {
  return Object.fromEntries(
    BT_EXT_SCALE_DEFINITIONS.map((definition) => {
      const saved = savedSettings?.[definition.id] || {};
      const referenceValue = Number(saved.referenceValue);
      return [
        definition.id,
        {
          title:
            typeof saved.title === "string" && saved.title.trim()
              ? saved.title.trim().slice(0, 40)
              : definition.title,
          unit:
            typeof saved.unit === "string" && saved.unit.trim()
              ? saved.unit.trim().slice(0, 24)
              : definition.unit,
          referenceValue: btExtIsValidReference(referenceValue)
            ? referenceValue
            : definition.referenceValue,
        },
      ];
    }),
  );
}

function btExtNormalizeCustomScales(savedScales) {
  if (!Array.isArray(savedScales)) {
    return [];
  }

  const knownIds = new Set(BT_EXT_SCALE_DEFINITIONS.map(({ id }) => id));
  const validScales = [];
  for (const scale of savedScales) {
    if (
      !scale ||
      typeof scale.id !== "string" ||
      !/^custom-[a-zA-Z0-9-]+$/u.test(scale.id) ||
      knownIds.has(scale.id) ||
      typeof scale.title !== "string" ||
      !scale.title.trim() ||
      typeof scale.unit !== "string" ||
      !scale.unit.trim()
    ) {
      continue;
    }

    const referenceValue = Number(scale.referenceValue);
    if (!btExtIsValidReference(referenceValue)) {
      continue;
    }

    knownIds.add(scale.id);
    validScales.push({
      id: scale.id,
      domain: "自訂尺度",
      title: scale.title.trim().slice(0, 40),
      unit: scale.unit.trim().slice(0, 24),
      referenceValue,
      precision: 2,
      kind: "custom",
    });
    if (validScales.length === 12) {
      break;
    }
  }
  return validScales;
}

function btExtGetScales() {
  const builtInScales = BT_EXT_SCALE_DEFINITIONS.map((definition) => ({
    ...definition,
    sourceHint: BT_EXT_SOURCE_HINTS[definition.id],
    ...btExtScaleSettings[definition.id],
  }));
  return builtInScales.concat(btExtCustomScales);
}

function btExtNormalizeVisibleScales(savedScales) {
  const availableIds = new Set(btExtGetScales().map(({ id }) => id));
  const normalized = Array.isArray(savedScales)
    ? [...new Set(savedScales.filter((id) => availableIds.has(id)))]
    : [...BT_EXT_DEFAULT_VISIBLE_SCALES];
  return normalized.length > 0
    ? normalized
    : [...BT_EXT_DEFAULT_VISIBLE_SCALES];
}

function btExtFindScale(scaleId) {
  return btExtGetScales().find(({ id }) => id === scaleId);
}

function btExtNormalizeDisplayUnit(scaleId) {
  return btExtGetScales().some(({ id }) => id === scaleId)
    ? scaleId
    : "directCash";
}

function btExtCalculateScale(amount, scale) {
  switch (scale.kind) {
    case "directCash":
      return Math.floor(amount / scale.referenceValue);
    case "nurseRaise":
      return amount / scale.referenceValue / 10_000;
    case "firstHome":
    case "socialHousing":
    case "newbornFund":
      return Math.floor(amount / scale.referenceValue);
    case "schoolLunch":
      return Math.floor((amount / scale.referenceValue) * 10) / 10;
    case "taipowerDebt":
      return (amount / scale.referenceValue) * 100;
    case "laborInsurance":
      return Math.floor((amount / scale.referenceValue) * 12);
    case "minimumWage":
      return amount / scale.referenceValue;
    default:
      return amount / scale.referenceValue;
  }
}

function btExtFormatScaleValue(amount, scale) {
  const value = btExtCalculateScale(amount, scale);
  if (
    ["firstHome", "socialHousing", "newbornFund", "minimumWage"].includes(
      scale.kind,
    )
  ) {
    return btExtCompactNumber(value);
  }
  return btExtFormatNumber(value, scale.precision);
}

function btExtPrimaryConversion(amount) {
  const scale =
    btExtFindScale(btExtDisplayUnit) || btExtFindScale("directCash");
  const value = btExtFormatScaleValue(amount, scale);
  switch (scale.kind) {
    case "directCash":
      return `≈ 全台每人直接普發 ${value} ${scale.unit}`;
    case "nurseRaise":
      return `≈ 幫全台 ${btExtCompactNumber(scale.referenceValue)} 名護理師每人加薪 ${value} ${scale.unit}`;
    case "healthPoint":
      return `≈ 讓健保「1 點 1 元」維持 ${value} ${scale.unit}`;
    case "firstHome":
      return `≈ 直接送 ${value}${scale.unit}買房頭期款`;
    case "socialHousing":
      return `≈ 蓋出 ${value}${scale.unit}只租不售社會住宅`;
    case "newbornFund":
      return `≈ 免費幫 ${value}${scale.unit}新生兒養到大學畢業`;
    case "schoolLunch":
      return `≈ 全台國中小營養午餐免費吃 ${value} ${scale.unit}`;
    case "taipowerDebt":
      return `≈ 幫台電填補累積虧損 ${value}${scale.unit}`;
    case "laborInsurance":
      return `≈ 幫全台 1,100 萬勞工代繳 ${value} ${scale.unit}勞保費`;
    case "minimumWage":
      return `≈ 領基本工資的你，不吃不喝工作 ${value} ${scale.unit}`;
    default:
      return `≈ ${value} ${scale.unit}（${scale.title}）`;
  }
}

function btExtSetMarkerDisplay(marker, amount) {
  const conversion = marker.querySelector(".bt-ext-conversion");
  if (!conversion) {
    return;
  }
  const primaryConversion = btExtPrimaryConversion(amount);
  conversion.textContent = primaryConversion;
  if (marker.getAttribute("role") === "button") {
    const original =
      marker.querySelector(".bt-ext-original")?.textContent || "";
    marker.setAttribute(
      "aria-label",
      `${original}，${primaryConversion}，查看完整換算`,
    );
  }
}

function btExtRefreshMarkers() {
  for (const [marker, amount] of btExtMarkers) {
    if (!marker.isConnected) {
      btExtMarkers.delete(marker);
      continue;
    }
    btExtSetMarkerDisplay(marker, amount);
  }
}

function btExtSetHostStyle(property, value) {
  btExtTooltipHost?.style.setProperty(property, value, "important");
}

function btExtApplyCardStyles(shadowRoot) {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(BT_EXT_CARD_CSS);
    shadowRoot.adoptedStyleSheets = [sheet];
  } catch (error) {
    const style = document.createElement("style");
    style.textContent = BT_EXT_CARD_CSS;
    shadowRoot.appendChild(style);
  }
}

function btExtCreateTooltip() {
  if (btExtTooltipHost) {
    return;
  }

  btExtTooltipHost = document.createElement("div");
  btExtTooltipHost.className = "bt-ext-host";
  btExtTooltipHost.setAttribute("aria-live", "polite");
  const hostStyles = [
    ["all", "initial"],
    ["position", "fixed"],
    ["z-index", "2147483647"],
    ["top", "0"],
    ["left", "0"],
    ["display", "none"],
    ["width", "0"],
    ["height", "0"],
    ["overflow", "visible"],
    ["color-scheme", "dark"],
  ];
  for (const [property, value] of hostStyles) {
    btExtSetHostStyle(property, value);
  }

  // closed：頁面腳本無法透過 host.shadowRoot 讀取或竄改資訊卡內容。
  const shadowRoot = btExtTooltipHost.attachShadow({ mode: "closed" });
  btExtApplyCardStyles(shadowRoot);

  btExtTooltip = document.createElement("section");
  btExtTooltip.className = "bt-ext-card";
  btExtTooltip.setAttribute("role", "dialog");
  btExtTooltip.setAttribute("aria-label", "金額體感換算");
  shadowRoot.appendChild(btExtTooltip);

  btExtTooltip.addEventListener("mouseenter", () => {
    window.clearTimeout(btExtHideTimer);
  });
  btExtTooltip.addEventListener("mouseleave", () => {
    if (!btExtPinned) {
      btExtScheduleHide();
    }
  });
  document.documentElement.appendChild(btExtTooltipHost);
}

function btExtCreateRow(label, value, detail) {
  const row = document.createElement("div");
  row.className = "bt-ext-row";

  const labelNode = document.createElement("div");
  labelNode.className = "bt-ext-label";
  labelNode.textContent = label;

  const valueNode = document.createElement("div");
  valueNode.className = "bt-ext-value";
  valueNode.textContent = value;

  const detailNode = document.createElement("div");
  detailNode.className = "bt-ext-detail";
  detailNode.textContent = detail;

  row.append(labelNode, valueNode, detailNode);
  return row;
}

function btExtScaleDetail(scale) {
  let detail;
  switch (scale.kind) {
    case "directCash":
      detail = `以全台 ${btExtFormatNumber(scale.referenceValue, 0)} 人平均發放，實際資格與行政成本未計。`;
      break;
    case "nurseRaise":
      detail = `以約 ${btExtCompactNumber(scale.referenceValue)} 名執業護理師平均計算。`;
      break;
    case "healthPoint":
      detail = `以每年額外約 ${btExtCompactNumber(scale.referenceValue)} 元估算。`;
      break;
    case "firstHome":
      detail = `以每人頭期款 ${btExtCompactNumber(scale.referenceValue)} 元估算。`;
      break;
    case "socialHousing":
      detail = `以每戶興建成本 ${btExtCompactNumber(scale.referenceValue)} 元估算。`;
      break;
    case "newbornFund":
      detail = `以每名新生兒至大學畢業養育成本 ${btExtCompactNumber(scale.referenceValue)} 元估算。`;
      break;
    case "schoolLunch":
      detail = `以每年 ${btExtCompactNumber(scale.referenceValue)} 元估算（約 180 萬名學生、每人每年 1 萬元）。`;
      break;
    case "taipowerDebt":
      detail = `以台電近年累積虧損 ${btExtCompactNumber(scale.referenceValue)} 元為基準。`;
      break;
    case "laborInsurance":
      detail = `基準年支出約 ${btExtCompactNumber(scale.referenceValue)} 元；估算約 1,100 萬名勞工、每人每年 1.3 萬元。`;
      break;
    case "minimumWage":
      detail = `以基本工資年薪 ${btExtFormatNumber(scale.referenceValue, 0)} 元計，未扣除生活支出。`;
      break;
    default:
      detail = `每${scale.unit}基準以 ${btExtFormatNumber(scale.referenceValue)} 元計。`;
  }
  const parts = [detail];
  if (scale.sourceHint) {
    parts.push(`查證來源：${scale.sourceHint}。`);
  }
  if (scale.controversy) {
    // parts.push(`爭議對照：${scale.controversy}`);
  }
  return parts.join(" ");
}

function btExtRenderTooltip(target, amount) {
  btExtCreateTooltip();
  btExtActiveTarget = target;
  btExtTooltip.replaceChildren();

  const heading = document.createElement("div");
  heading.className = "bt-ext-heading";
  heading.textContent = "這筆金額，換成生活尺度";

  const total = document.createElement("div");
  total.className = "bt-ext-total";
  total.textContent = `${btExtCompactNumber(amount)} 元`;

  const rows = btExtVisibleScales
    .map((scaleId) => btExtFindScale(scaleId))
    .filter(Boolean)
    .map((scale) =>
      btExtCreateRow(
        `${scale.domain}｜${scale.title}`,
        `${btExtFormatScaleValue(amount, scale)} ${scale.unit}`,
        btExtScaleDetail(scale),
      ),
    );

  const hint = document.createElement("div");
  hint.className = "bt-ext-hint";
  hint.textContent =
    "各項基準為概算，可在擴充功能設定中調整；實際分配與政策成本可能不同。";

  const resources = document.createElement("section");
  resources.className = "bt-ext-resources";
  const resourcesHeading = document.createElement("div");
  resourcesHeading.className = "bt-ext-resource-heading";
  resourcesHeading.textContent = "延伸查詢｜台灣官方資料";
  const resourceList = document.createElement("ul");
  resourceList.className = "bt-ext-resource-list";
  for (const resource of BT_EXT_DATA_RESOURCES) {
    const item = document.createElement("li");
    item.className = "bt-ext-resource-item";
    const link = document.createElement("a");
    link.className = "bt-ext-resource-link";
    link.href = resource.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = resource.label;
    // 以內建常數開啟，不採用 DOM 上的 href，並拒絕非使用者觸發的點擊。
    link.addEventListener("click", (event) => {
      event.preventDefault();
      if (event.isTrusted) {
        window.open(resource.url, "_blank", "noopener,noreferrer");
      }
    });
    item.appendChild(link);
    resourceList.appendChild(item);
  }
  resources.append(resourcesHeading, resourceList);

  btExtTooltip.append(heading, total, ...rows, hint, resources);
  btExtSetHostStyle("display", "block");
  btExtPositionTooltip(target);
}

function btExtPositionTooltip(target) {
  if (!btExtTooltipHost || !target.isConnected) {
    btExtHideTooltip();
    return;
  }

  btExtSetHostStyle("visibility", "hidden");
  requestAnimationFrame(() => {
    if (!btExtTooltipHost || !target.isConnected) {
      return;
    }

    const anchor = target.getBoundingClientRect();
    const card = btExtTooltip.getBoundingClientRect();
    const margin = 12;
    let left = anchor.left;
    if (left + card.width > window.innerWidth - margin) {
      left = window.innerWidth - card.width - margin;
    }
    left = Math.max(margin, left);

    let top = anchor.bottom + 8;
    if (top + card.height > window.innerHeight - margin) {
      top = anchor.top - card.height - 8;
    }
    top = Math.max(
      margin,
      Math.min(top, window.innerHeight - card.height - margin),
    );

    btExtSetHostStyle("left", `${left}px`);
    btExtSetHostStyle("top", `${top}px`);
    btExtSetHostStyle("visibility", "visible");
  });
}

function btExtHideTooltip() {
  window.clearTimeout(btExtHideTimer);
  btExtPinned = false;
  btExtActiveTarget = null;
  btExtSetHostStyle("display", "none");
}

function btExtScheduleHide() {
  window.clearTimeout(btExtHideTimer);
  btExtHideTimer = window.setTimeout(() => {
    if (!btExtPinned) {
      btExtHideTooltip();
    }
  }, 180);
}

function btExtTogglePin(marker, amount) {
  if (btExtPinned && btExtActiveTarget === marker) {
    btExtHideTooltip();
    return;
  }
  btExtPinned = true;
  btExtRenderTooltip(marker, amount);
}

function btExtAttachMarkerEvents(marker, amount, insideInteractive) {
  // 頁面腳本可以派發合成事件；只接受使用者真正觸發的事件。
  const trusted = (handler) => (event) => {
    if (event.isTrusted) {
      handler(event);
    }
  };

  marker.addEventListener(
    "mouseenter",
    trusted(() => {
      window.clearTimeout(btExtHideTimer);
      btExtPinned = false;
      btExtRenderTooltip(marker, amount);
    }),
  );
  marker.addEventListener(
    "mouseleave",
    trusted(() => {
      if (!btExtPinned) {
        btExtScheduleHide();
      }
    }),
  );

  // 金額若位於連結／按鈕內，不攔截點擊也不加入鍵盤焦點，避免干擾原本的導覽與頁面事件。
  if (insideInteractive) {
    return;
  }

  marker.addEventListener(
    "focus",
    trusted(() => {
      btExtPinned = false;
      btExtRenderTooltip(marker, amount);
    }),
  );
  marker.addEventListener(
    "blur",
    trusted(() => {
      if (!btExtPinned) {
        btExtScheduleHide();
      }
    }),
  );
  marker.addEventListener(
    "click",
    trusted(() => btExtTogglePin(marker, amount)),
  );
  marker.addEventListener(
    "keydown",
    trusted((event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        btExtTogglePin(marker, amount);
      }
    }),
  );
}

function btExtCreateMarker(item, insideInteractive) {
  const marker = document.createElement("span");
  marker.className = "bt-ext-amount";
  marker.setAttribute("data-bt-ext-amount", "true");
  const conversion = document.createElement("span");
  conversion.className = "bt-ext-conversion";
  const original = document.createElement("span");
  original.className = "bt-ext-original";
  original.textContent = item.text;
  marker.append(conversion, original);

  if (!insideInteractive) {
    marker.tabIndex = 0;
    marker.setAttribute("role", "button");
  }
  btExtMarkers.set(marker, item.amount);
  btExtSetMarkerDisplay(marker, item.amount);
  btExtAttachMarkerEvents(marker, item.amount, insideInteractive);
  return marker;
}

function btExtMarkTextNode(textNode) {
  const text = textNode.nodeValue;
  const parent = textNode.parentNode;
  if (
    !text ||
    !parent ||
    text.length > BT_EXT_BASELINES.maxTextLength ||
    !text.trim()
  ) {
    return;
  }

  const matches = [];
  BT_EXT_AMOUNT_PATTERN.lastIndex = 0;
  let match;
  while (
    matches.length < BT_EXT_BASELINES.maxMatchesPerNode &&
    (match = BT_EXT_AMOUNT_PATTERN.exec(text)) !== null
  ) {
    const amount = btExtParseAmount(match[0]);
    if (amount >= BT_EXT_BASELINES.minimumAmount) {
      matches.push({ text: match[0], amount, index: match.index });
    }
  }
  if (matches.length === 0) {
    return;
  }

  const insideInteractive = Boolean(
    textNode.parentElement?.closest(BT_EXT_INTERACTIVE_SELECTOR),
  );

  // 由後往前以 splitText 切開：原本的文字節點仍留在 DOM 內（框架持有的參照不會失效），
  // 只有金額本身被換成標記，比整個節點替換更不容易讓 React/Vue 等框架出錯。
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const item = matches[i];
    const target = textNode.splitText(item.index);
    if (target.length > item.text.length) {
      target.splitText(item.text.length);
    }
    parent.replaceChild(btExtCreateMarker(item, insideInteractive), target);
  }
}

function btExtScanRoot(root) {
  if (!btExtEnabled || !root) {
    return;
  }
  if (root.nodeType === Node.TEXT_NODE) {
    const parent = root.parentElement;
    if (
      parent &&
      !parent.isContentEditable &&
      !parent.closest(BT_EXT_EXCLUDED_SELECTOR)
    ) {
      btExtMarkTextNode(root);
    }
    return;
  }
  if (
    root.nodeType !== Node.ELEMENT_NODE &&
    root.nodeType !== Node.DOCUMENT_NODE
  ) {
    return;
  }

  const rootElement =
    root.nodeType === Node.DOCUMENT_NODE ? root.documentElement : root;
  if (
    rootElement.nodeType === Node.ELEMENT_NODE &&
    rootElement.matches(BT_EXT_EXCLUDED_SELECTOR)
  ) {
    return;
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      return parent &&
        !parent.isContentEditable &&
        !parent.closest(BT_EXT_EXCLUDED_SELECTOR)
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT;
    },
  });
  const nodes = [];
  let node;
  while ((node = walker.nextNode())) {
    nodes.push(node);
  }
  for (const textNode of nodes) {
    btExtMarkTextNode(textNode);
  }
}

function btExtProcessMutations() {
  const roots = Array.from(btExtPendingRoots);
  btExtPendingRoots.clear();
  for (const root of roots) {
    if (root.isConnected) {
      btExtScanRoot(root);
    }
  }
  // 丟棄本擴充功能自己修改 DOM 所產生的紀錄，避免重複掃描。
  btExtObserver?.takeRecords();
}

function btExtCollectMutations(mutations) {
  for (const mutation of mutations) {
    for (const addedNode of mutation.addedNodes) {
      if (addedNode === btExtTooltipHost) {
        continue;
      }
      if (
        addedNode.nodeType === Node.ELEMENT_NODE ||
        addedNode.nodeType === Node.TEXT_NODE
      ) {
        btExtPendingRoots.add(addedNode);
      }
    }
  }
  if (btExtPendingRoots.size > BT_EXT_BASELINES.maxPendingRoots) {
    btExtPendingRoots.clear();
    btExtPendingRoots.add(document.body);
  }
  window.clearTimeout(btExtDebounceTimer);
  btExtDebounceTimer = window.setTimeout(
    btExtProcessMutations,
    BT_EXT_BASELINES.scanDebounceMs,
  );
}

function btExtStartObserver() {
  if (!document.body || btExtObserver) {
    return;
  }
  btExtObserver = new MutationObserver((mutations) => {
    btExtCollectMutations(mutations);
  });
  // 不觀察 characterData：框架更新文字時不會觸發重複包裝，也避免與即時更新的頁面互相干擾。
  btExtObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });
}

function btExtUnmarkAll() {
  btExtHideTooltip();
  btExtObserver?.disconnect();
  for (const marker of btExtMarkers.keys()) {
    if (!marker.isConnected) {
      continue;
    }
    const original = marker.querySelector(".bt-ext-original");
    marker.replaceWith(document.createTextNode(original?.textContent || ""));
  }
  btExtMarkers.clear();
  btExtObserver = null;
  window.clearTimeout(btExtDebounceTimer);
  btExtPendingRoots.clear();
}

function btExtHandleOutsideClick(event) {
  if (!btExtPinned || !event.isTrusted || event.target === btExtTooltipHost) {
    return;
  }
  const marker =
    event.target instanceof Element
      ? event.target.closest("[data-bt-ext-amount]")
      : null;
  if (!marker || !btExtMarkers.has(marker)) {
    btExtHideTooltip();
  }
}

async function btExtInitialize() {
  try {
    const settings = await chrome.storage.local.get({
      scaleSettings: {},
      customScales: [],
      visibleScales: BT_EXT_DEFAULT_VISIBLE_SCALES,
      displayUnit: "directCash",
      enabled: true,
    });
    btExtScaleSettings = btExtNormalizeScaleSettings(settings.scaleSettings);
    btExtCustomScales = btExtNormalizeCustomScales(settings.customScales);
    btExtVisibleScales = btExtNormalizeVisibleScales(settings.visibleScales);
    btExtDisplayUnit = btExtNormalizeDisplayUnit(settings.displayUnit);
    btExtEnabled = settings.enabled !== false;

    if (btExtEnabled) {
      btExtScanRoot(document.body);
      btExtStartObserver();
    }
  } catch (error) {
    console.error("預算體感翻譯機無法讀取設定：", error);
    btExtScanRoot(document.body);
    btExtStartObserver();
  }
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") {
    return;
  }
  let shouldRefreshMarkers = false;
  const enabledChanged = Boolean(changes.enabled);
  if (enabledChanged) {
    btExtEnabled = changes.enabled.newValue !== false;
    if (!btExtEnabled) {
      btExtUnmarkAll();
    }
  }
  if (changes.scaleSettings) {
    btExtScaleSettings = btExtNormalizeScaleSettings(
      changes.scaleSettings.newValue,
    );
    shouldRefreshMarkers = true;
  }
  if (changes.customScales) {
    btExtCustomScales = btExtNormalizeCustomScales(
      changes.customScales.newValue,
    );
    shouldRefreshMarkers = true;
  }
  if (changes.visibleScales) {
    btExtVisibleScales = btExtNormalizeVisibleScales(
      changes.visibleScales.newValue,
    );
    shouldRefreshMarkers = true;
  }
  if (changes.displayUnit) {
    btExtDisplayUnit = changes.displayUnit.newValue;
    shouldRefreshMarkers = true;
  }
  btExtDisplayUnit = btExtNormalizeDisplayUnit(btExtDisplayUnit);
  if (shouldRefreshMarkers && btExtEnabled) {
    btExtRefreshMarkers();
    const activeAmount = btExtMarkers.get(btExtActiveTarget);
    if (btExtActiveTarget && Number.isFinite(activeAmount)) {
      btExtRenderTooltip(btExtActiveTarget, activeAmount);
    }
  }
  if (enabledChanged && btExtEnabled) {
    btExtScanRoot(document.body);
    btExtStartObserver();
  }
});

document.addEventListener("click", btExtHandleOutsideClick);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    btExtHideTooltip();
  }
});
window.addEventListener("resize", () => {
  if (btExtActiveTarget) {
    btExtPositionTooltip(btExtActiveTarget);
  }
});
window.addEventListener(
  "scroll",
  () => {
    if (btExtActiveTarget) {
      btExtPositionTooltip(btExtActiveTarget);
    }
  },
  true,
);

void btExtInitialize();

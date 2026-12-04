"use strict";

const displayUnit = document.getElementById("display-unit");
const enabledToggle = document.getElementById("enabled");
const statusMessage = document.getElementById("status");
const scaleControls = document.getElementById("scale-controls");
const customScaleForm = document.getElementById("custom-scale-form");
const customScaleTitle = customScaleForm.elements.namedItem("title");
const customScaleReferenceValue = customScaleForm.elements.namedItem("reference-value");
const customScaleUnit = customScaleForm.elements.namedItem("unit");

const SCALE_DEFINITIONS = Object.freeze([
  {
    id: "directCash",
    domain: "直接發錢",
    title: "全台普發現金",
    unit: "元",
    referenceValue: 23_400_000,
    referenceLabel: "全台人口數"
  },
  {
    id: "nurseRaise",
    domain: "醫療崩潰",
    title: "全台護理師加薪幅度",
    unit: "萬元",
    referenceValue: 190_000,
    referenceLabel: "全台執業護理師人數"
  },
  {
    id: "healthPoint",
    domain: "醫療崩潰",
    title: "健保點值補齊「1 點 1 元」",
    unit: "年",
    referenceValue: 80_000_000_000,
    referenceLabel: "每年補足點值所需經費"
  },
  {
    id: "firstHome",
    domain: "世代正義",
    title: "年輕人買房頭期款",
    unit: "名",
    referenceValue: 3_000_000,
    referenceLabel: "六都平均頭期款"
  },
  {
    id: "socialHousing",
    domain: "世代正義",
    title: "興建只租不售社會住宅",
    unit: "戶",
    referenceValue: 5_000_000,
    referenceLabel: "每戶興建成本"
  },
  {
    id: "newbornFund",
    domain: "少子化危機",
    title: "新生兒養育至大學畢業",
    unit: "名",
    referenceValue: 5_000_000,
    referenceLabel: "每名新生兒養育成本"
  },
  {
    id: "schoolLunch",
    domain: "教育福利",
    title: "全台國中小免費營養午餐",
    unit: "年",
    referenceValue: 18_000_000_000,
    referenceLabel: "每年全台營養午餐經費"
  },
  {
    id: "taipowerDebt",
    domain: "民生經濟",
    title: "填補台電累積虧損",
    unit: "%",
    referenceValue: 400_000_000_000,
    referenceLabel: "台電近年累積虧損"
  },
  {
    id: "laborInsurance",
    domain: "勞工血汗",
    title: "全台勞工免繳勞保費",
    unit: "個月",
    referenceValue: 143_000_000_000,
    referenceLabel: "全台勞工每年勞保費估算"
  },
  {
    id: "minimumWage",
    domain: "基本工資",
    title: "基本工資不吃不喝年數",
    unit: "年不吃不喝",
    referenceValue: 343_000,
    referenceLabel: "基本工資年薪"
  }
]);
const DEFAULT_VISIBLE_SCALES = SCALE_DEFINITIONS.map(({ id }) => id);
const MAX_CUSTOM_SCALES = 12;
const MIN_REFERENCE_VALUE = 0.01;
const MAX_REFERENCE_VALUE = 1e15;

function isValidReference(value) {
  return Number.isFinite(value) && value >= MIN_REFERENCE_VALUE && value <= MAX_REFERENCE_VALUE;
}

let scaleSettings = {};
let customScales = [];
let visibleScales = [];
let selectedDisplayUnit = "directCash";
let saveTimer;

function showStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.dataset.error = String(isError);
}

function defaultScaleSettings() {
  return Object.fromEntries(SCALE_DEFINITIONS.map((definition) => [
    definition.id,
    {
      domain: definition.domain,
      title: definition.title,
      unit: definition.unit,
      referenceValue: definition.referenceValue
    }
  ]));
}

function normalizeScaleSettings(savedSettings) {
  const defaults = defaultScaleSettings();
  return Object.fromEntries(SCALE_DEFINITIONS.map((definition) => {
    const saved = savedSettings?.[definition.id] || {};
    const referenceValue = Number(saved.referenceValue);
    return [
      definition.id,
      {
        title: typeof saved.title === "string" && saved.title.trim()
          ? saved.title.trim().slice(0, 40)
          : defaults[definition.id].title,
        unit: typeof saved.unit === "string" && saved.unit.trim()
          ? saved.unit.trim().slice(0, 24)
          : defaults[definition.id].unit,
        referenceValue: isValidReference(referenceValue)
          ? referenceValue
          : definition.referenceValue
      }
    ];
  }));
}

function normalizeCustomScales(savedScales) {
  if (!Array.isArray(savedScales)) {
    return [];
  }

  const knownIds = new Set(SCALE_DEFINITIONS.map(({ id }) => id));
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
    if (!isValidReference(referenceValue)) {
      continue;
    }

    knownIds.add(scale.id);
    validScales.push({
      id: scale.id,
      title: scale.title.trim().slice(0, 40),
      unit: scale.unit.trim().slice(0, 24),
      referenceValue
    });
    if (validScales.length === MAX_CUSTOM_SCALES) {
      break;
    }
  }
  return validScales;
}

function getAllScales() {
  const builtInScales = SCALE_DEFINITIONS.map((definition) => ({
    ...definition,
    ...scaleSettings[definition.id]
  }));
  return builtInScales.concat(customScales);
}

function renderDisplayUnitOptions() {
  const currentValue = selectedDisplayUnit;
  displayUnit.replaceChildren();
  for (const scale of getAllScales()) {
    const option = document.createElement("option");
    option.value = scale.id;
    option.textContent = scale.title;
    displayUnit.appendChild(option);
  }
  displayUnit.value = getAllScales().some(({ id }) => id === currentValue)
    ? currentValue
    : "directCash";
  selectedDisplayUnit = displayUnit.value || "directCash";
}

function saveSettings() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    if (visibleScales.length === 0) {
      showStatus("請至少勾選一個卡片尺度。", true);
      return;
    }
    if (getAllScales().some((scale) => !scale.title.trim() || !scale.unit.trim())) {
      showStatus("每個尺度都需要填寫名稱與單位。", true);
      return;
    }
    if (getAllScales().some((scale) => !isValidReference(Number(scale.referenceValue)))) {
      showStatus("請檢查各尺度的換算基準。", true);
      return;
    }

    try {
      await chrome.storage.local.set({
        displayUnit: selectedDisplayUnit,
        visibleScales,
        scaleSettings,
        customScales,
        enabled: enabledToggle.checked
      });
      showStatus("設定已儲存");
    } catch (error) {
      showStatus("儲存失敗，請再試一次。", true);
      console.error("無法儲存翻譯機設定：", error);
    }
  }, 180);
}

function createScaleField(scale, fieldName, labelText, inputType = "text", isCustom = false) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement("input");
  input.type = inputType;
  input.value = String(scale[fieldName] ?? "");
  if (inputType === "text") {
    input.maxLength = fieldName === "title" ? 40 : 24;
  }
  if (inputType === "number") {
    input.min = String(MIN_REFERENCE_VALUE);
    input.max = String(MAX_REFERENCE_VALUE);
    input.step = "any";
  }
  input.addEventListener("input", () => {
    if (inputType === "number") {
      const value = Number(input.value);
      if (!isValidReference(value)) {
        scale[fieldName] = 0;
        if (isCustom) {
          const savedScale = customScales.find(({ id }) => id === scale.id);
          if (savedScale) {
            savedScale[fieldName] = 0;
          }
        } else {
          scaleSettings[scale.id][fieldName] = 0;
        }
        showStatus("換算基準必須介於 0.01 與 1e15 之間。", true);
        return;
      }
      scale[fieldName] = value;
      if (isCustom) {
        const savedScale = customScales.find(({ id }) => id === scale.id);
        if (savedScale) {
          savedScale[fieldName] = value;
        }
      } else {
        scaleSettings[scale.id][fieldName] = value;
      }
    } else {
      scale[fieldName] = input.value.slice(0, fieldName === "title" ? 40 : 24);
      if (isCustom) {
        const savedScale = customScales.find(({ id }) => id === scale.id);
        if (savedScale) {
          savedScale[fieldName] = scale[fieldName];
        }
      } else {
        scaleSettings[scale.id][fieldName] = scale[fieldName];
      }
      const title = label.parentElement?.parentElement?.querySelector(".scale-name");
      if (fieldName === "title" && title) {
        title.textContent = scale[fieldName] || "未命名尺度";
      }
      if (fieldName === "title") {
        renderDisplayUnitOptions();
      }
    }
    saveSettings();
  });
  label.appendChild(input);
  return label;
}

function renderScaleEditor(scale, definition, isCustom) {
  const editor = document.createElement("details");
  editor.className = "scale-editor";

  const summary = document.createElement("summary");
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = visibleScales.includes(scale.id);
  checkbox.setAttribute("aria-label", `在資訊卡顯示${scale.title}`);
  checkbox.addEventListener("click", (event) => event.stopPropagation());
  checkbox.addEventListener("change", () => {
    const nextVisible = checkbox.checked
      ? [...visibleScales, scale.id]
      : visibleScales.filter((id) => id !== scale.id);
    if (nextVisible.length === 0) {
      checkbox.checked = true;
      showStatus("請至少勾選一個卡片尺度。", true);
      return;
    }
    visibleScales = nextVisible;
    saveSettings();
  });

  const scaleName = document.createElement("span");
  scaleName.className = "scale-name";
  scaleName.textContent = scale.title;
  summary.append(checkbox, scaleName);
  editor.appendChild(summary);

  const fields = document.createElement("div");
  fields.className = "scale-editor-fields";
  fields.append(
    createScaleField(scale, "title", "顯示名稱", "text", isCustom),
    createScaleField(scale, "unit", "顯示單位", "text", isCustom)
  );
  fields.appendChild(createScaleField(
    scale,
    "referenceValue",
    definition?.referenceLabel || "每單位基準價格（元）",
    "number",
    isCustom
  ));

  if (isCustom) {
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-scale";
    removeButton.textContent = "刪除此自訂尺度";
    removeButton.addEventListener("click", () => {
      customScales = customScales.filter(({ id }) => id !== scale.id);
      visibleScales = visibleScales.filter((id) => id !== scale.id);
      if (visibleScales.length === 0) {
        visibleScales = ["directCash"];
      }
      if (selectedDisplayUnit === scale.id) {
        selectedDisplayUnit = "directCash";
      }
      renderScaleControls();
      renderDisplayUnitOptions();
      saveSettings();
    });
    fields.appendChild(removeButton);
  }

  editor.appendChild(fields);
  return editor;
}

function renderScaleControls() {
  scaleControls.replaceChildren();
  for (const definition of SCALE_DEFINITIONS) {
    scaleControls.appendChild(
      renderScaleEditor({ id: definition.id, ...scaleSettings[definition.id] }, definition, false)
    );
  }
  for (const scale of customScales) {
    scaleControls.appendChild(renderScaleEditor(scale, null, true));
  }
}

function handleAddCustomScale(event) {
  event.preventDefault();
  const title = customScaleTitle.value.trim();
  const unit = customScaleUnit.value.trim();
  const referenceValue = Number(customScaleReferenceValue.value);
  if (!title || !unit || !isValidReference(referenceValue)) {
    showStatus("請填寫尺度名稱、單位，以及介於 0.01 與 1e15 之間的每單位金額。", true);
    return;
  }
  if (customScales.length >= MAX_CUSTOM_SCALES) {
    showStatus(`最多可新增 ${MAX_CUSTOM_SCALES} 個自訂尺度。`, true);
    return;
  }

  const id = `custom-${crypto.randomUUID()}`;
  customScales.push({
    id,
    title: title.slice(0, 40),
    unit: unit.slice(0, 24),
    referenceValue
  });
  visibleScales = [...visibleScales, id];
  customScaleForm.reset();
  selectedDisplayUnit = id;
  renderScaleControls();
  renderDisplayUnitOptions();
  saveSettings();
}

async function loadSettings() {
  try {
    const defaults = {
      displayUnit: "directCash",
      visibleScales: DEFAULT_VISIBLE_SCALES,
      scaleSettings: defaultScaleSettings(),
      customScales: [],
      enabled: true
    };
    const settings = await chrome.storage.local.get(defaults);
    scaleSettings = normalizeScaleSettings(settings.scaleSettings);
    customScales = normalizeCustomScales(settings.customScales);

    const availableIds = new Set([
      ...SCALE_DEFINITIONS.map(({ id }) => id),
      ...customScales.map(({ id }) => id)
    ]);
    visibleScales = Array.isArray(settings.visibleScales)
      ? settings.visibleScales.filter((id) => availableIds.has(id))
      : [...DEFAULT_VISIBLE_SCALES];
    if (visibleScales.length === 0) {
      visibleScales = [...DEFAULT_VISIBLE_SCALES];
    }
    selectedDisplayUnit = availableIds.has(settings.displayUnit)
      ? settings.displayUnit
      : "directCash";
    enabledToggle.checked = settings.enabled !== false;

    renderDisplayUnitOptions();
    renderScaleControls();
  } catch (error) {
    showStatus("讀取設定失敗，請重新開啟設定面板。", true);
    console.error("無法讀取翻譯機設定：", error);
  }
}

displayUnit.addEventListener("change", () => {
  selectedDisplayUnit = displayUnit.value;
  saveSettings();
});
enabledToggle.addEventListener("change", () => saveSettings());
customScaleForm.addEventListener("submit", handleAddCustomScale);

// ---------------------------------------------------------------------------
// 網站範圍：預設只在 manifest 列出的政府／新聞網站運作；
// 其他網站由使用者在目前分頁手動授權（optional host permission＋動態註冊內容腳本）。
// ---------------------------------------------------------------------------
const siteButton = document.getElementById("toggle-site");
const siteNote = document.getElementById("site-note");
const siteList = document.getElementById("site-list");
const SITE_SCRIPT_PREFIX = "bt-site-";
const DEFAULT_SITE_NOTE = "預設只在政府網站與主要新聞網站運作；其他網站需由你手動啟用。";
let currentHost = null;
let currentTabId = null;

function sitePattern(hostname) {
  return `https://${hostname}/*`;
}

function isCoveredByManifest(hostname) {
  const patterns = (chrome.runtime.getManifest().content_scripts || []).flatMap((entry) => entry.matches);
  return patterns.some((pattern) => {
    const host = /^\*:\/\/([^/]+)\//u.exec(pattern)?.[1];
    if (!host) {
      return false;
    }
    if (host === "*") {
      return true;
    }
    if (host.startsWith("*.")) {
      const base = host.slice(2);
      return hostname === base || hostname.endsWith(`.${base}`);
    }
    return hostname === host;
  });
}

async function getSiteScripts() {
  const scripts = await chrome.scripting.getRegisteredContentScripts();
  return scripts.filter(({ id }) => id.startsWith(SITE_SCRIPT_PREFIX));
}

async function refreshSiteUi() {
  try {
    const sites = await getSiteScripts();
    siteList.replaceChildren();
    for (const script of sites) {
      const hostname = script.id.slice(SITE_SCRIPT_PREFIX.length);
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = hostname;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "移除";
      remove.addEventListener("click", () => void disableSite(hostname));
      item.append(name, remove);
      siteList.appendChild(item);
    }

    siteNote.textContent = DEFAULT_SITE_NOTE;
    if (!currentHost) {
      siteButton.hidden = true;
      return;
    }
    if (isCoveredByManifest(currentHost)) {
      siteNote.textContent = `${currentHost} 屬於預設支援的網站，已自動啟用。`;
      siteButton.hidden = true;
      return;
    }
    const enabled = sites.some(({ id }) => id === SITE_SCRIPT_PREFIX + currentHost);
    siteButton.hidden = false;
    siteButton.dataset.enabled = String(enabled);
    siteButton.textContent = enabled ? `在 ${currentHost} 停用` : `在 ${currentHost} 啟用`;
  } catch (error) {
    console.error("無法讀取網站設定：", error);
    showStatus("無法讀取網站設定。", true);
  }
}

async function enableSite(hostname) {
  const pattern = sitePattern(hostname);
  // chrome.permissions.request 必須緊接在使用者點擊之後呼叫（之前不可有 await）。
  const granted = await chrome.permissions.request({ origins: [pattern] });
  if (!granted) {
    showStatus("未授權此網站，無法啟用。", true);
    return;
  }
  try {
    const id = SITE_SCRIPT_PREFIX + hostname;
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
    if (existing.length === 0) {
      await chrome.scripting.registerContentScripts([{
        id,
        matches: [pattern],
        js: ["content.js"],
        css: ["styles.css"],
        runAt: "document_idle",
        persistAcrossSessions: true
      }]);
    }
    if (currentTabId !== null) {
      const [{ result: alreadyLoaded }] = await chrome.scripting.executeScript({
        target: { tabId: currentTabId },
        func: () => Boolean(window.__btExtLoaded)
      });
      if (!alreadyLoaded) {
        await chrome.scripting.insertCSS({ target: { tabId: currentTabId }, files: ["styles.css"] });
        await chrome.scripting.executeScript({ target: { tabId: currentTabId }, files: ["content.js"] });
      }
    }
    showStatus(`已在 ${hostname} 啟用`);
  } catch (error) {
    console.error("無法啟用網站：", error);
    showStatus("啟用失敗，請再試一次。", true);
  }
  await refreshSiteUi();
}

async function disableSite(hostname) {
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [SITE_SCRIPT_PREFIX + hostname] });
    await chrome.permissions.remove({ origins: [sitePattern(hostname)] });
    showStatus("已停用；已開啟的頁面重新整理後生效。");
  } catch (error) {
    console.error("無法停用網站：", error);
    showStatus("停用失敗，請再試一次。", true);
  }
  await refreshSiteUi();
}

async function loadCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url) {
      const url = new URL(tab.url);
      if ((url.protocol === "http:" || url.protocol === "https:") && !url.hostname.includes(":")) {
        currentHost = url.hostname;
        currentTabId = tab.id ?? null;
      }
    }
  } catch (error) {
    console.error("無法取得目前分頁：", error);
  }
  await refreshSiteUi();
}

siteButton.addEventListener("click", () => {
  if (!currentHost) {
    return;
  }
  if (siteButton.dataset.enabled === "true") {
    void disableSite(currentHost);
  } else {
    void enableSite(currentHost);
  }
});

void loadSettings();
void loadCurrentTab();

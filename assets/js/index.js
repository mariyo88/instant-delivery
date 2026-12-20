const API_BASE = "https://instant-delivery-engine-cwbhusfcmq-ew.a.run.app";
const EXTRACT_URL = API_BASE + "/api/delivery/extract";
const PRINT_URL = API_BASE + "/api/print/delivery-labels";
const DELIVERIES_URL = API_BASE + "/api/deliveries";
const STORAGE_KEY = "firstcode.instantDeliveries";
const SETTINGS_KEY = "firstcode.instantPrintSettings";
const DEFAULT_SETTINGS = { format: "PREMIUM_A4_2x3", language: "sr" };
const LANGUAGE_VALUES = ["sr", "en"];

const home = document.getElementById("home");
const form = document.getElementById("composer");
const prompt = document.getElementById("prompt");
const send = document.getElementById("send");
const suggestions = document.getElementById("suggestions");
const chat = document.getElementById("chat");
const savedPanel = document.getElementById("savedPanel");
const savedList = document.getElementById("savedList");
const savedEmpty = document.getElementById("savedEmpty");
const savedCount = document.getElementById("savedCount");
const printSavedBtn = document.getElementById("printSaved");
const clearSavedBtn = document.getElementById("clearSaved");
const selectAllSavedBtn = document.getElementById("selectAllSaved");
const savedPagination = document.getElementById("savedPagination");
const savedPageInfo = document.getElementById("savedPageInfo");
const savedPrevPage = document.getElementById("savedPrevPage");
const savedNextPage = document.getElementById("savedNextPage");
const PAGE_SIZE = 6;
let currentPage = 1;
let savedDeliveries = [];
let savedListRequest = 0;
let savedListLoading = false;
let savedListError = false;
let authKnown = false;
let activeSessionKey;
let savedListPromise = Promise.resolve();
const appLanguageToggle = document.getElementById("appLanguage");
const editModal = document.getElementById("editModal");
const editForm = document.getElementById("editForm");
const editModalClose = document.getElementById("editModalClose");
const editCancelBtn = document.getElementById("editCancel");
const editPrintBtn = document.getElementById("editPrint");
const editSaveBtn = document.getElementById("editSave");
const confirmModal = document.getElementById("confirmModal");
const confirmModalClose = document.getElementById("confirmModalClose");
const confirmModalTitle = document.getElementById("confirmModalTitle");
const confirmModalMessage = document.getElementById("confirmModalMessage");
const confirmCancelBtn = document.getElementById("confirmCancel");
const confirmOkBtn = document.getElementById("confirmOk");
let confirmAction = null;
const pdfPreviewModal = document.getElementById("pdfPreviewModal");
const pdfPreviewClose = document.getElementById("pdfPreviewClose");
const pdfPreviewDownload = document.getElementById("pdfPreviewDownload");
const pdfPreviewPrint = document.getElementById("pdfPreviewPrint");
const pdfPreviewPages = document.getElementById("pdfPreviewPages");
const pdfPreviewStatus = document.getElementById("pdfPreviewStatus");
const pdfPreviewStatusText = document.getElementById("pdfPreviewStatusText");
const PDFJS_SRC = "vendors/pdfjs/pdf.min.js";
const PDFJS_WORKER = "vendors/pdfjs/pdf.worker.min.js";
let pdfjsLoader = null;
let pdfPreviewUrl = null;
let pdfPreviewData = null;
let pdfPreviewDoc = null;
let pdfPreviewFilename = "dostave.pdf";
let pdfPreviewRequest = 0;
let pdfPreviewRenderWidth = 0;
let pdfPreviewResizeTimer = 0;
let pdfPreviewRenderToken = 0;
const editId = document.getElementById("editId");
const editFullName = document.getElementById("editFullName");
const editPhone = document.getElementById("editPhone");
const editEmail = document.getElementById("editEmail");
const editStreet = document.getElementById("editStreet");
const editCity = document.getElementById("editCity");
const editPostal = document.getElementById("editPostal");
const editCountry = document.getElementById("editCountry");
const editPayer = document.getElementById("editPayer");
const editCod = document.getElementById("editCod");
const editShipmentType = document.getElementById("editShipmentType");
const editShipmentName = document.getElementById("editShipmentName");
const objectUrls = [];
let busy = false;
let printingBatch = false;
let selectedLanguage = getStoredLanguage();
let confirmCopy = null;

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const data = raw ? JSON.parse(raw) : {};
    const theme = data.theme === "light" || data.theme === "dark" ? data.theme : undefined;
    return {
      format: getStoredFormat(),
      language: LANGUAGE_VALUES.includes(data.language) ? data.language : DEFAULT_SETTINGS.language,
      ...(theme ? { theme } : {})
    };
  } catch (e) {
    return { ...DEFAULT_SETTINGS };
  }
}

function persistSettings(settings) {
  const next = { ...loadSettings(), ...settings };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
}

function getSelectedFormat() {
  return loadSettings().format || DEFAULT_SETTINGS.format;
}

function getSelectedLanguage() {
  return selectedLanguage || DEFAULT_SETTINGS.language;
}

function setLanguage(language) {
  selectedLanguage = persistStoredLanguage(language);
  document.documentElement.lang = selectedLanguage;
  if (appLanguageToggle) {
    appLanguageToggle.querySelectorAll("button").forEach((button) => {
      const active = button.dataset.lang === selectedLanguage;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }
  applyI18n(document);
  syncThemeToggle(document);
  refreshDynamicCopy();
  renderSavedList();
}

function iconLabel(icon, label) {
  return '<i class="fas ' + icon + '" aria-hidden="true"></i> ' + label;
}

function isSignedIn() {
  return !!(window.FirstCodeAuth && window.FirstCodeAuth.isReady && window.FirstCodeAuth.isSignedIn);
}

function requireSignIn() {
  if (isSignedIn()) return true;
  if (window.FirstCodeAuth && typeof window.FirstCodeAuth.requireSignIn === "function") {
    return window.FirstCodeAuth.requireSignIn();
  }
  alert(t("loginRequired"));
  return false;
}

function refreshDynamicCopy() {
  document.querySelectorAll("[data-ui]").forEach((el) => {
    const ui = el.dataset.ui;
    if (ui === "extracting") {
      el.textContent = t("extracting");
    } else if (ui === "unnamed") {
      el.textContent = t("unnamed");
    } else if (ui === "i18n-message") {
      el.textContent = t(el.dataset.messageKey);
    } else if (ui === "edit" || ui === "remove") {
      const label = t(ui);
      el.setAttribute("aria-label", label);
      el.title = label;
    } else if (ui === "save" || ui === "saved") {
      el.innerHTML = iconLabel(ui === "saved" ? "fa-check" : "fa-bookmark", t(ui));
    } else if (ui === "print") {
      el.innerHTML = iconLabel("fa-print", t("print"));
    } else if (ui === "cod") {
      const span = el.querySelector("span");
      if (span) span.textContent = t("codLine", { amount: formatMoney(el.dataset.amount) });
    } else if (ui === "payer") {
      const span = el.querySelector("span");
      if (span) span.textContent = t("payerLine", { payer: formatPayer(el.dataset.payer) });
    } else if (ui === "shipment") {
      const span = el.querySelector("span");
      if (span) {
        span.textContent = t("shipmentLine", {
          shipment: formatShipmentSummary(el.dataset.shipmentType, el.dataset.shipmentName)
        });
      }
    }
  });

  if (pdfPreviewStatusText.dataset.state === "loading") {
    pdfPreviewStatusText.textContent = t("preparingPreview");
  }
  if (confirmModal.classList.contains("is-open")) applyConfirmCopy();
}

function syncSettingsControls() {
  setLanguage(loadSettings().language);
}

function saveSettingsFromControls() {
  persistSettings({
    language: getSelectedLanguage()
  });
}

function syncSendButton() {
  send.disabled = prompt.value.trim().length === 0 || busy;
}

function resizePrompt() {
  prompt.style.height = "auto";
  prompt.style.height = Math.min(prompt.scrollHeight, 144) + "px";
}

function loadSaved() {
  return savedDeliveries;
}

function readLegacyDeliveries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}

function deliveryForApi(delivery) {
  const clean = {};
  [
    "fullName",
    "phoneNumber",
    "email",
    "streetAddress",
    "city",
    "postalCode",
    "country",
    "payerType",
    "shipmentType",
    "shipmentName"
  ].forEach((key) => {
    if (!delivery || delivery[key] == null) return;
    const value = String(delivery[key]).trim();
    if (value) clean[key] = value;
  });
  if (delivery && delivery.codAmount != null && delivery.codAmount !== "") {
    clean.codAmount = delivery.codAmount;
  }
  return clean;
}

function normalizeSaved(record) {
  const delivery = record && record.delivery ? record.delivery : {};
  return {
    id: record.id,
    savedAt: record.savedAt,
    updatedAt: record.updatedAt || null,
    readyForPrint: record.readyForPrint === true,
    delivery: {
      fullName: delivery.fullName || "",
      phoneNumber: delivery.phoneNumber || "",
      email: delivery.email || "",
      streetAddress: delivery.streetAddress || "",
      city: delivery.city || "",
      postalCode: delivery.postalCode || "",
      country: delivery.country || "",
      payerType: delivery.payerType || "",
      codAmount: delivery.codAmount != null && delivery.codAmount !== "" ? delivery.codAmount : null,
      shipmentType: delivery.shipmentType || "",
      shipmentName: delivery.shipmentName || ""
    }
  };
}

async function getAccessToken() {
  if (!window.FirstCodeAuth || typeof window.FirstCodeAuth.getToken !== "function") return null;
  return window.FirstCodeAuth.getToken();
}

async function deliveriesRequest(path, options) {
  const token = await getAccessToken();
  if (!token) {
    const error = new Error(t("loginRequired"));
    error.status = 401;
    throw error;
  }
  let response;
  try {
    response = await fetch(DELIVERIES_URL + path, {
      method: options.method,
      headers: {
        Accept: "application/json",
        Authorization: "Bearer " + token,
        ...(options.body ? { "Content-Type": "application/json" } : {})
      },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  } catch (cause) {
    const error = new Error(t("listRequestFailed"));
    error.status = 0;
    error.cause = cause;
    throw error;
  }
  if (response.status === 204) return null;
  if (!response.ok) {
    const error = new Error(response.status === 401 ? t("loginRequired") : t("listRequestFailed"));
    error.status = response.status;
    throw error;
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function recordForApi(item) {
  const body = { delivery: deliveryForApi(item.delivery) };
  if (isUuid(item.id)) body.id = item.id;
  if (item.savedAt) body.savedAt = item.savedAt;
  if (item.updatedAt) body.updatedAt = item.updatedAt;
  if (item.readyForPrint === true) body.readyForPrint = true;
  return body;
}

async function importLegacyDeliveries() {
  const local = readLegacyDeliveries();
  if (!local.length) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  const remaining = [];
  for (let i = 0; i < local.length; i++) {
    const item = local[i];
    if (!item || !item.delivery) continue;
    try {
      await deliveriesRequest("", { method: "POST", body: recordForApi(item) });
    } catch (error) {
      if (error.status === 400) continue;
      remaining.push(...local.slice(i).filter((entry) => entry && entry.delivery));
      break;
    }
  }
  if (remaining.length === 0) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
}

async function refreshSavedFromServer(sessionKey) {
  const requestId = ++savedListRequest;
  currentPage = 1;
  savedDeliveries = [];
  savedListError = false;
  savedListLoading = sessionKey != null;
  renderSavedList();

  savedListPromise = (async () => {
    if (sessionKey == null) return;
    try {
      await importLegacyDeliveries();
      if (requestId !== savedListRequest) return;
      const list = await deliveriesRequest("", { method: "GET" });
      if (requestId !== savedListRequest) return;
      if (!Array.isArray(list)) throw new Error(t("listLoadFailed"));
      savedDeliveries = list.map(normalizeSaved);
    } catch (error) {
      if (requestId !== savedListRequest) return;
      savedDeliveries = [];
      savedListError = true;
      console.warn("[deliveries] load failed", error);
    }
  })();

  try {
    await savedListPromise;
  } finally {
    if (requestId === savedListRequest) {
      savedListLoading = false;
      renderSavedList();
    }
  }
}

function deliveryKey(delivery) {
  return [
    delivery.fullName || "",
    delivery.streetAddress || "",
    delivery.city || "",
    delivery.phoneNumber || "",
    delivery.codAmount || ""
  ].join("|").toLowerCase();
}

function isAlreadySaved(delivery) {
  const key = deliveryKey(delivery);
  return loadSaved().some((item) => deliveryKey(item.delivery) === key);
}

function toPrintAddress(delivery) {
  return {
    name: delivery.fullName || t("unnamed"),
    street: delivery.streetAddress || "-",
    city: delivery.city || "-",
    zip: delivery.postalCode || "",
    phone: delivery.phoneNumber || "-",
    country: delivery.country || "Serbia",
    payerType: delivery.payerType || null,
    codAmount: delivery.codAmount != null ? delivery.codAmount : null,
    email: delivery.email || null,
    shipmentType: delivery.shipmentType || null,
    shipmentName: delivery.shipmentName || null
  };
}

function toNameFilename(name) {
  const cleaned = String(name || "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, " ");
  return cleaned ? cleaned + " " + t("filenameSuffix") : t("filenameDefault");
}

function formatMoney(value) {
  if (value == null || value === "") return "";
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  const locale = getSelectedLanguage() === "en" ? "en-GB" : "sr-RS";
  return num.toLocaleString(locale) + " RSD";
}

function formatPayer(value) {
  if (!value) return "";
  if (value === "SENDER") return t("sender");
  if (value === "RECEIVER") return t("receiver");
  return value;
}

function foldShipmentType(value) {
  return String(value).trim().toLowerCase()
    .replace(/š/g, "s")
    .replace(/đ/g, "d")
    .replace(/č/g, "c")
    .replace(/ć/g, "c")
    .replace(/ž/g, "z");
}

function formatShipmentType(value) {
  if (!value) return "";
  const known = {
    paket: "shipmentTypePaket",
    dokument: "shipmentTypeDokument",
    pismo: "shipmentTypePismo",
    paleta: "shipmentTypePaleta",
    "post express": "shipmentTypePostExpress",
    postexpress: "shipmentTypePostExpress",
    pe: "shipmentTypePostExpress",
    preporucena: "shipmentTypeRegistered",
    "preporucena inostranstvo": "shipmentTypeRegisteredIntl",
    ems: "shipmentTypeEms",
    "vrednosno pismo": "shipmentTypeValueLetter",
    vrednosno: "shipmentTypeValueLetter"
  };
  const key = known[foldShipmentType(value)];
  return key ? t(key) : value;
}

function formatShipmentSummary(shipmentType, shipmentName) {
  return [formatShipmentType(shipmentType), shipmentName].filter(Boolean).join(" · ");
}

function addMessage(role, content, messageKey) {
  chat.classList.add("is-visible");
  home.classList.add("is-chatting");
  const row = document.createElement("div");
  row.className = "chat-row " + role;
  const bubble = document.createElement("div");
  bubble.className = "chat-bubble";
  if (typeof content === "string") {
    bubble.textContent = content;
    if (messageKey) {
      bubble.dataset.ui = "i18n-message";
      bubble.dataset.messageKey = messageKey;
    }
  } else {
    bubble.appendChild(content);
  }
  row.appendChild(bubble);
  chat.appendChild(row);
  chat.scrollTop = chat.scrollHeight;
  return { row, bubble };
}

function addUserMessage(text) {
  const textEl = document.createElement("div");
  textEl.className = "chat-text";
  textEl.textContent = text;

  const actions = document.createElement("div");
  actions.className = "chat-actions";

  const { row, bubble } = addMessage("user", textEl);
  row.appendChild(actions);
  return { bubble, actions };
}

function editSourceText(text) {
  prompt.value = text;
  resizePrompt();
  syncSendButton();
  prompt.focus();
  prompt.setSelectionRange(prompt.value.length, prompt.value.length);
}

function showLoading(actions) {
  actions.replaceChildren();
  actions.classList.add("is-visible");
  const loading = document.createElement("div");
  loading.className = "chat-loading";
  loading.innerHTML = '<span class="chat-loading-dots" aria-hidden="true"><span></span><span></span><span></span></span><span data-ui="extracting"></span>';
  loading.querySelector("[data-ui='extracting']").textContent = t("extracting");
  actions.appendChild(loading);
}

function iconButton(tag, icon, label) {
  const el = document.createElement(tag);
  el.className = "msg-btn";
  el.setAttribute("aria-label", label);
  el.title = label;
  el.innerHTML = '<i class="fas ' + icon + '" aria-hidden="true"></i>';
  return el;
}

function fillMessageActions(actions, sourceText) {
  actions.replaceChildren();
  actions.classList.add("is-visible");

  const edit = iconButton("button", "fa-pen", t("edit"));
  edit.dataset.ui = "edit";
  edit.type = "button";
  edit.addEventListener("click", () => editSourceText(sourceText));
  actions.appendChild(edit);
  return edit;
}

function metaItem(icon, text) {
  if (!text) return null;
  const li = document.createElement("li");
  li.innerHTML = '<i class="fas ' + icon + '" aria-hidden="true"></i><span></span>';
  li.querySelector("span").textContent = text;
  return li;
}

function createDeliveryCard(delivery) {
  const card = document.createElement("div");
  card.className = "delivery-card";

  const title = document.createElement("h3");
  title.className = "delivery-card-title";
  title.textContent = delivery.fullName || t("unnamed");
  if (!delivery.fullName) title.dataset.ui = "unnamed";

  const meta = document.createElement("ul");
  meta.className = "delivery-card-meta";

  const addressParts = [delivery.streetAddress, [delivery.postalCode, delivery.city].filter(Boolean).join(" "), delivery.country]
    .filter(Boolean)
    .join(", ");

  const codItem = metaItem("fa-money-bill", delivery.codAmount != null ? t("codLine", { amount: formatMoney(delivery.codAmount) }) : "");
  if (codItem) {
    codItem.dataset.ui = "cod";
    codItem.dataset.amount = String(delivery.codAmount);
  }
  const payerItem = metaItem("fa-user-check", delivery.payerType ? t("payerLine", { payer: formatPayer(delivery.payerType) }) : "");
  if (payerItem) {
    payerItem.dataset.ui = "payer";
    payerItem.dataset.payer = delivery.payerType;
  }
  const shipmentSummary = formatShipmentSummary(delivery.shipmentType, delivery.shipmentName);
  const shipmentItem = metaItem("fa-box", shipmentSummary ? t("shipmentLine", { shipment: shipmentSummary }) : "");
  if (shipmentItem) {
    shipmentItem.dataset.ui = "shipment";
    shipmentItem.dataset.shipmentType = delivery.shipmentType || "";
    shipmentItem.dataset.shipmentName = delivery.shipmentName || "";
  }

  [
    metaItem("fa-phone", delivery.phoneNumber),
    metaItem("fa-envelope", delivery.email),
    metaItem("fa-map-marker-alt", addressParts),
    codItem,
    payerItem,
    shipmentItem
  ].forEach((item) => {
    if (item) meta.appendChild(item);
  });

  const actions = document.createElement("div");
  actions.className = "delivery-card-actions";

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "action-btn";
  const saved = isAlreadySaved(delivery);
  saveBtn.classList.toggle("is-saved", saved);
  saveBtn.dataset.ui = saved ? "saved" : "save";
  saveBtn.innerHTML = iconLabel(saved ? "fa-check" : "fa-bookmark", t(saveBtn.dataset.ui));
  saveBtn.disabled = saved;
  if (!saved && !isSignedIn()) saveBtn.title = t("loginRequired");
  saveBtn.addEventListener("click", async () => {
    if (!requireSignIn()) return;
    saveBtn.disabled = true;
    try {
      if (!await saveDelivery(delivery)) {
        saveBtn.disabled = isAlreadySaved(delivery);
        return;
      }
      saveBtn.classList.add("is-saved");
      saveBtn.disabled = true;
      saveBtn.title = "";
      saveBtn.dataset.ui = "saved";
      saveBtn.innerHTML = iconLabel("fa-check", t("saved"));
    } catch (error) {
      saveBtn.disabled = false;
      alert(error.message || t("listRequestFailed"));
    }
  });

  const printBtn = document.createElement("button");
  printBtn.type = "button";
  printBtn.className = "action-btn";
  printBtn.dataset.ui = "print";
  printBtn.innerHTML = iconLabel("fa-print", t("print"));
  printBtn.addEventListener("click", async () => {
    printBtn.disabled = true;
    try {
      await previewDeliveries([delivery], toNameFilename(delivery.fullName));
    } catch (error) {
      alert(error.message || t("printFailed"));
    } finally {
      printBtn.disabled = false;
    }
  });

  actions.append(saveBtn, printBtn);
  card.append(title, meta, actions);
  return card;
}

function focusParsedAction(button) {
  if (!button || button.disabled) return;
  window.setTimeout(() => {
    button.focus({ focusVisible: true });
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, 0);
}

async function saveDelivery(delivery) {
  if (!requireSignIn()) return false;
  await savedListPromise;
  if (isAlreadySaved(delivery)) {
    renderSavedList();
    return true;
  }

  const id = (crypto.randomUUID && crypto.randomUUID()) || null;
  const saved = normalizeSaved(await deliveriesRequest("", {
    method: "POST",
    body: recordForApi({
      id: id,
      savedAt: new Date().toISOString(),
      readyForPrint: true,
      delivery: delivery
    })
  }));
  savedDeliveries = [saved, ...savedDeliveries.filter((item) => item.id !== saved.id)];
  currentPage = 1;
  renderSavedList();
  return true;
}

async function removeSaved(id) {
  try {
    await deliveriesRequest("/" + encodeURIComponent(id), { method: "DELETE" });
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  savedDeliveries = savedDeliveries.filter((item) => item.id !== id);
  renderSavedList();
}

function getReadyItems() {
  return loadSaved().filter((item) => item.readyForPrint);
}

function applySavedList(list) {
  if (!Array.isArray(list)) throw new Error(t("listRequestFailed"));
  savedDeliveries = list.map(normalizeSaved);
}

function replaceSaved(updated) {
  const next = normalizeSaved(updated);
  const index = savedDeliveries.findIndex((item) => item.id === next.id);
  if (index < 0) return next;
  savedDeliveries[index] = next;
  return next;
}

async function setReadyForPrint(id, readyForPrint) {
  const updated = await deliveriesRequest("/" + encodeURIComponent(id), {
    method: "PATCH",
    body: { readyForPrint: readyForPrint }
  });
  replaceSaved(updated);
}

async function setReadyForPrintMany(ids, readyForPrint) {
  const body = { readyForPrint: readyForPrint };
  if (ids) body.ids = ids;
  applySavedList(await deliveriesRequest("", { method: "PATCH", body: body }));
}

function updatePrintButtonLabel() {
  const readyCount = getReadyItems().length;
  if (printingBatch) {
    printSavedBtn.innerHTML = iconLabel("fa-spinner fa-spin", t("printing"));
  } else if (readyCount > 0) {
    printSavedBtn.innerHTML = iconLabel("fa-print", t("printCount", { count: readyCount }));
  } else {
    printSavedBtn.innerHTML = iconLabel("fa-print", t("print"));
  }
}

function updateSelectAllButton(list) {
  const hasItems = list.length > 0;
  selectAllSavedBtn.classList.toggle("is-hidden", !hasItems);
  if (!hasItems) return;

  const allReady = list.every((item) => item.readyForPrint);
  selectAllSavedBtn.textContent = allReady ? t("clearReady") : t("markAllReady");
}

async function toggleReadyForPrintAll() {
  const list = loadSaved();
  if (!list.length || busy) return;

  const allReady = list.every((item) => item.readyForPrint);
  busy = true;
  renderSavedList();
  try {
    await setReadyForPrintMany(null, !allReady);
  } catch (error) {
    alert(error.message || t("listRequestFailed"));
  } finally {
    busy = false;
    renderSavedList();
  }
}

async function toggleReadyForPrint(id) {
  const item = findSaved(id);
  if (!item || busy) return;

  busy = true;
  renderSavedList();
  try {
    await setReadyForPrint(id, !item.readyForPrint);
  } catch (error) {
    alert(error.message || t("listRequestFailed"));
  } finally {
    busy = false;
    renderSavedList();
  }
}

function findSaved(id) {
  return loadSaved().find((item) => item.id === id) || null;
}

function openEditModal(id) {
  const item = findSaved(id);
  if (!item) return;

  const delivery = item.delivery || {};
  editId.value = item.id;
  editFullName.value = delivery.fullName || "";
  editPhone.value = delivery.phoneNumber || "";
  editEmail.value = delivery.email || "";
  editStreet.value = delivery.streetAddress || "";
  editCity.value = delivery.city || "";
  editPostal.value = delivery.postalCode || "";
  editCountry.value = delivery.country || "";
  editPayer.value = delivery.payerType || "";
  editCod.value = delivery.codAmount != null && delivery.codAmount !== "" ? delivery.codAmount : "";
  editShipmentType.value = delivery.shipmentType || "";
  editShipmentName.value = delivery.shipmentName || "";

  editModal.classList.add("is-open");
  editModal.setAttribute("aria-hidden", "false");
  editSaveBtn.focus();
}

function closeEditModal() {
  editModal.classList.remove("is-open");
  editModal.setAttribute("aria-hidden", "true");
  editForm.reset();
  editId.value = "";
}

function applyConfirmCopy() {
  if (!confirmCopy) return;
  confirmModalTitle.textContent = t(confirmCopy.titleKey);
  confirmModalMessage.textContent = t(confirmCopy.messageKey, confirmCopy.messageParams);
  confirmOkBtn.innerHTML = iconLabel("fa-trash", t(confirmCopy.confirmKey));
}

function openConfirmModal({ titleKey, messageKey, messageParams, confirmKey, onConfirm }) {
  confirmCopy = {
    titleKey: titleKey || "confirm",
    messageKey: messageKey || "",
    messageParams: messageParams || null,
    confirmKey: confirmKey || "delete"
  };
  applyConfirmCopy();
  confirmAction = typeof onConfirm === "function" ? onConfirm : null;
  confirmModal.classList.add("is-open");
  confirmModal.setAttribute("aria-hidden", "false");
  confirmOkBtn.focus();
}

function closeConfirmModal() {
  confirmModal.classList.remove("is-open");
  confirmModal.setAttribute("aria-hidden", "true");
  confirmAction = null;
  confirmCopy = null;
}

function requestRemoveSaved(id) {
  const item = findSaved(id);
  const name = item && item.delivery && item.delivery.fullName
    ? item.delivery.fullName
    : t("thisDelivery");

  openConfirmModal({
    titleKey: "deleteDeliveryTitle",
    messageKey: "deleteDeliveryMessage",
    messageParams: { name: name },
    confirmKey: "delete",
    onConfirm: () => removeSaved(id)
  });
}

function requestClearSaved() {
  if (!loadSaved().length) return;

  openConfirmModal({
    titleKey: "deleteListTitle",
    messageKey: "deleteListMessage",
    confirmKey: "deleteAll",
    onConfirm: () => clearSaved()
  });
}

function readEditFormDelivery() {
  const fullName = editFullName.value.trim();
  const streetAddress = editStreet.value.trim();
  const city = editCity.value.trim();
  if (!fullName || !streetAddress || !city) {
    throw new Error(t("requiredFields"));
  }

  const codRaw = editCod.value.trim();
  let codAmount = null;
  if (codRaw !== "") {
    const parsed = Number(codRaw);
    if (Number.isNaN(parsed) || parsed < 0) {
      throw new Error(t("invalidCod"));
    }
    codAmount = parsed;
  }

  return {
    fullName,
    phoneNumber: editPhone.value.trim() || null,
    email: editEmail.value.trim() || null,
    streetAddress,
    city,
    postalCode: editPostal.value.trim() || null,
    country: editCountry.value.trim() || null,
    payerType: editPayer.value || null,
    codAmount,
    shipmentType: editShipmentType.value.trim() || null,
    shipmentName: editShipmentName.value.trim() || null
  };
}

async function clearSaved() {
  await deliveriesRequest("", { method: "DELETE" });
  currentPage = 1;
  savedDeliveries = [];
  renderSavedList();
}

async function updateSavedDelivery(id, delivery) {
  const index = savedDeliveries.findIndex((item) => item.id === id);
  if (index < 0) return false;

  let updated;
  try {
    updated = await deliveriesRequest("/" + encodeURIComponent(id), {
      method: "PUT",
      body: { delivery: deliveryForApi(delivery) }
    });
  } catch (error) {
    if (error.status !== 404) throw error;
    savedDeliveries = savedDeliveries.filter((item) => item.id !== id);
    renderSavedList();
    return false;
  }
  savedDeliveries[index] = normalizeSaved(updated);
  renderSavedList();
  return true;
}

function getTotalPages(listLength) {
  return Math.max(1, Math.ceil(listLength / PAGE_SIZE));
}

function clampCurrentPage(listLength) {
  const totalPages = getTotalPages(listLength);
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;
}

function getPageItems(list) {
  clampCurrentPage(list.length);
  const start = (currentPage - 1) * PAGE_SIZE;
  return list.slice(start, start + PAGE_SIZE);
}

function updatePagination(listLength) {
  const totalPages = getTotalPages(listLength);
  const show = listLength > PAGE_SIZE;
  savedPagination.classList.toggle("is-visible", show);
  savedPageInfo.textContent = currentPage + " / " + totalPages;
  savedPrevPage.disabled = currentPage <= 1 || busy;
  savedNextPage.disabled = currentPage >= totalPages || busy;
}

function renderSavedList() {
  const list = loadSaved();
  clampCurrentPage(list.length);

  const readyCount = list.filter((item) => item.readyForPrint).length;
  savedCount.textContent = readyCount > 0
    ? "(" + readyCount + "/" + list.length + ")"
    : "(" + list.length + ")";

  const signedIn = isSignedIn();
  const waiting = !authKnown || savedListLoading;
  printSavedBtn.disabled = readyCount === 0 || busy || waiting;
  printSavedBtn.title = signedIn || readyCount === 0 ? "" : t("loginRequired");
  clearSavedBtn.disabled = list.length === 0 || busy || waiting;
  selectAllSavedBtn.disabled = list.length === 0 || busy || waiting;
  savedPanel.setAttribute("aria-busy", waiting ? "true" : "false");
  savedEmpty.classList.toggle("is-hidden", list.length > 0);
  if (list.length === 0) {
    if (waiting) savedEmpty.textContent = t("listLoading");
    else if (savedListError) savedEmpty.textContent = t("listLoadFailed");
    else savedEmpty.textContent = signedIn ? t("savedEmpty") : t("loginToUseList");
  }
  updateSelectAllButton(list);
  updatePrintButtonLabel();
  updatePagination(list.length);
  savedList.replaceChildren();

  getPageItems(list).forEach((item) => {
    const selected = item.readyForPrint === true;
    const row = document.createElement("div");
    row.className = "saved-item" + (selected ? " is-selected" : "");
    row.setAttribute("role", "button");
    row.setAttribute("tabindex", "0");
    row.setAttribute(
      "aria-pressed",
      selected ? "true" : "false"
    );
    row.setAttribute(
      "aria-label",
      (selected ? t("selectedItem", { name: item.delivery.fullName || t("deliveryNoun") }) : t("selectItem", { name: item.delivery.fullName || t("deliveryNoun") }))
    );

    const body = document.createElement("div");
    body.className = "saved-item-body";

    const title = document.createElement("p");
    title.className = "saved-item-title";
    title.textContent = item.delivery.fullName || t("unnamed");
    if (!item.delivery.fullName) title.dataset.ui = "unnamed";

    const heading = document.createElement("div");
    heading.className = "saved-item-heading";
    heading.append(title);

    if (selected) {
      const flag = document.createElement("span");
      flag.className = "saved-item-flag";
      flag.textContent = t("readyForPrint");
      heading.append(flag);
    }

    body.append(heading);

    if (item.delivery.streetAddress) {
      const meta = document.createElement("p");
      meta.className = "saved-item-meta";
      meta.textContent = item.delivery.streetAddress;
      body.append(meta);
    }

    if (item.delivery.phoneNumber) {
      const phone = document.createElement("p");
      phone.className = "saved-item-phone";
      phone.textContent = item.delivery.phoneNumber;
      body.append(phone);
    }

    const actions = document.createElement("div");
    actions.className = "saved-item-actions";

    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "saved-item-edit";
    edit.dataset.ui = "edit";
    edit.setAttribute("aria-label", t("edit"));
    edit.title = t("edit");
    edit.innerHTML = '<i class="fas fa-pen" aria-hidden="true"></i>';
    edit.addEventListener("click", (event) => {
      event.stopPropagation();
      openEditModal(item.id);
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "saved-item-remove";
    remove.dataset.ui = "remove";
    remove.setAttribute("aria-label", t("remove"));
    remove.title = t("remove");
    remove.innerHTML = '<i class="fas fa-times" aria-hidden="true"></i>';
    remove.addEventListener("click", (event) => {
      event.stopPropagation();
      requestRemoveSaved(item.id);
    });

    actions.append(edit, remove);

    row.addEventListener("click", () => {
      toggleReadyForPrint(item.id);
    });

    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        row.click();
      }
    });

    row.append(body, actions);
    savedList.appendChild(row);
  });
}

async function extractDelivery(text) {
  const response = await fetch(EXTRACT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "Accept-Language": getSelectedLanguage()
    },
    body: JSON.stringify({ text })
  });

  const type = response.headers.get("Content-Type") || "";
  const data = type.includes("json") ? await response.json() : null;

  if (!response.ok) {
    throw new Error((data && (data.message || data.error)) || t("extractFailed"));
  }

  if (!data || !data.fullName || !data.streetAddress || !data.city) {
    throw new Error(t("incompleteAddress"));
  }

  return data;
}

async function printDeliveries(deliveries, filename) {
  const response = await fetch(PRINT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/pdf",
      "Accept-Language": getSelectedLanguage()
    },
    body: JSON.stringify({
      addresses: deliveries.map(toPrintAddress),
      format: getSelectedFormat()
    })
  });

  const type = response.headers.get("Content-Type") || "";
  if (!response.ok) {
    let message = t("printFailed");
    if (type.includes("json")) {
      const data = await response.json();
      message = data.message || data.error || message;
    }
    throw new Error(message);
  }

  const bytes = await response.blob();
  const name = filename || t("filenameDeliveries");
  const pdf = new File([bytes], name, { type: "application/pdf" });
  const url = URL.createObjectURL(pdf);
  objectUrls.push(url);
  return { url, filename: name };
}

function discardObjectUrl(url) {
  const index = objectUrls.indexOf(url);
  if (index >= 0) objectUrls.splice(index, 1);
  URL.revokeObjectURL(url);
}

function releasePdfPreviewUrl() {
  if (!pdfPreviewUrl) return;
  const url = pdfPreviewUrl;
  pdfPreviewUrl = null;
  discardObjectUrl(url);
}

function loadPdfJs() {
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    return Promise.resolve(window.pdfjsLib);
  }
  if (!pdfjsLoader) {
    pdfjsLoader = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = PDFJS_SRC;
      script.async = true;
      script.onload = () => {
        if (!window.pdfjsLib) {
          pdfjsLoader = null;
          reject(new Error(t("pdfUnavailable")));
          return;
        }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        resolve(window.pdfjsLib);
      };
      script.onerror = () => {
        pdfjsLoader = null;
        reject(new Error(t("pdfLoadFailed")));
      };
      document.head.appendChild(script);
    });
  }
  return pdfjsLoader;
}

function setPdfToolsEnabled(enabled) {
  pdfPreviewDownload.disabled = !enabled;
  pdfPreviewPrint.disabled = !enabled;
}

function resetPdfPreviewStatus() {
  pdfPreviewStatus.classList.remove("is-error");
  pdfPreviewStatusText.dataset.state = "loading";
  pdfPreviewStatusText.textContent = t("preparingPreview");
  pdfPreviewStatus.hidden = false;
}

function showPdfPreviewError(message) {
  pdfPreviewStatus.classList.add("is-error");
  pdfPreviewStatusText.dataset.state = "error";
  pdfPreviewStatusText.textContent = message;
  pdfPreviewStatus.hidden = false;
}

function destroyPdfPreviewDoc() {
  if (!pdfPreviewDoc) return;
  const doc = pdfPreviewDoc;
  pdfPreviewDoc = null;
  doc.destroy().catch(() => {});
}

function openPdfPreview() {
  const requestId = ++pdfPreviewRequest;
  pdfPreviewData = null;
  pdfPreviewRenderWidth = 0;
  destroyPdfPreviewDoc();
  pdfPreviewPages.replaceChildren();
  setPdfToolsEnabled(false);
  resetPdfPreviewStatus();
  pdfPreviewModal.classList.add("is-open");
  pdfPreviewModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("pdf-preview-open");
  pdfPreviewClose.focus();
  return requestId;
}

function isCurrentPdfRender(requestId, renderToken) {
  return requestId === pdfPreviewRequest && renderToken === pdfPreviewRenderToken;
}

async function renderPdfPages(requestId) {
  const renderToken = ++pdfPreviewRenderToken;
  const pdfjsLib = await loadPdfJs();
  if (!isCurrentPdfRender(requestId, renderToken) || !pdfPreviewData) return;

  destroyPdfPreviewDoc();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(pdfPreviewData) }).promise;
  if (!isCurrentPdfRender(requestId, renderToken)) {
    doc.destroy().catch(() => {});
    return;
  }

  pdfPreviewDoc = doc;
  pdfPreviewPages.replaceChildren();
  const cssWidth = Math.max((pdfPreviewPages.clientWidth || 320) - 28, 240);
  pdfPreviewRenderWidth = pdfPreviewPages.clientWidth;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    if (!isCurrentPdfRender(requestId, renderToken)) return;
    const page = await doc.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: (cssWidth / base.width) * pixelRatio
    });
    const canvas = document.createElement("canvas");
    canvas.className = "pdf-preview-page";
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const context = canvas.getContext("2d", { alpha: false });
    await page.render({ canvasContext: context, viewport }).promise;
    if (!isCurrentPdfRender(requestId, renderToken)) return;
    pdfPreviewPages.appendChild(canvas);
    pdfPreviewStatus.hidden = true;
  }
}

async function showPdfPreview(file, requestId) {
  if (requestId !== pdfPreviewRequest) {
    discardObjectUrl(file.url);
    return;
  }

  releasePdfPreviewUrl();
  pdfPreviewUrl = file.url;
  pdfPreviewFilename = file.filename || t("filenameDeliveries");
  setPdfToolsEnabled(true);

  try {
    const response = await fetch(file.url);
    const data = await response.arrayBuffer();
    if (requestId !== pdfPreviewRequest) return;
    pdfPreviewData = data;
    await renderPdfPages(requestId);
  } catch (error) {
    if (requestId !== pdfPreviewRequest) return;
    showPdfPreviewError(error.message || t("previewFailed"));
  }
}

function closePdfPreview() {
  pdfPreviewRequest += 1;
  window.clearTimeout(pdfPreviewResizeTimer);
  pdfPreviewModal.classList.remove("is-open");
  pdfPreviewModal.setAttribute("aria-hidden", "true");
  pdfPreviewPages.replaceChildren();
  pdfPreviewData = null;
  pdfPreviewRenderWidth = 0;
  setPdfToolsEnabled(false);
  pdfPreviewStatus.hidden = true;
  document.body.classList.remove("pdf-preview-open");
  destroyPdfPreviewDoc();
  releasePdfPreviewUrl();
}

function downloadPdfPreview() {
  if (!pdfPreviewUrl) return;
  const link = document.createElement("a");
  link.href = pdfPreviewUrl;
  link.download = pdfPreviewFilename || t("filenameDeliveries");
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function printPdfPreview() {
  const canvases = pdfPreviewPages.querySelectorAll("canvas");
  if (!canvases.length) return;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.className = "pdf-print-frame";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  doc.open();
  doc.write("<!DOCTYPE html><html><head><title></title><style>@page{margin:8mm}body{margin:0}img{display:block;width:100%;height:auto;break-after:page}img:last-child{break-after:auto}</style></head><body></body></html>");
  doc.close();
  canvases.forEach((canvas) => {
    const image = doc.createElement("img");
    image.alt = "";
    image.src = canvas.toDataURL("image/png");
    doc.body.appendChild(image);
  });

  const win = iframe.contentWindow;
  const removeFrame = () => {
    if (iframe.parentNode) iframe.remove();
  };
  win.addEventListener("afterprint", () => window.setTimeout(removeFrame, 200));
  window.setTimeout(() => {
    win.focus();
    win.print();
    window.setTimeout(removeFrame, 1500);
  }, 200);
}

async function previewDeliveries(deliveries, filename) {
  const requestId = openPdfPreview();
  try {
    const file = await printDeliveries(deliveries, filename);
    await showPdfPreview(file, requestId);
  } catch (error) {
    if (requestId === pdfPreviewRequest) closePdfPreview();
    throw error;
  }
}

async function submitText(text) {
  if (busy) return;
  const value = text.trim();
  if (!value) return;

  closePdfPreview();
  objectUrls.forEach((url) => URL.revokeObjectURL(url));
  objectUrls.length = 0;
  chat.replaceChildren();

  const userMessage = addUserMessage(value);
  showLoading(userMessage.actions);

  prompt.value = "";
  resizePrompt();
  syncSendButton();

  if (value.length < 10) {
    const status = addMessage("assistant", t("textLength"), "textLength");
    status.bubble.classList.add("is-error");
    focusParsedAction(fillMessageActions(userMessage.actions, value));
    return;
  }

  busy = true;
  syncSendButton();
  renderSavedList();
  try {
    const delivery = await extractDelivery(value);
    fillMessageActions(userMessage.actions, value);
    addMessage("assistant", createDeliveryCard(delivery));
  } catch (error) {
    const network = error && error.message === "Failed to fetch";
    const message = network
      ? t("networkError")
      : (error.message || t("extractFailed"));
    const status = addMessage("assistant", message, network ? "networkError" : "");
    status.bubble.classList.add("is-error");
    focusParsedAction(fillMessageActions(userMessage.actions, value));
  } finally {
    busy = false;
    syncSendButton();
    renderSavedList();
  }
}

prompt.addEventListener("input", () => {
  resizePrompt();
  syncSendButton();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitText(prompt.value);
});

suggestions.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  prompt.value = button.dataset.text;
  resizePrompt();
  syncSendButton();
  prompt.focus();
});

printSavedBtn.addEventListener("click", async () => {
  if (!requireSignIn()) return;

  const selected = getReadyItems();
  if (!selected.length || busy) return;

  busy = true;
  printingBatch = true;
  syncSendButton();
  renderSavedList();

  try {
    await previewDeliveries(
      selected.map((item) => item.delivery),
      selected.length === 1
        ? toNameFilename(selected[0].delivery.fullName)
        : t("filenameBatch")
    );
  } catch (error) {
    alert(error.message || t("batchPrintFailed"));
    busy = false;
    printingBatch = false;
    syncSendButton();
    renderSavedList();
    return;
  }

  try {
    await setReadyForPrintMany(selected.map((item) => item.id), false);
  } catch (error) {
    alert(error.message || t("listRequestFailed"));
  } finally {
    busy = false;
    printingBatch = false;
    syncSendButton();
    renderSavedList();
  }
});

clearSavedBtn.addEventListener("click", requestClearSaved);

selectAllSavedBtn.addEventListener("click", toggleReadyForPrintAll);

savedPrevPage.addEventListener("click", () => {
  if (currentPage <= 1) return;
  currentPage -= 1;
  renderSavedList();
});

savedNextPage.addEventListener("click", () => {
  const totalPages = getTotalPages(loadSaved().length);
  if (currentPage >= totalPages) return;
  currentPage += 1;
  renderSavedList();
});

appLanguageToggle.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-lang]");
  if (!button) return;
  setLanguage(button.dataset.lang);
  saveSettingsFromControls();
});

editModalClose.addEventListener("click", closeEditModal);
editCancelBtn.addEventListener("click", closeEditModal);

editModal.addEventListener("click", (event) => {
  if (event.target === editModal) closeEditModal();
});

confirmModalClose.addEventListener("click", closeConfirmModal);
confirmCancelBtn.addEventListener("click", closeConfirmModal);

confirmModal.addEventListener("click", (event) => {
  if (event.target === confirmModal) closeConfirmModal();
});

confirmOkBtn.addEventListener("click", () => {
  const action = confirmAction;
  closeConfirmModal();
  if (!action) return;
  Promise.resolve(action()).catch((error) => {
    alert((error && error.message) || t("listRequestFailed"));
  });
});

pdfPreviewClose.addEventListener("click", closePdfPreview);
pdfPreviewDownload.addEventListener("click", downloadPdfPreview);
pdfPreviewPrint.addEventListener("click", printPdfPreview);

pdfPreviewModal.addEventListener("click", (event) => {
  if (event.target === pdfPreviewModal) closePdfPreview();
});

window.addEventListener("resize", () => {
  if (!pdfPreviewModal.classList.contains("is-open") || !pdfPreviewData) return;
  const width = pdfPreviewPages.clientWidth;
  if (Math.abs(width - pdfPreviewRenderWidth) < 48) return;
  window.clearTimeout(pdfPreviewResizeTimer);
  const requestId = pdfPreviewRequest;
  pdfPreviewResizeTimer = window.setTimeout(() => {
    renderPdfPages(requestId).catch(() => {});
  }, 180);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (pdfPreviewModal.classList.contains("is-open")) {
    closePdfPreview();
    return;
  }
  if (confirmModal.classList.contains("is-open")) {
    closeConfirmModal();
    return;
  }
  if (editModal.classList.contains("is-open")) {
    closeEditModal();
  }
});

editForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const id = editId.value;
    const delivery = readEditFormDelivery();
    editSaveBtn.disabled = true;
    if (!await updateSavedDelivery(id, delivery)) {
      throw new Error(t("notInList"));
    }
    closeEditModal();
  } catch (error) {
    alert(error.message || t("saveFailed"));
  } finally {
    editSaveBtn.disabled = false;
  }
});

editPrintBtn.addEventListener("click", async () => {
  try {
    const delivery = readEditFormDelivery();
    const id = editId.value;
    editPrintBtn.disabled = true;
    if (!await updateSavedDelivery(id, delivery)) {
      throw new Error(t("notInList"));
    }
    await previewDeliveries([delivery], toNameFilename(delivery.fullName));
    const printed = findSaved(id);
    if (printed && printed.readyForPrint) {
      await setReadyForPrint(id, false);
    }
  } catch (error) {
    alert(error.message || t("printFailed"));
  } finally {
    editPrintBtn.disabled = false;
    renderSavedList();
  }
});

function consumeInboundText() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has("q")) return;

  const robots = document.querySelector('meta[name="robots"]');
  if (robots) robots.setAttribute("content", "noindex, follow");

  const text = (params.get("q") || "").trim().slice(0, 5000);
  params.delete("q");
  const search = params.toString();
  history.replaceState(null, "", window.location.pathname + (search ? "?" + search : "") + window.location.hash);
  if (text) submitText(text);
}

function bindAuthState() {
  const listen = () => {
    window.FirstCodeAuth.onChange(() => {
      authKnown = true;
      const signedIn = isSignedIn();
      const sessionId = typeof window.FirstCodeAuth.getSessionId === "function"
        ? window.FirstCodeAuth.getSessionId()
        : null;
      const key = signedIn ? (sessionId || "signed-in") : null;
      if (key === activeSessionKey) {
        renderSavedList();
        return;
      }
      activeSessionKey = key;
      refreshSavedFromServer(key);
    });
  };

  if (window.FirstCodeAuth && typeof window.FirstCodeAuth.onChange === "function") {
    listen();
    return;
  }
  window.addEventListener("firstcode:auth-ready", () => {
    if (window.FirstCodeAuth && typeof window.FirstCodeAuth.onChange === "function") listen();
    else {
      authKnown = true;
      renderSavedList();
    }
  }, { once: true });
}

initThemeToggle();
syncSettingsControls();
syncSendButton();
renderSavedList();
bindAuthState();
window.setTimeout(() => {
  if (authKnown) return;
  authKnown = true;
  renderSavedList();
}, 15000);
consumeInboundText();

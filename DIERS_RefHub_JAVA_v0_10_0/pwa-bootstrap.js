(() => {
  "use strict";

  const DB_NAME = "diers-refhub-java";
  const DB_VERSION = 1;
  const TEAM_PDF_MAX_BYTES = 8 * 1024 * 1024;
  const nativeFetch = window.fetch.bind(window);
  const nativeStorage = window.localStorage;
  const kv = new Map();
  const libraryChannel = typeof BroadcastChannel === "function"
    ? new BroadcastChannel("diers-refhub-library") : null;
  let database;
  let library;
  let storageWarning = "";
  let teamSession = null;
  let teamSelectedCollection = "";
  let teamSelectedReference = "";
  let selectedPrivateReference = "";
  let teamRenderRoot = null;
  let teamBusy = false;
  let teamMessage = "";
  let teamNewReference = false;

  if (libraryChannel) {
    libraryChannel.addEventListener("message", event => {
      if (event.data?.type === "library-updated" &&
          event.data.revision > (window.RefHubPwa?.revision ?? -1)) {
        storageWarning = "Bibliothek wurde in einem anderen Tab geändert. Vor weiteren Änderungen neu laden.";
        updateStatus();
      }
    });
    window.addEventListener("pagehide", () => libraryChannel.close(), { once: true });
  }

  class ApiError extends Error {
    constructor(status, message) {
      super(message);
      this.status = status;
    }
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv", { keyPath: "key" });
        if (!db.objectStoreNames.contains("state")) db.createObjectStore("state", { keyPath: "key" });
        if (!db.objectStoreNames.contains("attachments")) db.createObjectStore("attachments", { keyPath: "id" });
        if (!db.objectStoreNames.contains("snapshots")) db.createObjectStore("snapshots", { keyPath: "id" });
        if (!db.objectStoreNames.contains("workspace")) db.createObjectStore("workspace", { keyPath: "kind" });
      };
      request.onerror = () => reject(request.error || new Error("IndexedDB konnte nicht geöffnet werden."));
      request.onsuccess = () => {
        database = request.result;
        database.onversionchange = () => {
          database.close();
          storageWarning = "Datenbankversion geändert; bitte RefHub in anderen Tabs schließen.";
          updateStatus();
        };
        resolve(database);
      };
    });
  }

  function transaction(stores, mode, action) {
    return new Promise((resolve, reject) => {
      let result;
      let tx;
      try {
        tx = database.transaction(stores, mode);
        result = action(tx);
      } catch (error) {
        reject(error);
        return;
      }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error("IndexedDB-Transaktion fehlgeschlagen."));
      tx.onabort = () => reject(tx.error || new Error("IndexedDB-Transaktion wurde abgebrochen."));
    });
  }

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB-Lesevorgang fehlgeschlagen."));
    });
  }

  async function getRecord(storeName, key) {
    const tx = database.transaction(storeName, "readonly");
    const result = await requestResult(tx.objectStore(storeName).get(key));
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("IndexedDB-Lesevorgang abgebrochen."));
    });
    return result;
  }

  async function getAll(storeName) {
    const tx = database.transaction(storeName, "readonly");
    const result = await requestResult(tx.objectStore(storeName).getAll());
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("IndexedDB-Lesevorgang abgebrochen."));
    });
    return result;
  }

  function persistKey(key, value) {
    transaction(["kv"], "readwrite", tx => tx.objectStore("kv").put({ key, value }))
      .catch(error => {
        storageWarning = "Einstellung konnte nicht dauerhaft gespeichert werden: " + error.message;
        updateStatus();
        window.dispatchEvent(new CustomEvent("refhub-pwa-storage-error", { detail: error }));
      });
  }

  const storageFacade = {
    get length() { return kv.size; },
    key(index) { return Array.from(kv.keys())[index] ?? null; },
    getItem(key) {
      const value = kv.get(String(key));
      return value === undefined ? null : value;
    },
    setItem(key, value) {
      key = String(key);
      value = String(value);
      kv.set(key, value);
      persistKey(key, value);
    },
    removeItem(key) {
      key = String(key);
      kv.delete(key);
      transaction(["kv"], "readwrite", tx => tx.objectStore("kv").delete(key))
        .catch(error => {
          storageWarning = "Einstellung konnte nicht gelöscht werden: " + error.message;
          updateStatus();
        });
    },
    clear() {
      kv.clear();
      transaction(["kv"], "readwrite", tx => tx.objectStore("kv").clear())
        .catch(error => {
          storageWarning = "Einstellungen konnten nicht gelöscht werden: " + error.message;
          updateStatus();
        });
    }
  };

  function installStorageFacade() {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      enumerable: true,
      value: storageFacade
    });
  }

  async function migrateBrowserKeys() {
    const existing = await getAll("kv");
    if (existing.length) {
      for (const entry of existing) kv.set(entry.key, entry.value);
      return;
    }
    const legacy = [];
    for (let index = 0; index < nativeStorage.length; index += 1) {
      const key = nativeStorage.key(index);
      if (key !== null) legacy.push({ key, value: nativeStorage.getItem(key) });
    }
    if (legacy.length) {
      await transaction(["kv"], "readwrite", tx => {
        const store = tx.objectStore("kv");
        for (const entry of legacy) store.put(entry);
      });
      for (const entry of legacy) kv.set(entry.key, entry.value);
    }
  }

  function newId() {
    if (crypto.randomUUID) return crypto.randomUUID().replaceAll("-", "");
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
  }

  function blankLibrary() {
    return {
      initialized: true,
      libraryId: newId(),
      revision: 0,
      refs: [],
      groups: [],
      groupSets: [],
      fieldTemplates: [],
      smartGroups: [],
      combinationGroups: [],
      nextSequence: 1,
      legacyTables: null,
      updatedAt: new Date().toISOString()
    };
  }

  const SMART_GROUP_FIELDS = new Set([
    "title", "authors", "year", "journal", "doi", "abstract", "keywords",
    "type", "volume", "issue", "pmid", "language"
  ]);
  const SMART_GROUP_OPERATORS = new Set([
    "contains", "equals", "not_contains", "starts_with", "after", "before"
  ]);
  const COMBINATION_OPERATIONS = new Set(["UNION", "INTERSECTION", "DIFFERENCE"]);

  function validateSmartGroup(candidate) {
    if (!candidate || typeof candidate !== "object" ||
        typeof candidate.id !== "string" || !/^[A-Za-z0-9-]{3,80}$/.test(candidate.id)) {
      throw new ApiError(400, "Ungültige Smart-Group-ID.");
    }
    if (typeof candidate.name !== "string" || !candidate.name.trim() || candidate.name.trim().length > 120) {
      throw new ApiError(400, "Ungültiger Gruppenname.");
    }
    const definition = candidate.definition;
    if (!definition || !["AND", "OR"].includes(definition.logic) ||
        !Array.isArray(definition.rules) || definition.rules.length < 1 || definition.rules.length > 12) {
      throw new ApiError(400, "Ungültige Smart-Group-Filter.");
    }
    const rules = definition.rules.map(rule => {
      const negate = rule?.negate === undefined ? false : rule.negate;
      if (!rule || !SMART_GROUP_FIELDS.has(rule.field) || !SMART_GROUP_OPERATORS.has(rule.op) ||
          typeof rule.value !== "string" || !rule.value.trim() || rule.value.length > 300 ||
          typeof negate !== "boolean") {
        throw new ApiError(400, "Ungültige Filterbedingung.");
      }
      if (["after", "before"].includes(rule.op) &&
          (rule.field !== "year" || !/^\d{4}$/.test(rule.value))) {
        throw new ApiError(400, "Jahresvergleich erfordert eine vierstellige Jahreszahl.");
      }
      return { ...rule, value: rule.value.trim(), negate };
    });
    return {
      ...candidate,
      id: candidate.id,
      name: candidate.name.trim(),
      definition: { ...definition, logic: definition.logic, rules }
    };
  }

  function validateCombinationGroup(candidate) {
    if (!candidate || typeof candidate !== "object" ||
        typeof candidate.id !== "string" || !/^[A-Za-z0-9-]{3,80}$/.test(candidate.id)) {
      throw new ApiError(400, "Ungültige Combination-Group-ID.");
    }
    if (typeof candidate.name !== "string" || !candidate.name.trim() || candidate.name.trim().length > 120) {
      throw new ApiError(400, "Ungültiger Gruppenname.");
    }
    const definition = candidate.definition;
    if (!definition || !COMBINATION_OPERATIONS.has(definition.operation) ||
        !Array.isArray(definition.sources) || definition.sources.length < 2 || definition.sources.length > 12) {
      throw new ApiError(400, "Ungültige Mengenoperation oder Quellgruppen.");
    }
    const sourceKeys = new Set();
    const sources = definition.sources.map(source => {
      if (!source || !["manual", "smart"].includes(source.type) ||
          typeof source.id !== "string" || !source.id || source.id.length > 120) {
        throw new ApiError(400, "Ungültige Quellgruppe.");
      }
      const key = `${source.type}:${source.id}`;
      if (sourceKeys.has(key)) throw new ApiError(400, "Quellgruppen dürfen nicht mehrfach verwendet werden.");
      sourceKeys.add(key);
      return { ...source };
    });
    return {
      ...candidate,
      id: candidate.id,
      name: candidate.name.trim(),
      definition: { ...definition, operation: definition.operation, sources }
    };
  }

  function assertUniqueGroupNames(candidate) {
    const names = new Set();
    const ids = new Set();
    const addName = name => {
      if (typeof name !== "string" || !name.trim()) throw new ApiError(400, "Ungültiger Gruppenname.");
      const key = name.trim().toLocaleLowerCase("de");
      if (names.has(key)) throw new ApiError(409, "Gruppennamen müssen bibliotheksweit eindeutig sein.");
      names.add(key);
    };
    const addGroup = group => {
      if (ids.has(group.id)) throw new ApiError(409, "Gruppen-IDs müssen gruppenweit eindeutig sein.");
      ids.add(group.id);
      addName(group.name);
    };
    candidate.groups.forEach(addName);
    candidate.smartGroups.forEach(addGroup);
    candidate.combinationGroups.forEach(addGroup);
  }

  function assertCombinationSourcesExist(candidate) {
    const smartIds = new Set(candidate.smartGroups.map(group => group.id));
    for (const group of candidate.combinationGroups) {
      for (const source of group.definition.sources) {
        const exists = source.type === "manual"
          ? candidate.groups.includes(source.id)
          : smartIds.has(source.id);
        if (!exists) throw new ApiError(409, `Quellgruppe existiert nicht mehr: ${source.id}`);
      }
    }
  }

  function validateLibrary(candidate) {
    if (!candidate || !Array.isArray(candidate.refs) || !Array.isArray(candidate.groups)) {
      throw new ApiError(400, "Ungültige Bibliotheksstruktur.");
    }
    if (candidate.refs.length > 100000 || candidate.groups.length > 5000) {
      throw new ApiError(413, "Die Bibliothek überschreitet die unterstützte Größe.");
    }
    const ids = new Set();
    const sequences = new Set();
    for (const ref of candidate.refs) {
      if (!ref || typeof ref.id !== "string" || !ref.id || !Number.isSafeInteger(ref.sequence) || ref.sequence < 1) {
        throw new ApiError(400, "Referenzen benötigen stabile IDs und positive Laufnummern.");
      }
      if (ids.has(ref.id) || sequences.has(ref.sequence)) throw new ApiError(400, "Doppelte Referenz-ID oder Laufnummer.");
      ids.add(ref.id);
      sequences.add(ref.sequence);
    }
    if (candidate.groups.some(group => typeof group !== "string" || !group || group.length > 250) ||
        new Set(candidate.groups.map(group => group.toLocaleLowerCase("de"))).size !== candidate.groups.length) {
      throw new ApiError(400, "Ungültige oder doppelte Gruppennamen.");
    }
    for (const ref of candidate.refs) {
      if (ref.group !== undefined && (!Array.isArray(ref.group) ||
          ref.group.some(group => typeof group !== "string" || !candidate.groups.includes(group)) ||
          new Set(ref.group).size !== ref.group.length)) {
        throw new ApiError(400, "Referenz enthält eine ungültige oder nicht vorhandene manuelle Gruppe.");
      }
    }
    if (!Array.isArray(candidate.groupSets) || candidate.groupSets.length > 150) {
      throw new ApiError(400, "Ungültige Group-Sets.");
    }
    const setIds = new Set();
    const setNames = new Set();
    const setMembers = new Set();
    for (const groupSet of candidate.groupSets) {
      if (!groupSet || typeof groupSet.id !== "string" || !groupSet.id ||
          typeof groupSet.name !== "string" || !groupSet.name.trim() ||
          groupSet.name.length > 100 || !Array.isArray(groupSet.groups)) {
        throw new ApiError(400, "Ungültiges Group-Set.");
      }
      const foldedName = groupSet.name.toLocaleLowerCase();
      if (setIds.has(groupSet.id) || setNames.has(foldedName)) {
        throw new ApiError(400, "Doppelte Group-Set-ID oder Name.");
      }
      setIds.add(groupSet.id);
      setNames.add(foldedName);
      for (const name of groupSet.groups) {
        if (typeof name !== "string" || !candidate.groups.includes(name) || setMembers.has(name)) {
          throw new ApiError(400, "Ungültige oder doppelte Group-Set-Zuordnung.");
        }
        setMembers.add(name);
      }
    }
    if (!Array.isArray(candidate.fieldTemplates) || candidate.fieldTemplates.length > 100) {
      throw new ApiError(400, "Ungültige Feldvorlagen.");
    }
    const fieldNames = new Set();
    for (const template of candidate.fieldTemplates) {
      const name = typeof template === "string" ? template : template?.name;
      const type = typeof template === "string" ? "text" : template?.type || "text";
      const options = typeof template === "string" ? [] : template?.options || [];
      if (typeof name !== "string" || !name.trim() || name.length > 100 ||
          !["text", "date", "number", "boolean", "select"].includes(type) ||
          !Array.isArray(options) || options.length > 30 ||
          options.some(option => typeof option !== "string" || !option.trim() || option.length > 200) ||
          new Set(options).size !== options.length ||
          (type === "select" && options.length === 0)) {
        throw new ApiError(400, "Ungültige Feldvorlage.");
      }
      const foldedName = name.toLocaleLowerCase();
      if (fieldNames.has(foldedName)) throw new ApiError(400, "Doppelte Feldvorlage.");
      fieldNames.add(foldedName);
    }
    let nextSequence = Math.max(1, Number(candidate.nextSequence) || 1);
    for (const ref of candidate.refs) nextSequence = Math.max(nextSequence, ref.sequence + 1);
    const normalized = {
      ...candidate,
      initialized: true,
      libraryId: typeof candidate.libraryId === "string" && candidate.libraryId ? candidate.libraryId : newId(),
      revision: Number.isSafeInteger(candidate.revision) && candidate.revision >= 0 ? candidate.revision : 0,
      refs: candidate.refs,
      groups: candidate.groups,
      groupSets: Array.isArray(candidate.groupSets) ? candidate.groupSets : [],
      fieldTemplates: Array.isArray(candidate.fieldTemplates) ? candidate.fieldTemplates : [],
      smartGroups: (Array.isArray(candidate.smartGroups) ? candidate.smartGroups : []).map(validateSmartGroup),
      combinationGroups: (Array.isArray(candidate.combinationGroups) ? candidate.combinationGroups : [])
        .map(validateCombinationGroup),
      nextSequence,
      updatedAt: new Date().toISOString()
    };
    assertUniqueGroupNames(normalized);
    assertCombinationSourcesExist(normalized);
    return normalized;
  }

  async function readLibrary() {
    if (library) return library;
    const stored = await getRecord("state", "library");
    library = stored ? stored.value : blankLibrary();
    if (!stored) await transaction(["state"], "readwrite",
      tx => tx.objectStore("state").put({ key: "library", value: library }));
    window.RefHubPwa.revision = library.revision;
    return library;
  }

  async function saveLibrary(next, expectedRevision) {
    const validated = validateLibrary(next);
    return new Promise((resolve, reject) => {
      let conflict = false;
      let tx;
      try {
        tx = database.transaction(["state"], "readwrite");
        const store = tx.objectStore("state");
        const request = store.get("library");
        request.onsuccess = () => {
          const current = request.result ? request.result.value : blankLibrary();
          if (current.revision !== expectedRevision) {
            conflict = true;
            tx.abort();
            return;
          }
          validated.revision = current.revision + 1;
          store.put({ key: "library", value: validated });
        };
        request.onerror = () => tx.abort();
        tx.oncomplete = () => {
          library = validated;
          window.RefHubPwa.revision = validated.revision;
          if (libraryChannel) libraryChannel.postMessage({ type: "library-updated", revision: validated.revision });
          resolve({ saved: true, refs_count: library.refs.length, groups_count: library.groups.length,
            nextSequence: library.nextSequence, revision: library.revision });
        };
        tx.onabort = () => reject(conflict
          ? new ApiError(409, "Bibliothek wurde in einem anderen Tab geändert. Seite neu laden und Änderung erneut anwenden.")
          : new Error(tx.error?.message || "Bibliotheksänderung wurde abgebrochen."));
        tx.onerror = () => reject(tx.error || new Error("Bibliotheksänderung fehlgeschlagen."));
      } catch (error) {
        reject(error);
      }
    });
  }

  function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  function errorResponse(status, message) {
    return jsonResponse({ error: message }, status);
  }

  async function jsonBody(request) {
    try { return await request.clone().json(); }
    catch { throw new ApiError(400, "Anfrage enthält kein gültiges JSON."); }
  }

  const TEAM_FIELDS = [
    "id", "title", "authors", "year", "journal", "doi", "type", "abstract", "volume", "issue",
    "pages", "publisher", "place", "edition", "isbn", "issn", "url", "language", "editors",
    "bookTitle", "series", "institution", "reportNumber", "accessDate"
  ];

  class TeamRequestError extends Error {
    constructor(status, message, payload) {
      super(message);
      this.status = status;
      this.payload = payload;
    }
  }

  function teamStateKey(kind, userId) {
    return `team-${kind}:${window.location.origin}:${userId}`;
  }

  async function teamReadValue(key, fallback) {
    const record = await getRecord("state", key);
    return record ? record.value : fallback;
  }

  async function teamWriteValues(entries) {
    await transaction(["state"], "readwrite", tx => {
      const store = tx.objectStore("state");
      for (const [key, value] of entries) {
        if (value === undefined) store.delete(key);
        else store.put({ key, value });
      }
    });
  }

  async function teamRequest(path, token, options = {}) {
    const headers = { Accept: "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    let body;
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }
    const response = await nativeFetch(new URL(path, window.location.origin), {
      method: options.method || "GET",
      headers,
      body,
      cache: "no-store",
      redirect: "error"
    });
    const reader = response.body?.getReader();
    let text = "";
    if (reader) {
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > 16 * 1024 * 1024) {
          await reader.cancel();
          throw new Error("Teamserver-Antwort überschreitet 16 MiB.");
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      text = new TextDecoder().decode(bytes);
    }
    let payload;
    try { payload = text ? JSON.parse(text) : {}; }
    catch { throw new Error("Teamserver lieferte keine gültige JSON-Antwort."); }
    if (!response.ok) {
      throw new TeamRequestError(response.status, payload.error || `Teamserver HTTP ${response.status}`, payload);
    }
    return payload;
  }

  function teamHex(bytes) {
    return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
  }

  function teamUnhex(value) {
    return Uint8Array.from(value.match(/.{2}/g) || [], byte => parseInt(byte, 16));
  }

  async function teamTokenVerifier(token, salt) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(token), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({
      name: "PBKDF2", salt: teamUnhex(salt), iterations: 200000, hash: "SHA-256"
    }, key, 256);
    return teamHex(new Uint8Array(bits));
  }

  function teamConstantTimeEqual(left, right) {
    if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
    let difference = 0;
    for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
    return difference === 0;
  }

  async function teamFindCachedIdentity(token) {
    const records = await getAll("state");
    const prefix = `team-auth:${window.location.origin}:`;
    for (const record of records) {
      if (!record.key.startsWith(prefix) || !record.value?.salt || !record.value?.verifier) continue;
      const verifier = await teamTokenVerifier(token, record.value.salt);
      if (teamConstantTimeEqual(verifier, record.value.verifier)) {
        return { key: record.key, ...record.value };
      }
    }
    return null;
  }

  async function teamPurgeUser(userId) {
    await teamWriteValues([
      [teamStateKey("auth", userId), undefined],
      [teamStateKey("snapshot", userId), undefined],
      [teamStateKey("queue", userId), undefined]
    ]);
    if (teamSession?.userId === userId) teamSession = null;
  }

  function teamEscape(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function teamPublicRecord(record) {
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      throw new Error("Referenz kann nicht freigegeben werden.");
    }
    const clean = {};
    for (const field of TEAM_FIELDS) {
      const value = record[field];
      if (value === undefined) continue;
      if (value !== null && typeof value !== "string" && typeof value !== "number") {
        throw new Error(`Teamfeld ${field} muss ein einfacher Text- oder Zahlenwert sein.`);
      }
      clean[field] = value;
    }
    if (typeof clean.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(clean.id)) {
      throw new Error("Die lokale Referenz-ID ist für eine Teamfreigabe nicht gültig.");
    }
    return clean;
  }

  async function teamScope(userId) {
    return {
      snapshot: await teamReadValue(teamStateKey("snapshot", userId), { collections: [], refs: {} }),
      queue: await teamReadValue(teamStateKey("queue", userId), [])
    };
  }

  async function teamSaveScope(userId, snapshot, queue, authRecord) {
    const entries = [
      [teamStateKey("snapshot", userId), snapshot],
      [teamStateKey("queue", userId), queue]
    ];
    if (authRecord) entries.push([teamStateKey("auth", userId), authRecord]);
    await teamWriteValues(entries);
  }

  async function teamPurgeUnauthorisedCollections(userId, allowedCollections) {
    const { snapshot, queue } = await teamScope(userId);
    const allowed = new Map(allowedCollections.map(collection => [collection.id, collection]));
    const nextSnapshot = {
      collections: allowedCollections,
      refs: Object.fromEntries(Object.entries(snapshot.refs || {}).filter(([id]) => allowed.has(id)))
    };
    const nextQueue = queue.map(item => {
      const collection = allowed.get(item.collectionId);
      if (!collection) return { ...item, state: "blocked", data: null, detail: "Freigabe entzogen." };
      if (collection.role === "reader" && item.state !== "blocked") {
        return { ...item, state: "blocked", data: null, detail: "Keine Schreibberechtigung mehr." };
      }
      return item;
    });
    await teamSaveScope(userId, nextSnapshot, nextQueue);
    return { snapshot: nextSnapshot, queue: nextQueue };
  }

  async function teamPull(userId, token) {
    const serverState = await teamRequest("/v1/state", token);
    if (!Array.isArray(serverState.collections) || !serverState.versions ||
        typeof serverState.versions !== "object") {
      throw new Error("Teamserver lieferte einen ungültigen Synchronisationsstatus.");
    }
    let { snapshot, queue } = await teamPurgeUnauthorisedCollections(userId, serverState.collections);
    const referencesByCollection = {};
    const acceptedCollections = [];
    for (const collection of serverState.collections) {
      try {
        const result = await teamRequest(`/v1/collections/${encodeURIComponent(collection.id)}/references`, token);
        if (!Array.isArray(result.references)) throw new Error("Ungültige Referenzliste vom Teamserver.");
        referencesByCollection[collection.id] = result.references.map(item => ({
          id: item.id, revision: item.revision, data: teamPublicRecord(item.data)
        }));
        acceptedCollections.push(collection);
      } catch (error) {
        if (error instanceof TeamRequestError && [403, 404].includes(error.status)) continue;
        throw error;
      }
    }
    if (acceptedCollections.length !== serverState.collections.length) {
      const acceptedIds = new Set(acceptedCollections.map(item => item.id));
      snapshot = { collections: acceptedCollections,
        refs: Object.fromEntries(Object.entries(snapshot.refs).filter(([id]) => acceptedIds.has(id))) };
      queue = queue.map(item => acceptedIds.has(item.collectionId)
        ? item : { ...item, state: "blocked", data: null, detail: "Freigabe entzogen." });
    }
    snapshot = { collections: acceptedCollections, refs: referencesByCollection };
    await teamSaveScope(userId, snapshot, queue);
    return { snapshot, queue };
  }

  async function teamPullAuthenticated(userId, token) {
    try {
      return await teamPull(userId, token);
    } catch (error) {
      if (error instanceof TeamRequestError && error.status === 401) await teamPurgeUser(userId);
      throw error;
    }
  }

  async function teamSync() {
    if (!teamSession || !teamSession.token || teamSession.offline) {
      throw new Error("Für die Synchronisation ist eine aktive Serveranmeldung erforderlich.");
    }
    const userId = teamSession.userId;
    const token = teamSession.token;
    let { snapshot, queue } = await teamPullAuthenticated(userId, token);
    for (const original of queue.slice()) {
      if (original.state !== "pending") continue;
      const collection = snapshot.collections.find(item => item.id === original.collectionId);
      if (!collection || collection.role === "reader") {
        queue = queue.map(item => item.operationId === original.operationId
          ? { ...item, state: "blocked", data: null, detail: "Keine aktuelle Schreibberechtigung." } : item);
        await teamSaveScope(userId, snapshot, queue);
        continue;
      }
      const url = `/v1/collections/${encodeURIComponent(original.collectionId)}/references/${encodeURIComponent(original.referenceId)}`;
      const body = original.data === null
        ? { expected_revision: original.baseRevision, operation_id: original.operationId }
        : { data: original.data, expected_revision: original.baseRevision, operation_id: original.operationId };
      try {
        const result = original.data === null
          ? await teamRequest(url, token, { method: "DELETE", body })
          : await teamRequest(url, token, { method: "PUT", body });
        const refs = snapshot.refs[original.collectionId] || [];
        const nextRefs = refs.filter(item => item.id !== original.referenceId);
        if (original.data !== null) {
          nextRefs.push({ id: original.referenceId, revision: result.revision, data: original.data });
        }
        snapshot.refs[original.collectionId] = nextRefs;
        queue = queue.filter(item => item.operationId !== original.operationId);
        await teamSaveScope(userId, snapshot, queue);
      } catch (error) {
        if (error instanceof TeamRequestError && error.status === 409 &&
            error.payload?.error === "revision_conflict") {
          queue = queue.map(item => item.operationId === original.operationId
            ? { ...item, state: "conflict", conflict: error.payload, detail: "Server- und Offline-Version weichen ab." }
            : item);
          await teamSaveScope(userId, snapshot, queue);
          continue;
        }
        if (error instanceof TeamRequestError && [401, 403, 404].includes(error.status)) {
          if (error.status === 401) {
            await teamPurgeUser(userId);
            throw error;
          }
          queue = queue.map(item => item.operationId === original.operationId
            ? { ...item, state: "blocked", data: null, detail: "Serverberechtigung nicht mehr vorhanden." }
            : item);
          await teamSaveScope(userId, snapshot, queue);
          continue;
        }
        if (error instanceof TeamRequestError && [400, 413].includes(error.status)) {
          queue = queue.map(item => item.operationId === original.operationId
            ? { ...item, state: "failed", detail: error.message } : item);
          await teamSaveScope(userId, snapshot, queue);
          continue;
        }
        throw error;
      }
    }
    const pulled = await teamPullAuthenticated(userId, token);
    if (teamSession?.userId === userId) {
      teamSession.online = true;
      teamSession.offline = false;
    }
    return { ...pulled, queue: await teamReadValue(teamStateKey("queue", userId), []) };
  }

  async function teamLogin(token) {
    if (typeof token !== "string" || token.length < 20 || token.length > 512 || /\s/.test(token)) {
      throw new Error("Ungültiges Bearer-Token.");
    }
    try {
      const identity = await teamRequest("/v1/me", token);
      if (typeof identity.user_id !== "string") throw new Error("Teamserver lieferte keine Benutzer-ID.");
      const saltBytes = crypto.getRandomValues(new Uint8Array(16));
      const salt = teamHex(saltBytes);
      const authRecord = {
        userId: identity.user_id,
        label: identity.label || identity.user_id,
        salt,
        verifier: await teamTokenVerifier(token, salt),
        savedAt: new Date().toISOString()
      };
      await teamWriteValues([[teamStateKey("auth", identity.user_id), authRecord]]);
      teamSession = { userId: identity.user_id, label: authRecord.label, token, offline: false, online: true };
      teamBusy = true;
      await teamSync();
      return true;
    } catch (error) {
      if (error instanceof TeamRequestError && error.status === 401) {
        const cached = await teamFindCachedIdentity(token);
        if (cached) await teamPurgeUser(cached.userId);
        throw new Error("Anmeldung vom Teamserver abgewiesen. Lokale Teamkopie wurde bei erkanntem Widerruf entfernt.");
      }
      if (!(error instanceof TypeError) && navigator.onLine) throw error;
      const cached = await teamFindCachedIdentity(token);
      if (!cached) throw new Error("Offline-Anmeldung nicht möglich: zuvor online bestätigtes Profil fehlt.");
      const scope = await teamScope(cached.userId);
      teamSession = { userId: cached.userId, label: cached.label || cached.userId,
        token: "", offline: true, online: false };
      if (!scope.snapshot.collections.length && !scope.queue.length) {
        teamSession = null;
        throw new Error("Für dieses Profil sind keine Offline-Teamdaten verfügbar.");
      }
      return true;
    } finally {
      teamBusy = false;
    }
  }

  function teamLogout() {
    teamSession = null;
    teamSelectedCollection = "";
    teamSelectedReference = "";
    if (teamRenderRoot) renderTeamView(teamRenderRoot);
  }

  async function teamEnqueue(collectionId, referenceId, data) {
    if (!teamSession) throw new Error("Bitte zuerst am Teamserver anmelden.");
    const { snapshot, queue } = await teamScope(teamSession.userId);
    const collection = snapshot.collections.find(item => item.id === collectionId);
    if (!collection || !["owner", "editor"].includes(collection.role)) {
      throw new Error("Für diese Sammlung besteht keine Schreibberechtigung.");
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(referenceId)) {
      throw new Error("Ungültige Referenz-ID.");
    }
    const existing = queue.find(item => item.collectionId === collectionId && item.referenceId === referenceId);
    if (existing?.state === "conflict") throw new Error("Bitte zuerst den Versionskonflikt auflösen.");
    if (existing?.state === "blocked") throw new Error("Diese Änderung ist blockiert; nach Rechteprüfung neu erfassen.");
    const current = (snapshot.refs[collectionId] || []).find(item => item.id === referenceId);
    if (data !== null) {
      data = teamPublicRecord({ ...data, id: referenceId });
    } else if (!current && !existing) {
      throw new Error("Referenz ist nicht mehr in der Team-Sammlung vorhanden.");
    }
    const item = {
      collectionId,
      referenceId,
      baseRevision: existing ? existing.baseRevision : current?.revision || 0,
      data,
      state: "pending",
      operationId: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      detail: ""
    };
    const nextQueue = queue.filter(entry =>
      entry.collectionId !== collectionId || entry.referenceId !== referenceId);
    nextQueue.push(item);
    await teamSaveScope(teamSession.userId, snapshot, nextQueue);
    if (teamSession.token && navigator.onLine) await teamSync();
  }

  async function teamResolveConflict(operationId, keepLocal) {
    if (!teamSession) return;
    let { snapshot, queue } = await teamScope(teamSession.userId);
    const item = queue.find(entry => entry.operationId === operationId && entry.state === "conflict");
    if (!item) throw new Error("Konflikt ist nicht mehr vorhanden.");
    if (!keepLocal) {
      const conflict = item.conflict || {};
      const refs = snapshot.refs[item.collectionId] || [];
      const nextRefs = refs.filter(entry => entry.id !== item.referenceId);
      if (conflict.current_data) {
        nextRefs.push({
          id: item.referenceId, revision: conflict.current_revision,
          data: teamPublicRecord(conflict.current_data)
        });
      }
      snapshot.refs[item.collectionId] = nextRefs;
      queue = queue.filter(entry => entry.operationId !== operationId);
    } else {
      item.baseRevision = item.conflict.current_revision;
      item.operationId = crypto.randomUUID();
      item.state = "pending";
      item.conflict = null;
      item.detail = "";
      item.createdAt = new Date().toISOString();
    }
    await teamSaveScope(teamSession.userId, snapshot, queue);
    if (keepLocal && teamSession.token && navigator.onLine) await teamSync();
  }

  async function teamCreateCollection(name) {
    if (!teamSession?.token || teamSession.offline) throw new Error("Sammlungen können nur online angelegt werden.");
    const clean = String(name || "").trim();
    if (!clean || clean.length > 200) throw new Error("Bitte einen Sammlungsnamen mit maximal 200 Zeichen eingeben.");
    const result = await teamRequest("/v1/collections", teamSession.token, { method: "POST", body: { name: clean } });
    teamSelectedCollection = result.id;
    await teamSync();
  }

  async function teamSetMember(collectionId, userId, role) {
    if (!teamSession?.token || teamSession.offline) throw new Error("Freigaben können nur online geändert werden.");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
      throw new Error("Bitte eine gültige Benutzer-ID eingeben.");
    }
    await teamRequest(`/v1/collections/${encodeURIComponent(collectionId)}/members/${encodeURIComponent(userId)}`,
      teamSession.token, { method: "PUT", body: { role } });
    await teamSync();
  }

  async function teamRemoveMember(collectionId, userId) {
    if (!teamSession?.token || teamSession.offline) throw new Error("Freigaben können nur online geändert werden.");
    await teamRequest(`/v1/collections/${encodeURIComponent(collectionId)}/members/${encodeURIComponent(userId)}`,
      teamSession.token, { method: "DELETE" });
    await teamSync();
  }

  function teamPdfAssetPath(collectionId, referenceId, digest) {
    const path = `/v1/collections/${encodeURIComponent(collectionId)}/assets/pdf/${encodeURIComponent(referenceId)}`;
    return digest ? `${path}/${encodeURIComponent(digest)}` : path;
  }

  async function teamSharePrivatePdf(collectionId, referenceId, attachmentId, readerAccess) {
    if (!teamSession?.token || !teamSession.online || !navigator.onLine) {
      throw new Error("PDFs können nur bei bestehender Teamserver-Verbindung geteilt werden.");
    }
    const attachment = await getRecord("attachments", attachmentId);
    if (!attachment || attachment.refId !== referenceId || !(attachment.blob instanceof Blob)) {
      throw new Error("Der ausgewählte private PDF-Anhang ist nicht mehr verfügbar.");
    }
    if (attachment.blob.size < 8 || attachment.blob.size > TEAM_PDF_MAX_BYTES ||
        typeof attachment.filename !== "string" || !attachment.filename.toLowerCase().endsWith(".pdf") ||
        /[\/\\:\u0000-\u001f]/.test(attachment.filename)) {
      throw new Error("Der PDF-Anhang ist ungültig oder überschreitet die Teamgrenze von 8 MiB.");
    }
    const bytes = new Uint8Array(await attachment.blob.arrayBuffer());
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
      throw new Error("Der ausgewählte Anhang besitzt keine gültige PDF-Signatur.");
    }
    const digest = await digestHex(bytes);
    const result = await teamRequest(teamPdfAssetPath(collectionId, referenceId, digest), teamSession.token, {
      method: "PUT",
      body: { name: attachment.filename, content: toBase64(bytes), reader_access: readerAccess }
    });
    if (result.digest !== digest || result.reader_access !== readerAccess) {
      throw new Error("Der Teamserver bestätigte nicht die erwartete PDF-Freigabe.");
    }
  }

  async function teamSetPdfReaderAccess(collectionId, referenceId, digest, readerAccess) {
    if (!teamSession?.token || !teamSession.online || !navigator.onLine) {
      throw new Error("PDF-Berechtigungen können nur online geändert werden.");
    }
    const result = await teamRequest(teamPdfAssetPath(collectionId, referenceId, digest), teamSession.token, {
      method: "PATCH",
      body: { reader_access: readerAccess }
    });
    if (result.reader_access !== readerAccess) {
      throw new Error("Der Teamserver bestätigte die PDF-Berechtigung nicht.");
    }
  }

  async function teamDownloadSharedPdf(collectionId, referenceId, digest) {
    if (!teamSession?.token || !teamSession.online || !navigator.onLine) {
      throw new Error("Team-PDFs können nur online heruntergeladen werden.");
    }
    const result = await teamRequest(teamPdfAssetPath(collectionId, referenceId, digest), teamSession.token);
    if (result.digest !== digest || typeof result.name !== "string" ||
        result.name.length > 180 || !result.name.toLowerCase().endsWith(".pdf") ||
        /[\/\\:\u0000-\u001f]/.test(result.name)) {
      throw new Error("Der Teamserver lieferte ungültige PDF-Metadaten.");
    }
    let bytes;
    try { bytes = fromBase64(result.content); }
    catch { throw new Error("Der Teamserver lieferte ungültige PDF-Daten."); }
    if (bytes.length < 8 || bytes.length > TEAM_PDF_MAX_BYTES ||
        new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-" ||
        await digestHex(bytes) !== digest) {
      throw new Error("Die heruntergeladene Team-PDF stimmt nicht mit ihrer Prüfsumme überein.");
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = result.name;
    link.hidden = true;
    document.body.appendChild(link);
    try {
      link.click();
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    } finally {
      link.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function teamRemoveSharedPdf(collectionId, referenceId, digest) {
    if (!teamSession?.token || !teamSession.online || !navigator.onLine) {
      throw new Error("Team-PDFs können nur online entfernt werden.");
    }
    await teamRequest(teamPdfAssetPath(collectionId, referenceId, digest), teamSession.token, {
      method: "DELETE"
    });
  }

  function teamVisibleReferences(snapshot, queue, collectionId) {
    const rows = new Map((snapshot.refs[collectionId] || []).map(item => [item.id, item]));
    for (const item of queue) {
      if (item.collectionId !== collectionId || item.state === "blocked" || item.state === "failed") continue;
      if (item.data === null) rows.delete(item.referenceId);
      else rows.set(item.referenceId, {
        id: item.referenceId, revision: item.baseRevision, data: item.data, pending: item.state === "pending"
      });
    }
    return Array.from(rows.values()).sort((left, right) =>
      String(left.data.title || "").localeCompare(String(right.data.title || "")));
  }

  function teamStatusText(queue, offline) {
    const pending = queue.filter(item => item.state === "pending").length;
    const conflicts = queue.filter(item => item.state === "conflict").length;
    const blocked = queue.filter(item => ["blocked", "failed"].includes(item.state)).length;
    const network = offline || !navigator.onLine ? "Offline · lokale Teamkopie" : "Online";
    return `${network} · Offen: ${pending} · Konflikte: ${conflicts} · Blockiert/Fehler: ${blocked}`;
  }

  function teamTranslate(german, english) {
    return document.getElementById("rh-language-switch")?.value === "en" ? english : german;
  }

  function teamViewIsActive() {
    return Boolean(document.querySelector('.sitem[data-view="shared"].active'));
  }

  async function teamRun(action) {
    if (teamBusy) return;
    teamBusy = true;
    teamMessage = "";
    try {
      await action();
    } catch (error) {
      if (teamSession && (error instanceof TypeError || !navigator.onLine)) teamSession.online = false;
      teamMessage = error.message || "Teamvorgang fehlgeschlagen.";
    } finally {
      teamBusy = false;
      if (teamRenderRoot && teamViewIsActive()) await teamRenderContent(teamRenderRoot);
    }
  }

  async function teamRenderContent(main) {
    if (!teamSession) {
      const online = navigator.onLine;
      main.innerHTML = `<div class="panel section"><h3>${teamTranslate("Teamserver-Anmeldung", "Team server sign-in")}</h3>
        <p class="sub">${teamTranslate("Gib das vom Serveradministrator einmalig ausgegebene Bearer-Token ein. Das Token bleibt nur für diese Sitzung im Arbeitsspeicher; die Offline-Anmeldung speichert ausschließlich einen Token-Prüfwert.", "Enter the bearer token issued by the server administrator. The token stays in memory for this session; offline sign-in stores only a token verifier.")}</p>
        <form id="rh-team-login"><label class="small" for="rh-team-token">Bearer token</label>
        <input class="input" id="rh-team-token" type="password" autocomplete="off" required maxlength="512">
        <div class="toolbar"><button class="btn primary" type="submit">${teamTranslate("Verbinden", "Connect")}</button>
        <span class="status">${online ? "Online" : "Offline"}</span></div></form>
        <p class="small" id="rh-team-status" role="status">${teamEscape(teamMessage)}</p>
        <div class="note">${teamTranslate("Private Bibliothek und klinische Bewertungen bleiben lokal. Teamdaten werden erst durch eine ausdrückliche Freigabe übertragen. Offline gespeicherte Teamdaten liegen im Browserprofil unverschlüsselt; ein Widerruf kann getrennte Offline-Kopien nicht zurückholen.", "Private references and clinical assessments remain local. Team data is sent only after explicit sharing. Offline team data are unencrypted in this browser profile; revocation cannot recall disconnected copies.")}</div>
        <p class="small">${teamTranslate("Für Offlinezugriff ist ein zuvor online bestätigtes Profil und dasselbe Token erforderlich.", "Offline access requires a previously verified profile and the same token.")}</p></div>`;
      const form = main.querySelector("#rh-team-login");
      form.addEventListener("submit", event => {
        event.preventDefault();
        const input = main.querySelector("#rh-team-token");
        const token = input.value;
        input.value = "";
        teamRun(() => teamLogin(token));
      });
      return;
    }

    const userId = teamSession.userId;
    const { snapshot, queue } = await teamScope(userId);
    if (!teamSelectedCollection || !snapshot.collections.some(item => item.id === teamSelectedCollection)) {
      teamSelectedCollection = snapshot.collections[0]?.id || "";
    }
    const selectedCollection = snapshot.collections.find(item => item.id === teamSelectedCollection);
    const canWrite = Boolean(selectedCollection && ["owner", "editor"].includes(selectedCollection.role));
    const rows = selectedCollection ? teamVisibleReferences(snapshot, queue, selectedCollection.id) : [];
    if (teamSelectedReference && !rows.some(item => item.id === teamSelectedReference)) {
      teamSelectedReference = "";
      teamNewReference = false;
    }
    const selectedRow = rows.find(item => item.id === teamSelectedReference);
    const selectedQueue = queue.find(item =>
      item.collectionId === teamSelectedCollection && item.referenceId === teamSelectedReference);
    const localLibrary = await readLibrary();
    const privateReference = localLibrary.refs.find(item => item.id === selectedPrivateReference);
    const online = Boolean(teamSession.online && navigator.onLine && teamSession.token);
    const hasServerReference = Boolean(selectedRow && Number.isSafeInteger(selectedRow.revision) &&
      selectedRow.revision > 0);
    let sharedPdfs = [];
    let sharedPdfError = "";
    if (hasServerReference && online) {
      try {
        const result = await teamRequest(
          teamPdfAssetPath(teamSelectedCollection, selectedRow.id), teamSession.token,
        );
        if (!Array.isArray(result.assets) || result.assets.some(asset =>
          !asset || typeof asset.digest !== "string" || !/^[a-f0-9]{64}$/.test(asset.digest) ||
          typeof asset.name !== "string" || asset.name.length > 180 ||
          !asset.name.toLowerCase().endsWith(".pdf") || /[\/\\:\u0000-\u001f]/.test(asset.name) ||
          !Number.isSafeInteger(asset.size) || asset.size < 8 || asset.size > TEAM_PDF_MAX_BYTES ||
          (canWrite ? typeof asset.reader_access !== "boolean" :
            Object.prototype.hasOwnProperty.call(asset, "reader_access")))) {
          throw new Error("Der Teamserver lieferte eine ungültige PDF-Liste.");
        }
        sharedPdfs = result.assets;
      } catch (error) {
        sharedPdfError = error.message || "Team-PDF-Liste konnte nicht geladen werden.";
      }
    }
    const canManageTeamPdfs = Boolean(hasServerReference && canWrite && online && !selectedQueue);
    const localPdfAttachments = canManageTeamPdfs
      ? (await getAll("attachments")).filter(item => item.refId === selectedRow.id &&
        typeof item.id === "string" && typeof item.filename === "string" && item.blob instanceof Blob)
      : [];
    const shareablePrivatePdfs = localPdfAttachments.filter(item =>
      item.blob.size >= 8 && item.blob.size <= TEAM_PDF_MAX_BYTES &&
      item.filename.toLowerCase().endsWith(".pdf"));
    const oversizedPrivatePdfCount = localPdfAttachments.filter(item =>
      item.blob.size > TEAM_PDF_MAX_BYTES).length;
    const conflicts = queue.filter(item => item.state === "conflict");
    const blocked = queue.filter(item => ["blocked", "failed"].includes(item.state));
    const conflictHtml = conflicts.map(item => `<div class="card section">
      <strong>${teamEscape(item.data?.title || item.referenceId)}</strong>
      <p class="small">${teamEscape(item.conflict?.current_data?.title || teamTranslate("Serverdatensatz gelöscht oder geändert", "Server record deleted or changed"))}</p>
      <button class="btn" type="button" data-team-conflict="${teamEscape(item.operationId)}" data-keep-local="1">${teamTranslate("Lokale Version übernehmen", "Keep local")}</button>
      <button class="btn" type="button" data-team-conflict="${teamEscape(item.operationId)}">${teamTranslate("Serverversion übernehmen", "Keep server")}</button></div>`).join("");
    const blockedHtml = blocked.map(item => `<p class="small">${teamEscape(item.referenceId)} · ${teamEscape(item.detail || item.state)}</p>`).join("");
    const memberPanel = selectedCollection?.role === "owner" && online ? `
      <div class="panel section"><h3>${teamTranslate("Mitglieder verwalten", "Manage members")}</h3>
      <div id="rh-team-members" class="small">${teamTranslate("Mitglieder werden geladen …", "Loading members …")}</div>
      <form id="rh-team-member-form" class="toolbar"><input class="input" name="userId" placeholder="${teamTranslate("Benutzer-ID", "User ID")}" required>
      <select class="input" name="role"><option value="reader">${teamTranslate("Leser", "Reader")}</option><option value="editor">${teamTranslate("Bearbeiter", "Editor")}</option></select>
      <button class="btn" type="submit">${teamTranslate("Freigeben", "Share")}</button></form>
      <p class="small">${teamTranslate("Benutzerkonten werden durch den Serveradministrator angelegt. Eine Freigabe erfordert die genaue Benutzer-ID.", "Accounts are created by the server administrator. Sharing requires the exact user ID.")}</p></div>` : "";
    const referenceHtml = rows.map(item => {
      const status = queue.find(entry => entry.collectionId === selectedCollection.id && entry.referenceId === item.id);
      return `<button type="button" class="btn ${teamSelectedReference === item.id ? "primary" : ""}" data-team-reference="${teamEscape(item.id)}" style="display:block;width:100%;text-align:left;margin:5px 0">
        ${teamEscape(item.data.title || teamTranslate("Ohne Titel", "Untitled"))}
        <span class="small"> · r${item.revision}${status ? " · " + teamEscape(status.state) : ""}</span></button>`;
    }).join("") || `<div class="empty">${teamTranslate("Keine Teamreferenzen vorhanden.", "No team references.")}</div>`;
    let editorHtml = "";
    if (teamNewReference || selectedRow) {
      const data = teamNewReference ? { id: teamSelectedReference } : (selectedQueue?.data || selectedRow?.data || {});
      const fields = [["title", "Titel / Title"], ["authors", "Autoren / Authors"], ["year", "Jahr / Year"],
        ["journal", "Zeitschrift / Journal"], ["doi", "DOI"]];
      editorHtml = `<form id="rh-team-reference-form" class="panel section">
        <h3>${teamNewReference ? teamTranslate("Neue Teamreferenz", "New team reference") : teamTranslate("Teamreferenz bearbeiten", "Edit team reference")}</h3>
        ${fields.map(([name, label]) => `<label class="small" for="rh-team-${name}">${label}</label>
          <input class="input" id="rh-team-${name}" name="${name}" value="${teamEscape(data[name] || "")}" ${name === "title" ? "required" : ""}>`).join("")}
        <div class="toolbar"><button class="btn primary" type="submit" ${canWrite ? "" : "disabled"}>${teamTranslate("Änderung speichern", "Save changes")}</button>
        ${!teamNewReference && canWrite ? `<button class="btn" type="button" id="rh-team-delete">${teamTranslate("Teamreferenz löschen", "Delete team reference")}</button>` : ""}
        ${!teamNewReference ? `<button class="btn" type="button" id="rh-team-history">${teamTranslate("Änderungsverlauf", "Change history")}</button>` : ""}</div>
        <p id="rh-team-history-result" class="small"></p></form>`;
    }
    if (selectedRow) {
      const sharedPdfRows = sharedPdfs.map(asset => `<div class="field" style="margin:7px 0">
        <div class="small" style="overflow-wrap:anywhere">${teamEscape(asset.name)} · ${Math.ceil(asset.size / 1024)} KiB</div>
        <div class="toolbar"><button class="btn" type="button" data-team-pdf-download="${teamEscape(asset.digest)}">
          ${teamTranslate("PDF herunterladen", "Download PDF")}</button>
          ${canManageTeamPdfs ? `<button class="btn" type="button" data-team-pdf-remove="${teamEscape(asset.digest)}">
            ${teamTranslate("Teamkopie entfernen", "Remove team copy")}</button>` : ""}</div>
        ${canManageTeamPdfs ? `<div class="toolbar"><label class="small">
          <input type="checkbox" data-team-pdf-reader="${teamEscape(asset.digest)}" ${asset.reader_access ? "checked" : ""}>
          ${teamTranslate("Leser dürfen herunterladen", "Readers can download")}</label>
          <button class="btn" type="button" data-team-pdf-access-save="${teamEscape(asset.digest)}">
            ${teamTranslate("Leserechte speichern", "Save reader access")}</button></div>` : ""}</div>`).join("");
      const shareForm = shareablePrivatePdfs.length
        ? `<form id="rh-team-pdf-share" class="toolbar">
            <select class="input" name="attachmentId" required>
              <option value="">${teamTranslate("Privaten Anhang auswählen", "Select a private attachment")}</option>
              ${shareablePrivatePdfs.map(item => `<option value="${teamEscape(item.id)}">
                ${teamEscape(item.filename)} · ${Math.ceil(item.blob.size / 1024)} KiB</option>`).join("")}
            </select>
            <label class="small"><input type="checkbox" name="readerAccess" checked>
              ${teamTranslate("Leser dürfen herunterladen", "Readers can download")}</label>
            <button class="btn" type="submit">${teamTranslate("Ausgewählten PDF-Anhang teilen", "Share selected PDF attachment")}</button>
          </form>`
        : `<p class="small">${teamTranslate("Kein passender privater PDF-Anhang für diese Referenz in diesem Browser.", "No matching private PDF attachment for this reference in this browser.")}</p>`;
      const shareControls = canManageTeamPdfs
        ? `<p class="small">${teamTranslate(
          "Der Upload überträgt nur die ausgewählte PDF. Owner und Bearbeiter können sie immer herunterladen; der Zugriff für Leser ist je PDF steuerbar. Die private Originaldatei bleibt unverändert. Maximal 8 MiB pro PDF.",
          "Only the selected PDF is uploaded. Owners and editors can always download it; reader access is configurable per PDF. The private original stays unchanged. Maximum 8 MiB per PDF."
        )}</p>${shareForm}${oversizedPrivatePdfCount ? `<p class="small">${teamTranslate(
          `${oversizedPrivatePdfCount} privater Anhang überschreitet 8 MiB und ist nicht teilbar.`,
          `${oversizedPrivatePdfCount} private attachment(s) exceed 8 MiB and cannot be shared.`
        )}</p>` : ""}`
        : !online ? `<p class="small">${teamTranslate(
          "Für gemeinsame PDFs ist eine aktive Serververbindung erforderlich; es werden keine Teamdateien offline zwischengespeichert.",
          "An active server connection is required for shared PDFs; team files are not cached offline."
        )}</p>`
          : selectedQueue ? `<p class="small">${teamTranslate(
            "Synchronisiere oder löse zuerst die offenen Referenzänderungen, bevor du PDFs teilst.",
            "Sync or resolve pending reference changes before sharing PDFs."
          )}</p>` : "";
      const sharedPdfStatus = !hasServerReference
        ? teamTranslate("Diese Referenz muss zuerst mit dem Teamserver synchronisiert werden.", "Sync this reference with the team server first.")
        : sharedPdfError
          ? sharedPdfError
          : online
            ? sharedPdfs.length ? "" : teamTranslate(
              canWrite ? "Für diese Teamreferenz wurden noch keine PDFs freigegeben." : "Für dich sind keine PDFs dieser Teamreferenz freigegeben.",
              canWrite ? "No PDFs have been shared for this team reference." : "No PDFs are shared with you for this team reference."
            )
            : teamTranslate("Zum Anzeigen gemeinsamer PDFs ist eine Serververbindung erforderlich.", "Connect to the server to view shared PDFs.");
      editorHtml += `<div class="panel section"><h3>${teamTranslate("Team-PDFs", "Team PDFs")}</h3>
        ${sharedPdfStatus ? `<p class="small" role="status">${teamEscape(sharedPdfStatus)}</p>` : ""}
        ${sharedPdfRows}${shareControls}</div>`;
    }
    const selectedStatus = selectedCollection ? `${selectedCollection.role} · ${rows.length} ${teamTranslate("Referenzen", "references")}` : "";
    main.innerHTML = `<div class="panel section">
      <div class="heading"><div><div class="eyebrow">KOLLABORATION</div><h1>${teamTranslate("Team-Bibliotheken", "Team libraries")}</h1>
      <div class="sub">${teamEscape(teamSession.label)} · ${teamEscape(userId)}</div></div></div>
      <p id="rh-team-status" class="small" role="status">${teamEscape(teamMessage || teamStatusText(queue, !online))}</p>
      <div class="toolbar"><button class="btn" type="button" id="rh-team-refresh" ${teamBusy || !teamSession.token ? "disabled" : ""}>${teamTranslate("Jetzt synchronisieren", "Sync now")}</button>
      ${!teamSession.token ? `<button class="btn" type="button" id="rh-team-reconnect">${teamTranslate("Wieder verbinden", "Reconnect")}</button>` : ""}
      <button class="btn" type="button" id="rh-team-logout">${teamTranslate("Abmelden", "Sign out")}</button>
      <span class="status">${teamEscape(selectedStatus)}</span></div>
      <label class="small" for="rh-team-collection">${teamTranslate("Team-Sammlung", "Team collection")}</label>
      <select class="input" id="rh-team-collection">${snapshot.collections.map(item =>
        `<option value="${teamEscape(item.id)}" ${item.id === teamSelectedCollection ? "selected" : ""}>${teamEscape(item.name)} (${teamEscape(item.role)})</option>`
      ).join("")}</select>
      ${online ? `<form id="rh-team-create-collection" class="toolbar"><input class="input" name="name" maxlength="200" placeholder="${teamTranslate("Neue Sammlung", "New collection")}" required>
        <button class="btn" type="submit">${teamTranslate("Sammlung erstellen", "Create collection")}</button></form>` : ""}
      ${selectedCollection && privateReference && canWrite ? `<div class="panel section">
        <strong>${teamTranslate("Explizite Einzel-Freigabe", "Explicit single-reference share")}</strong>
        <p class="small">${teamEscape(privateReference.title)} · ${teamTranslate("Notizen, Tags und Bewertungen bleiben lokal. PDFs bleiben privat, bis du einzelne Dateien unten ausdrücklich teilst.", "Notes, tags and assessments stay local. PDFs remain private unless you explicitly share individual files below.")}</p>
        <button class="btn" type="button" id="rh-team-share-private">${teamTranslate("Ausgewählte private Referenz freigeben", "Share selected private reference")}</button></div>` : ""}
      ${memberPanel}
      ${conflicts.length ? `<h3>${teamTranslate("Konflikte", "Conflicts")}</h3>${conflictHtml}` : ""}
      ${blockedHtml ? `<h3>${teamTranslate("Blockierte Änderungen", "Blocked changes")}</h3>${blockedHtml}` : ""}
      <div class="panel section"><h3>${teamTranslate("Referenzen", "References")}</h3>
        ${canWrite ? `<button class="btn" type="button" id="rh-team-new-reference">${teamTranslate("Neue Referenz", "New reference")}</button>` : ""}
        <div class="cardgrid" style="grid-template-columns:minmax(220px,1fr) minmax(280px,2fr);gap:14px">
          <div>${referenceHtml}</div><div>${editorHtml}</div></div></div>
      <div class="note">${teamTranslate("Private Daten werden niemals automatisch veröffentlicht. Bibliografische Felder und PDF-Dateien werden getrennt und nur nach ausdrücklicher Auswahl geteilt. Team-PDFs werden nicht offline zwischengespeichert. Offline-Kopien sind im Browserprofil unverschlüsselt; ein Widerruf kann bereits heruntergeladene Dateien nicht zurückholen.", "Private data are never published automatically. Bibliographic fields and PDF files are shared separately and only after explicit selection. Team PDFs are not cached offline. Offline copies are unencrypted in this browser profile; revocation cannot recall files already downloaded.")}</div>
      </div>`;

    main.querySelector("#rh-team-refresh")?.addEventListener("click", () => teamRun(teamSync));
    main.querySelector("#rh-team-reconnect")?.addEventListener("click", teamLogout);
    main.querySelector("#rh-team-logout")?.addEventListener("click", teamLogout);
    main.querySelector("#rh-team-collection")?.addEventListener("change", event => {
      teamSelectedCollection = event.target.value;
      teamSelectedReference = "";
      teamNewReference = false;
      teamMessage = "";
      teamRenderContent(main);
    });
    main.querySelector("#rh-team-create-collection")?.addEventListener("submit", event => {
      event.preventDefault();
      const name = new FormData(event.currentTarget).get("name");
      teamRun(() => teamCreateCollection(name));
    });
    main.querySelector("#rh-team-share-private")?.addEventListener("click", () => teamRun(async () => {
      if (!privateReference) throw new Error("Bitte zuerst eine Referenz in der privaten Bibliothek auswählen.");
      await teamEnqueue(teamSelectedCollection, privateReference.id, teamPublicRecord(privateReference));
      teamMessage = teamTranslate("Referenz wurde ausdrücklich freigegeben.", "Reference was explicitly shared.");
    }));
    main.querySelector("#rh-team-pdf-share")?.addEventListener("submit", event => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      const attachmentId = formData.get("attachmentId");
      const readerAccess = formData.get("readerAccess") === "on";
      const attachment = shareablePrivatePdfs.find(item => item.id === attachmentId);
      if (!attachment) {
        teamMessage = teamTranslate("Bitte einen verfügbaren privaten PDF-Anhang auswählen.", "Select an available private PDF attachment.");
        teamRenderContent(main);
        return;
      }
      if (!window.confirm(teamTranslate(
        `„${attachment.filename}“ an „${selectedCollection.name}“ übertragen? Leserzugriff ${readerAccess ? "wird gewährt" : "wird nicht gewährt"}. Die private Originaldatei bleibt erhalten.`,
        `Upload “${attachment.filename}” to “${selectedCollection.name}”? Reader access ${readerAccess ? "will be granted" : "will not be granted"}. The private original remains unchanged.`
      ))) return;
      teamRun(async () => {
        await teamSharePrivatePdf(selectedCollection.id, selectedRow.id, attachment.id, readerAccess);
        teamMessage = teamTranslate("PDF wurde ausdrücklich für diese Teamsammlung freigegeben.", "PDF explicitly shared with this team collection.");
      });
    });
    main.querySelectorAll("[data-team-pdf-download]").forEach(button => button.addEventListener("click", () =>
      teamRun(async () => {
        await teamDownloadSharedPdf(teamSelectedCollection, teamSelectedReference, button.dataset.teamPdfDownload);
        teamMessage = teamTranslate("PDF-Download wurde gestartet.", "PDF download started.");
      })));
    main.querySelectorAll("[data-team-pdf-remove]").forEach(button => button.addEventListener("click", () => {
      if (!window.confirm(teamTranslate(
        "Die freigegebene Teamkopie entfernen? Die private Originaldatei bleibt unverändert.",
        "Remove the shared team copy? The private original remains unchanged."
      ))) return;
      teamRun(async () => {
        await teamRemoveSharedPdf(teamSelectedCollection, teamSelectedReference, button.dataset.teamPdfRemove);
        teamMessage = teamTranslate("Freigegebene Teamkopie wurde entfernt.", "Shared team copy removed.");
      });
    }));
    main.querySelectorAll("[data-team-pdf-access-save]").forEach(button => button.addEventListener("click", () => {
      const digest = button.dataset.teamPdfAccessSave;
      const checkbox = main.querySelector(`input[data-team-pdf-reader="${digest}"]`);
      if (!(checkbox instanceof HTMLInputElement)) {
        teamMessage = teamTranslate("PDF-Leserechte konnten nicht gelesen werden.", "PDF reader access could not be read.");
        teamRenderContent(main);
        return;
      }
      const readerAccess = checkbox.checked;
      if (!window.confirm(teamTranslate(
        `Leserzugriff auf diese PDF ${readerAccess ? "gewähren" : "entziehen"}? Bereits heruntergeladene Kopien bleiben bestehen.`,
        `${readerAccess ? "Grant" : "Revoke"} reader access to this PDF? Already downloaded copies remain.`
      ))) return;
      teamRun(async () => {
        await teamSetPdfReaderAccess(teamSelectedCollection, teamSelectedReference, digest, readerAccess);
        teamMessage = teamTranslate(
          readerAccess ? "Leserzugriff auf die PDF wurde gewährt." : "Leserzugriff auf die PDF wurde entzogen.",
          readerAccess ? "Reader access to the PDF was granted." : "Reader access to the PDF was revoked."
        );
      });
    }));
    main.querySelector("#rh-team-new-reference")?.addEventListener("click", () => {
      teamSelectedReference = "ref-" + crypto.randomUUID();
      teamNewReference = true;
      teamRenderContent(main);
    });
    main.querySelectorAll("[data-team-reference]").forEach(button => button.addEventListener("click", () => {
      teamSelectedReference = button.dataset.teamReference;
      teamNewReference = false;
      teamRenderContent(main);
    }));
    main.querySelector("#rh-team-reference-form")?.addEventListener("submit", event => {
      event.preventDefault();
      const values = { ...(selectedQueue?.data || selectedRow?.data || {}),
        ...Object.fromEntries(new FormData(event.currentTarget).entries()), id: teamSelectedReference };
      teamRun(async () => {
        await teamEnqueue(teamSelectedCollection, teamSelectedReference, values);
        teamNewReference = false;
        teamMessage = teamTranslate("Änderung wurde gespeichert bzw. zur Synchronisation vorgemerkt.", "Change saved or queued for sync.");
      });
    });
    main.querySelector("#rh-team-delete")?.addEventListener("click", () => teamRun(async () => {
      if (!window.confirm(teamTranslate("Teamreferenz wirklich löschen?", "Delete this team reference?"))) return;
      await teamEnqueue(teamSelectedCollection, teamSelectedReference, null);
      teamSelectedReference = "";
      teamMessage = teamTranslate("Löschung wurde gespeichert bzw. zur Synchronisation vorgemerkt.", "Deletion saved or queued for sync.");
    }));
    main.querySelector("#rh-team-history")?.addEventListener("click", () => teamRun(async () => {
      if (!teamSession.token) throw new Error("Der Änderungsverlauf benötigt eine Online-Verbindung.");
      const response = await teamRequest(`/v1/collections/${encodeURIComponent(teamSelectedCollection)}/references/${encodeURIComponent(teamSelectedReference)}/history`,
        teamSession.token);
      const output = main.querySelector("#rh-team-history-result");
      if (output) output.textContent = response.history.map(item =>
        `r${item.revision} · ${item.actor} · ${item.changed_at} · ${item.fields.join(", ")}`).join("\n") ||
        teamTranslate("Noch keine Änderungen protokolliert.", "No changes recorded.");
    }));
    main.querySelector("#rh-team-member-form")?.addEventListener("submit", event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      teamRun(() => teamSetMember(teamSelectedCollection, values.userId.trim(), values.role));
    });
    main.querySelectorAll("[data-team-revoke]").forEach(button => button.addEventListener("click", () =>
      teamRun(() => teamRemoveMember(teamSelectedCollection, button.dataset.teamRevoke))));
    main.querySelectorAll("[data-team-conflict]").forEach(button => button.addEventListener("click", () =>
      teamRun(() => teamResolveConflict(button.dataset.teamConflict, button.dataset.keepLocal === "1"))));
    const memberList = main.querySelector("#rh-team-members");
    if (memberList && selectedCollection) {
      teamRequest(`/v1/collections/${encodeURIComponent(selectedCollection.id)}/members`, teamSession.token)
        .then(result => {
          if (!memberList.isConnected) return;
          memberList.innerHTML = result.members.map(member =>
            `<p>${teamEscape(member.label)} · ${teamEscape(member.role)} · ${teamEscape(member.user_id)}
              ${member.role !== "owner" ? `<button class="btn" type="button" data-team-revoke="${teamEscape(member.user_id)}">×</button>` : ""}</p>`
          ).join("");
          memberList.querySelectorAll("[data-team-revoke]").forEach(button => button.addEventListener("click", () =>
            teamRun(() => teamRemoveMember(teamSelectedCollection, button.dataset.teamRevoke))));
        })
        .catch(error => {
          if (memberList.isConnected) memberList.textContent = error.message;
        });
    }
  }

  function renderTeamView(main) {
    teamRenderRoot = main;
    main.innerHTML = `<div class="heading"><div><div class="eyebrow">KOLLABORATION</div>
      <h1>${teamTranslate("Team-Bibliotheken", "Team libraries")}</h1>
      <div class="sub">${teamTranslate("Explizite Freigaben über den internen Teamserver", "Explicit sharing through the internal team server")}</div></div></div>
      <div id="rh-team-content"></div>`;
    const content = main.querySelector("#rh-team-content");
    teamRenderContent(content).catch(error => {
      content.innerHTML = `<div class="panel section"><p class="small" role="alert">${teamEscape(error.message)}</p></div>`;
    });
  }

  function setSelectedPrivateReference(referenceId) {
    selectedPrivateReference = typeof referenceId === "string" ? referenceId : "";
  }

  window.addEventListener("online", () => {
    if (teamSession) {
      teamSession.online = Boolean(teamSession.token);
      if (teamSession.token) teamRun(teamSync);
      else if (teamRenderRoot && teamViewIsActive()) teamRenderContent(teamRenderRoot);
    }
  });
  window.addEventListener("offline", () => {
    if (teamSession) {
      teamSession.online = false;
      if (teamRenderRoot && teamViewIsActive()) teamRenderContent(teamRenderRoot);
    }
  });

  async function handleLibrary(path, request) {
    const current = await readLibrary();
    if (path === "/api/library" && request.method === "GET") return jsonResponse(current);
    if (path === "/api/library/save" && request.method === "POST") {
      const body = await jsonBody(request);
      const expectedRevision = Number.isSafeInteger(body.baseRevision) ? body.baseRevision : current.revision;
      const { baseRevision, ...updates } = body;
      return jsonResponse(await saveLibrary({ ...current, ...updates, libraryId: current.libraryId,
        smartGroups: current.smartGroups, combinationGroups: current.combinationGroups,
        legacyTables: current.legacyTables }, expectedRevision));
    }
    if (path === "/api/library/initialize" && request.method === "POST") {
      if (current.refs.length || current.groups.length) return errorResponse(409, "Bibliothek ist bereits initialisiert.");
      const body = await jsonBody(request);
      return jsonResponse(await saveLibrary({ ...current, ...body, libraryId: current.libraryId }, current.revision));
    }
    if (path === "/api/library/merge") return errorResponse(501, "Zusammenführen zweier Referenzen ist in v0.3.0 noch nicht portiert.");
    return errorResponse(404, "Unbekannter Bibliothekspfad.");
  }

  async function handleGroups(path, request, kind) {
    const current = await readLibrary();
    const property = kind === "smart" ? "smartGroups" : "combinationGroups";
    const otherProperty = kind === "smart" ? "combinationGroups" : "smartGroups";
    const base = kind === "smart" ? "/api/smart-groups" : "/api/combination-groups";
    const suffix = path.slice(base.length).replace(/^\//, "");
    if (request.method === "GET" && !suffix) return jsonResponse({ groups: current[property] });
    if (request.method === "POST" && !suffix) {
      const body = await jsonBody(request);
      const input = { ...body, id: body?.id || newId() };
      const validated = kind === "smart" ? validateSmartGroup(input) : validateCombinationGroup(input);
      const saved = { ...validated, updatedAt: new Date().toISOString() };
      if (current[otherProperty].some(item => item.id === saved.id)) {
        return errorResponse(409, "Gruppen-ID wird bereits von einer anderen Gruppenart verwendet.");
      }
      const nameKey = saved.name.toLocaleLowerCase("de");
      const nameExists = current.groups.some(name => name.trim().toLocaleLowerCase("de") === nameKey) ||
        [...current.smartGroups, ...current.combinationGroups].some(item =>
          item.id !== saved.id && item.name.toLocaleLowerCase("de") === nameKey);
      if (nameExists) return errorResponse(409, "Eine Gruppe mit diesem Namen existiert bereits.");
      if (kind === "combination") {
        for (const source of saved.definition.sources) {
          const exists = source.type === "manual"
            ? current.groups.includes(source.id)
            : current.smartGroups.some(item => item.id === source.id);
          if (!exists) return errorResponse(409, `Quellgruppe existiert nicht mehr: ${source.id}`);
        }
      }
      const existing = current[property].some(item => item.id === saved.id);
      const updated = current[property].map(item => item.id === saved.id ? saved : item);
      const nextGroups = existing ? updated : [...updated, saved];
      await saveLibrary({ ...current, [property]: nextGroups }, current.revision);
      return jsonResponse(saved, existing ? 200 : 201);
    }
    if (request.method === "DELETE" && suffix) {
      const id = decodeURIComponent(suffix);
      if (!current[property].some(item => item.id === id)) return errorResponse(404, "Gruppe nicht gefunden.");
      if (kind === "smart" && current.combinationGroups.some(group =>
        group.definition.sources.some(source => source.type === "smart" && source.id === id))) {
        return errorResponse(409, "Smart Group wird von einer Combination Group verwendet und kann nicht gelöscht werden.");
      }
      const nextGroups = current[property].filter(item => item.id !== id);
      await saveLibrary({ ...current, [property]: nextGroups }, current.revision);
      return jsonResponse({ deleted: true });
    }
    return errorResponse(405, "Methode für Gruppenendpunkt nicht unterstützt.");
  }

  async function handlePdf(path, request) {
    const match = path.match(/^\/api\/pdfs\/([^/]+)(?:\/open\/([a-f0-9]{32})|\/attachments\/([a-f0-9]{32}))?$/);
    if (!match) return errorResponse(404, "Unbekannter PDF-Pfad.");
    const refId = decodeURIComponent(match[1]);
    const attachmentId = match[2] || match[3];
    const current = await readLibrary();
    if (!current.refs.some(ref => ref.id === refId)) return errorResponse(404, "Referenz existiert nicht.");

    if (request.method === "GET" && !attachmentId) {
      const files = (await getAll("attachments")).filter(item => item.refId === refId);
      return jsonResponse({ attachments: files.map(({ id, filename, original_filename }) =>
        ({ id, filename, original_filename })) });
    }
    if (request.method === "POST" && !attachmentId) {
      const blob = await request.blob();
      if (blob.size < 8) return errorResponse(400, "PDF-Datei ist leer oder ungültig.");
      const prefix = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
      if (new TextDecoder().decode(prefix) !== "%PDF-") return errorResponse(415, "Datei ist kein PDF.");
      const sequence = Number(request.headers.get("X-Ref-Sequence"));
      if (!Number.isSafeInteger(sequence) || sequence < 1) return errorResponse(400, "Ungültige Referenzlaufnummer.");
      const author = (request.headers.get("X-Ref-Author") || "Unbekannt").replace(/[^\p{L}\p{N}._-]/gu, "_").slice(0, 60);
      const year = request.headers.get("X-Ref-Year") || "oJ";
      if (year !== "oJ" && !/^\d{4}$/.test(year)) return errorResponse(400, "Ungültiges Erscheinungsjahr.");
      const id = newId();
      const filename = `${sequence}-${author}-${year}.pdf`;
      const saved = { id, refId, filename, original_filename: request.headers.get("X-Original-Filename") || "",
        blob: new Blob([blob], { type: "application/pdf" }), createdAt: new Date().toISOString() };
      await transaction(["attachments"], "readwrite",
        tx => tx.objectStore("attachments").put(saved));
      return jsonResponse({ id, filename, original_filename: saved.original_filename }, 201);
    }
    if (request.method === "DELETE" && match[3]) {
      const file = await getRecord("attachments", match[3]);
      if (!file || file.refId !== refId) return errorResponse(404, "Anhang nicht gefunden.");
      await transaction(["attachments"], "readwrite", tx => tx.objectStore("attachments").delete(match[3]));
      return jsonResponse({ deleted: true });
    }
    if (request.method === "POST" && match[2]) {
      const file = await getRecord("attachments", match[2]);
      if (!file || file.refId !== refId) return errorResponse(404, "PDF nicht vorhanden.");
      return jsonResponse({ opened: false, error: "Öffnen im Betriebssystem ist im Browser nicht möglich; PDF im RefHub-Viewer öffnen." }, 501);
    }
    return errorResponse(405, "Methode für PDF-Endpunkt nicht unterstützt.");
  }

  async function handleWorkspace(url, request) {
    if (request.method === "GET") {
      const kind = url.searchParams.get("kind");
      if (kind) {
        const record = await getRecord("workspace", kind);
        return jsonResponse({ items: record ? record.items : [] });
      }
      const all = await getAll("workspace");
      const byKind = new Map(all.map(item => [item.kind, item.items]));
      return jsonResponse({
        research: byKind.has("research") ? byKind.get("research") : null,
        profiles: byKind.has("profiles") ? byKind.get("profiles") : null
      });
    }
    if (request.method === "POST") {
      const body = await jsonBody(request);
      if (!["research", "profiles"].includes(body.kind) || !Array.isArray(body.items)) {
        return errorResponse(400, "Ungültiger lokaler Arbeitsbereich.");
      }
      await transaction(["workspace"], "readwrite",
        tx => tx.objectStore("workspace").put({ kind: body.kind, items: body.items }));
      return jsonResponse({ saved: true, count: body.items.length });
    }
    return errorResponse(405, "Methode für Arbeitsbereich nicht unterstützt.");
  }

  function emptyClinicalState() {
    return { schemas: [], assessments: [], projects: [], consensus: [], audit: [], consensusHistory: [] };
  }

  function validateClinicalState(value) {
    if (!value || typeof value !== "object" ||
        !["schemas", "assessments", "projects", "consensus", "audit", "consensusHistory"]
          .every(key => Array.isArray(value[key]))) {
      throw new ApiError(400, "Ungültige lokale Daten zur klinischen Bewertung.");
    }
    const collectionKeys = ["schemas", "assessments", "projects", "consensus", "audit", "consensusHistory"];
    if (collectionKeys.some(key => value[key].length > 100000)) {
      throw new ApiError(413, "Klinische Bewertungsdaten überschreiten die unterstützte Größe.");
    }
    const idIsValid = id => typeof id === "string" && /^[A-Za-z0-9._:-]{1,80}$/.test(id);
    const schemas = new Map();
    for (const schema of value.schemas) {
      if (!schema || !idIsValid(schema.id) || typeof schema.name !== "string" ||
          !schema.name.trim() || schema.name.length > 120 || typeof schema.archived !== "boolean") {
        throw new ApiError(400, "Ungültiges klinisches Bewertungsschema.");
      }
      clinicalFields(schema.fields);
      if (schemas.has(schema.id)) throw new ApiError(400, "Doppelte klinische Schema-ID.");
      schemas.set(schema.id, schema);
    }
    const projectIds = new Set();
    for (const project of value.projects) {
      if (!project || !idIsValid(project.id) || typeof project.name !== "string" ||
          !project.name.trim() || project.name.length > 120 ||
          typeof project.description !== "string" || project.description.length > 3000) {
        throw new ApiError(400, "Ungültiges klinisches Bewertungsprojekt.");
      }
      if (projectIds.has(project.id)) throw new ApiError(400, "Doppelte Projekt-ID.");
      projectIds.add(project.id);
    }
    const assessmentIds = new Set();
    for (const assessment of value.assessments) {
      if (!assessment || !idIsValid(assessment.id) || typeof assessment.ref_id !== "string" ||
          !assessment.ref_id || assessment.ref_id.length > 100 || !schemas.has(assessment.schema_id) ||
          typeof assessment.evaluator !== "string" || !assessment.evaluator.trim() ||
          assessment.evaluator.length > 120 ||
          (assessment.project_id && !projectIds.has(assessment.project_id)) ||
          !assessment.values || typeof assessment.values !== "object" || Array.isArray(assessment.values)) {
        throw new ApiError(400, "Ungültige klinische Bewertung.");
      }
      if (assessmentIds.has(assessment.id)) throw new ApiError(400, "Doppelte Bewertungs-ID.");
      assessmentIds.add(assessment.id);
      const fields = schemas.get(assessment.schema_id).fields;
      const allowed = new Set(fields.map(field => field.key));
      if (Object.keys(assessment.values).some(key => !allowed.has(key))) {
        throw new ApiError(400, "Bewertung enthält unbekannte Schemafelder.");
      }
      for (const field of fields) {
        clinicalValue(field, assessment.values[field.key] === undefined ? null : assessment.values[field.key]);
      }
    }
    for (const item of value.consensus) {
      if (!item || !idIsValid(item.id) || typeof item.ref_id !== "string" ||
          !item.ref_id || item.ref_id.length > 100 || !schemas.has(item.schema_id) ||
          (item.project_id && !projectIds.has(item.project_id)) ||
          !["Include", "Exclude", "Unclear"].includes(item.decision) ||
          typeof item.rationale !== "string" || typeof item.resolved_by !== "string" ||
          !Array.isArray(item.assessment_ids)) {
        throw new ApiError(400, "Ungültige klinische Konsensentscheidung.");
      }
    }
    for (const item of value.audit) {
      if (!item || !idIsValid(item.id) || !idIsValid(item.assessment_id) ||
          item.action !== "delete" || !item.snapshot || typeof item.snapshot !== "object") {
        throw new ApiError(400, "Ungültiger klinischer Auditdatensatz.");
      }
    }
    for (const item of value.consensusHistory) {
      if (!item || !idIsValid(item.id) || !idIsValid(item.consensus_id) ||
          !item.snapshot || typeof item.snapshot !== "object") {
        throw new ApiError(400, "Ungültiger klinischer Konsensverlauf.");
      }
    }
    return value;
  }

  function parseLegacyJson(value, label) {
    if (typeof value !== "string") return value;
    try { return JSON.parse(value); }
    catch { throw new Error(`Migrierte klinische Daten enthalten ungültiges JSON (${label}).`); }
  }

  function clinicalFromLegacyTables(tables) {
    if (!tables || typeof tables !== "object") return null;
    const tableNames = ["evaluation_schemas", "clinical_evaluations", "clinical_projects",
      "clinical_consensus", "clinical_audit", "clinical_consensus_history"];
    if (!tableNames.some(name => Array.isArray(tables[name]))) return null;
    const rows = name => Array.isArray(tables[name]) ? tables[name] : [];
    return validateClinicalState({
      schemas: rows("evaluation_schemas").map(row => ({
        id: row.id, name: row.name, fields: parseLegacyJson(row.definition, "Schema"),
        created_at: row.created_at, updated_at: row.updated_at, archived: Boolean(row.archived_at)
      })),
      assessments: rows("clinical_evaluations").map(row => ({
        id: row.id, ref_id: row.ref_id, schema_id: row.schema_id, evaluator: row.evaluator,
        values: parseLegacyJson(row.values_json, "Bewertung"),
        created_at: row.created_at, updated_at: row.updated_at, source: "manual",
        project_id: row.project_id || ""
      })),
      projects: rows("clinical_projects").map(row => ({
        id: row.id, name: row.name, description: row.description || "", created_at: row.created_at
      })),
      consensus: rows("clinical_consensus").map(row => ({
        id: row.id, project_id: row.project_id || "", ref_id: row.ref_id, schema_id: row.schema_id,
        decision: row.decision, rationale: row.rationale, resolved_by: row.resolved_by,
        assessment_ids: parseLegacyJson(row.assessment_ids, "Konsens"),
        created_at: row.created_at, updated_at: row.updated_at
      })),
      audit: rows("clinical_audit").map(row => ({
        id: row.id, assessment_id: row.assessment_id, action: row.action,
        snapshot: parseLegacyJson(row.snapshot_json, "Audit"), changed_at: row.changed_at
      })),
      consensusHistory: rows("clinical_consensus_history").map(row => ({
        id: row.id, consensus_id: row.consensus_id,
        snapshot: parseLegacyJson(row.snapshot_json, "Konsenshistorie"), changed_at: row.changed_at
      }))
    });
  }

  async function readClinicalState() {
    const record = await getRecord("state", "clinical");
    return record ? validateClinicalState(record.value) : emptyClinicalState();
  }

  function updateClinicalState(mutator) {
    return new Promise((resolve, reject) => {
      let result;
      let failure;
      const tx = database.transaction("state", "readwrite");
      const store = tx.objectStore("state");
      const request = store.get("clinical");
      request.onsuccess = () => {
        try {
          const current = request.result
            ? validateClinicalState(request.result.value)
            : emptyClinicalState();
          result = mutator(current);
          store.put({ key: "clinical", value: current });
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      request.onerror = () => {
        failure = request.error || new Error("Lokale Bewertungsdaten konnten nicht gelesen werden.");
        tx.abort();
      };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(failure || tx.error || new Error("Lokale Bewertungstransaktion fehlgeschlagen."));
      tx.onabort = () => reject(failure || tx.error || new Error("Lokale Bewertungstransaktion wurde abgebrochen."));
    });
  }

  function clinicalText(value, label, maximum) {
    if (typeof value !== "string" || !value.trim() || value.length > maximum) {
      throw new ApiError(400, `Ungültiges Feld: ${label}.`);
    }
    return value.trim();
  }

  function clinicalFields(fields) {
    if (!Array.isArray(fields) || fields.length < 1 || fields.length > 30) {
      throw new ApiError(400, "Ein Schema benötigt 1 bis 30 Felder.");
    }
    const keys = new Set();
    return fields.map(field => {
      if (!field || typeof field !== "object") throw new ApiError(400, "Ungültige Schemafeld-Definition.");
      const key = clinicalText(field.key, "Feldschlüssel", 64);
      const label = clinicalText(field.label, "Feldbezeichnung", 120);
      const type = field.type;
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key) || keys.has(key) ||
          !["text", "choice", "number", "date", "boolean"].includes(type)) {
        throw new ApiError(400, "Ungültiger oder doppelter Schemafeld-Schlüssel bzw. Feldtyp.");
      }
      keys.add(key);
      let options = [];
      if (type === "choice") {
        if (!Array.isArray(field.options) || field.options.length < 1 || field.options.length > 40 ||
            field.options.some(item => typeof item !== "string" || !item.trim() || item.length > 150) ||
            new Set(field.options).size !== field.options.length) {
          throw new ApiError(400, `Ungültige Auswahlwerte für ${label}.`);
        }
        options = field.options.map(item => item.trim());
      }
      return { key, label, type, options, required: field.required === true };
    });
  }

  function clinicalValue(field, value) {
    if (value === null || value === "") {
      if (field.required) throw new ApiError(400, `Pflichtfeld fehlt: ${field.key}.`);
      return null;
    }
    if (field.type === "boolean" && typeof value !== "boolean") {
      throw new ApiError(400, `Feld ${field.key} muss Ja/Nein sein.`);
    }
    if (field.type === "number" &&
        (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) >= 1e15)) {
      throw new ApiError(400, `Feld ${field.key} muss eine endliche Zahl sein.`);
    }
    if (field.type === "date") {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          Number.isNaN(Date.parse(value + "T00:00:00Z")) ||
          new Date(value + "T00:00:00Z").toISOString().slice(0, 10) !== value) {
        throw new ApiError(400, `Feld ${field.key} muss ein gültiges ISO-Datum sein.`);
      }
    }
    if (field.type === "choice" && (!field.options.includes(value) || typeof value !== "string")) {
      throw new ApiError(400, `Ungültige Auswahl für ${field.key}.`);
    }
    if (field.type === "text" && (typeof value !== "string" || value.length > 12000)) {
      throw new ApiError(400, `Feld ${field.key} muss Text mit höchstens 12.000 Zeichen sein.`);
    }
    return value;
  }

  function clinicalRecord(record, action, id) {
    if (!record) throw new ApiError(404, "Klinische Bewertung nicht gefunden.");
    return record;
  }

  async function handleEvaluation(url, request) {
    const path = url.pathname;
    const method = request.method;
    if (path === "/api/evaluation/schemas" && method === "GET") {
      const state = await readClinicalState();
      return jsonResponse({ schemas: state.schemas.slice().sort((a, b) =>
        a.name.localeCompare(b.name) || a.id.localeCompare(b.id)) });
    }
    if (path === "/api/evaluation/assessments" && method === "GET") {
      const state = await readClinicalState();
      const refId = url.searchParams.get("ref_id") || "";
      if (refId.length > 100) return errorResponse(400, "Ungültige Referenz-ID.");
      return jsonResponse({ assessments: state.assessments
        .filter(item => !refId || item.ref_id === refId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
        .reverse() });
    }
    if (path === "/api/evaluation/projects" && method === "GET") {
      const state = await readClinicalState();
      return jsonResponse({ projects: state.projects.slice().sort((a, b) =>
        a.name.localeCompare(b.name) || a.id.localeCompare(b.id)) });
    }
    if (path === "/api/evaluation/consensus" && method === "GET") {
      const state = await readClinicalState();
      const projectId = url.searchParams.get("project_id") || "";
      return jsonResponse({ consensus: state.consensus
        .filter(item => !projectId || item.project_id === projectId)
        .slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at)) });
    }
    if (path === "/api/evaluation/audit" && method === "GET") {
      const state = await readClinicalState();
      const assessmentId = url.searchParams.get("assessment_id") || "";
      return jsonResponse({ events: state.audit.filter(item =>
        !assessmentId || item.assessment_id === assessmentId)
        .slice().sort((a, b) => b.changed_at.localeCompare(a.changed_at)) });
    }
    if (path === "/api/evaluation/consensus/history" && method === "GET") {
      const state = await readClinicalState();
      const consensusId = url.searchParams.get("consensus_id") || "";
      return jsonResponse({ events: state.consensusHistory.filter(item =>
        !consensusId || item.consensus_id === consensusId)
        .slice().sort((a, b) => b.changed_at.localeCompare(a.changed_at)) });
    }
    if (path === "/api/evaluation/report" && method === "GET") {
      return jsonResponse(await clinicalReport(url.searchParams.get("project_id")));
    }
    if (path === "/api/evaluation/projects" && method === "POST") {
      const body = await jsonBody(request);
      const name = clinicalText(body.name, "Projektname", 120);
      const description = body.description === undefined ? "" : body.description;
      if (typeof description !== "string" || description.length > 3000) {
        return errorResponse(400, "Ungültige Projektbeschreibung.");
      }
      const project = { id: newId(), name, description: description.trim(), created_at: new Date().toISOString() };
      const result = await updateClinicalState(state => {
        state.projects.push(project);
        return project;
      });
      return jsonResponse(result, 201);
    }
    if (path === "/api/evaluation/schemas" && method === "POST") {
      const body = await jsonBody(request);
      const name = clinicalText(body.name, "Schemaname", 120);
      const fields = clinicalFields(body.fields);
      const id = body.id || newId();
      if (typeof id !== "string" || !/^[A-Za-z0-9-]{3,80}$/.test(id)) {
        return errorResponse(400, "Ungültige Schema-ID.");
      }
      const result = await updateClinicalState(state => {
        const existing = state.schemas.find(item => item.id === id);
        if (existing?.archived) throw new ApiError(409, "Archivierte Schemata können nicht geändert werden.");
        if (existing && state.assessments.some(item => item.schema_id === id)) {
          throw new ApiError(409, "Verwendete Schemata sind unveränderlich. Erstelle eine neue Schemaversion.");
        }
        const now = new Date().toISOString();
        const schema = { id, name, fields, created_at: existing?.created_at || now,
          updated_at: now, archived: false };
        if (existing) state.schemas[state.schemas.indexOf(existing)] = schema;
        else state.schemas.push(schema);
        return schema;
      });
      return jsonResponse(result, 201);
    }
    const reactivate = path.match(/^\/api\/evaluation\/schemas\/([A-Za-z0-9-]{3,80})\/reactivate$/);
    if (reactivate && method === "POST") {
      const result = await updateClinicalState(state => {
        const schema = clinicalRecord(state.schemas.find(item => item.id === reactivate[1]));
        schema.archived = false;
        schema.updated_at = new Date().toISOString();
        return { id: schema.id, action: "reactivated" };
      });
      return jsonResponse(result);
    }
    const schemaDelete = path.match(/^\/api\/evaluation\/schemas\/([A-Za-z0-9-]{3,80})$/);
    if (schemaDelete && method === "DELETE") {
      const result = await updateClinicalState(state => {
        const schema = clinicalRecord(state.schemas.find(item => item.id === schemaDelete[1]));
        if (state.assessments.some(item => item.schema_id === schema.id)) {
          schema.archived = true;
          schema.updated_at = new Date().toISOString();
          return { id: schema.id, action: "archived" };
        }
        state.schemas = state.schemas.filter(item => item.id !== schema.id);
        return { id: schema.id, action: "deleted" };
      });
      return jsonResponse(result);
    }
    if (path === "/api/evaluation/assessments" && method === "POST") {
      const body = await jsonBody(request);
      const refId = clinicalText(body.ref_id, "Referenz-ID", 100);
      const schemaId = clinicalText(body.schema_id, "Schema-ID", 80);
      const evaluator = clinicalText(body.evaluator, "Bewerter", 120);
      const projectId = body.project_id || "";
      if (projectId && (typeof projectId !== "string" || projectId.length > 80)) {
        return errorResponse(400, "Ungültige Projekt-ID.");
      }
      if (!body.values || typeof body.values !== "object" || Array.isArray(body.values)) {
        return errorResponse(400, "Ungültige Bewertungswerte.");
      }
      const library = await readLibrary();
      if (!library.refs.some(item => item.id === refId)) return errorResponse(404, "Referenz nicht gefunden.");
      const result = await updateClinicalState(state => {
        if (projectId && !state.projects.some(item => item.id === projectId)) {
          throw new ApiError(404, "Bewertungsprojekt nicht gefunden.");
        }
        const schema = state.schemas.find(item => item.id === schemaId);
        if (!schema) throw new ApiError(404, "Bewertungsschema nicht gefunden.");
        const id = body.id || newId();
        if (typeof id !== "string" || !/^[A-Za-z0-9-]{3,80}$/.test(id)) {
          throw new ApiError(400, "Ungültige Bewertungs-ID.");
        }
        if (schema.archived && !body.id) throw new ApiError(409, "Archivierte Schemata können nicht für neue Bewertungen verwendet werden.");
        const old = state.assessments.find(item => item.id === id);
        if (old && (old.ref_id !== refId || old.schema_id !== schemaId || old.evaluator !== evaluator ||
                    old.project_id !== projectId)) {
          throw new ApiError(409, "Identität und Projekt einer Bewertung können nicht geändert werden.");
        }
        const allowed = new Set(schema.fields.map(field => field.key));
        if (Object.keys(body.values).some(key => !allowed.has(key))) {
          throw new ApiError(400, "Bewertung enthält unbekannte Schemafelder.");
        }
        const values = Object.fromEntries(schema.fields.map(field =>
          [field.key, clinicalValue(field, body.values[field.key] === undefined ? null : body.values[field.key])]));
        const now = new Date().toISOString();
        const assessment = { id, ref_id: refId, schema_id: schemaId, evaluator, values,
          created_at: old?.created_at || now, updated_at: now, source: "manual", project_id: projectId };
        if (old) state.assessments[state.assessments.indexOf(old)] = assessment;
        else state.assessments.push(assessment);
        return assessment;
      });
      return jsonResponse(result, 201);
    }
    const assessmentDelete = path.match(/^\/api\/evaluation\/assessments\/([A-Za-z0-9-]{3,80})$/);
    if (assessmentDelete && method === "DELETE") {
      const result = await updateClinicalState(state => {
        const assessment = clinicalRecord(state.assessments.find(item => item.id === assessmentDelete[1]));
        state.audit.push({ id: newId(), assessment_id: assessment.id, action: "delete",
          snapshot: structuredClone(assessment), changed_at: new Date().toISOString() });
        state.assessments = state.assessments.filter(item => item.id !== assessment.id);
        return { id: assessment.id, action: "deleted", audit_recorded: true };
      });
      return jsonResponse(result);
    }
    if (path === "/api/evaluation/consensus" && method === "POST") {
      const body = await jsonBody(request);
      const projectId = body.project_id || "";
      const refId = clinicalText(body.ref_id, "Referenz-ID", 100);
      const schemaId = clinicalText(body.schema_id, "Schema-ID", 80);
      const decision = clinicalText(body.decision, "Entscheidung", 120);
      const rationale = clinicalText(body.rationale, "Begründung", 12000);
      const resolvedBy = clinicalText(body.resolved_by, "Bewerter", 120);
      if (!["Include", "Exclude", "Unclear"].includes(decision)) return errorResponse(400, "Ungültige Konsensentscheidung.");
      const result = await updateClinicalState(state => {
        if (projectId && !state.projects.some(item => item.id === projectId)) {
          throw new ApiError(404, "Bewertungsprojekt nicht gefunden.");
        }
        if (!state.schemas.some(item => item.id === schemaId)) {
          throw new ApiError(404, "Bewertungsschema nicht gefunden.");
        }
        const ratings = state.assessments.filter(item => item.ref_id === refId &&
          item.schema_id === schemaId && item.project_id === projectId);
        if (new Set(ratings.map(item => item.evaluator)).size < 2) {
          throw new ApiError(409, "Mindestens zwei unabhängige Bewerter sind erforderlich.");
        }
        const idKey = item => item.project_id + "|" + item.ref_id + "|" + item.schema_id;
        const existing = state.consensus.find(item => idKey(item) === projectId + "|" + refId + "|" + schemaId);
        const now = new Date().toISOString();
        if (existing) {
          state.consensusHistory.push({ id: newId(), consensus_id: existing.id,
            snapshot: { decision: existing.decision, rationale: existing.rationale,
              resolved_by: existing.resolved_by, assessment_ids: existing.assessment_ids },
            changed_at: now });
          Object.assign(existing, { decision, rationale, resolved_by: resolvedBy,
            assessment_ids: ratings.map(item => item.id), updated_at: now });
          return existing;
        }
        const consensus = { id: newId(), project_id: projectId, ref_id: refId, schema_id: schemaId,
          decision, rationale, resolved_by: resolvedBy, assessment_ids: ratings.map(item => item.id),
          created_at: now, updated_at: now };
        state.consensus.push(consensus);
        return consensus;
      });
      return jsonResponse(result, 201);
    }
    return errorResponse(404, "Unbekannter klinischer Bewertungsendpunkt.");
  }

  async function clinicalReport(projectId) {
    const state = await readClinicalState();
    if (projectId === "") projectId = "";
    else if (projectId !== null && !state.projects.some(item => item.id === projectId)) {
      throw new ApiError(404, "Bewertungsprojekt nicht gefunden.");
    }
    const library = await readLibrary();
    const references = new Map(library.refs.map(item => [item.id, item.title || item.id]));
    const schemas = new Map(state.schemas.map(item => [item.id, item.name]));
    const projects = new Map(state.projects.map(item => [item.id, item.name]));
    const selected = state.assessments.filter(item => projectId === null ||
      item.project_id === projectId);
    const groups = new Map();
    for (const assessment of selected) {
      const key = [assessment.project_id || "", assessment.ref_id, assessment.schema_id].join("|");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(assessment);
    }
    const consensus = new Map(state.consensus.filter(item => projectId === null ||
      item.project_id === projectId).map(item =>
      [[item.project_id || "", item.ref_id, item.schema_id].join("|"), item]));
    const rows = [...groups.entries()].map(([key, assessments]) => {
      const [pid, refId, schemaId] = key.split("|");
      const reviewers = new Set(assessments.map(item => item.evaluator.trim().toLocaleLowerCase()));
      const common = assessments.length ? Object.keys(assessments[0].values).filter(field =>
        assessments.every(item => Object.prototype.hasOwnProperty.call(item.values, field))) : [];
      const differing = common.filter(field => {
        const values = assessments.map(item => item.values[field]);
        return values.every(value => value !== "" && value !== null && value !== undefined) &&
          new Set(values.map(value => JSON.stringify(value))).size > 1;
      }).sort();
      const entry = consensus.get(key);
      const snapshot = entry ? { ...entry,
        needs_review: JSON.stringify([...entry.assessment_ids].sort()) !==
          JSON.stringify(assessments.map(item => item.id).sort()) } : null;
      assessments.sort((a, b) => a.evaluator.localeCompare(b.evaluator) || a.id.localeCompare(b.id));
      return { project_id: pid, project_name: projects.get(pid) || "Without project",
        ref_id: refId, reference_title: references.get(refId) || refId,
        schema_id: schemaId, schema_name: schemas.get(schemaId) || schemaId,
        assessment_count: assessments.length, reviewer_count: reviewers.size,
        comparison_ready: reviewers.size >= 2, differing_fields: differing, consensus: snapshot,
        assessments: assessments.map(({ id, evaluator, values, created_at, updated_at }) =>
          ({ id, evaluator, values, created_at, updated_at })) };
    });
    rows.sort((a, b) => a.project_name.localeCompare(b.project_name) ||
      a.reference_title.localeCompare(b.reference_title) || a.schema_name.localeCompare(b.schema_name));
    const decisions = Object.fromEntries(["Include", "Exclude", "Unclear"].map(decision =>
      [decision, rows.filter(item => item.consensus?.decision === decision).length]));
    return { project_id: projectId, generated_at: new Date().toISOString(),
      summary: { projects: new Set(rows.map(item => item.project_id)).size,
        references: new Set(rows.map(item => item.project_id + "|" + item.ref_id)).size,
        assessment_groups: rows.length, assessments: selected.length,
        comparable_groups: rows.filter(item => item.comparison_ready).length,
        groups_with_differences: rows.filter(item => item.comparison_ready && item.differing_fields.length).length,
        consensus_documented: rows.filter(item => item.consensus).length,
        consensus_needs_review: rows.filter(item => item.consensus?.needs_review).length,
        consensus_pending: rows.filter(item => item.comparison_ready && !item.consensus).length,
        consensus_decisions: decisions },
      groups: rows, note: "Descriptive counts of manually entered assessments; not an automated clinical or evidence judgement." };
  }

  async function boundedResponseText(response, maximumBytes) {
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) {
      await response.body?.cancel();
      throw new ApiError(502, "Die Antwort der Datenquelle überschreitet das Größenlimit.");
    }
    if (!response.body?.getReader) {
      const text = await response.text();
      if (new TextEncoder().encode(text).byteLength > maximumBytes) {
        throw new ApiError(502, "Die Antwort der Datenquelle überschreitet das Größenlimit.");
      }
      return text;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = "";
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > maximumBytes) {
        await reader.cancel();
        throw new ApiError(502, "Die Antwort der Datenquelle überschreitet das Größenlimit.");
      }
      text += decoder.decode(part.value, { stream: true });
    }
    return text + decoder.decode();
  }

  async function upstreamText(url, maximumBytes, accept) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await nativeFetch(url, { headers: { Accept: accept }, signal: controller.signal });
      if (!response.ok) {
        const status = response.status === 429 ? 429 : 502;
        await response.body?.cancel();
        throw new ApiError(status, `Datenquelle antwortete mit HTTP ${response.status}${status === 429 ? " (Limit erreicht)" : ""}.`);
      }
      return await boundedResponseText(response, maximumBytes);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error.name === "AbortError") throw new ApiError(504, "Zeitüberschreitung bei der Datenquelle.");
      throw new ApiError(502, `Datenquelle nicht erreichbar: ${error.message}`);
    } finally {
      clearTimeout(timer);
    }
  }

  async function upstreamJson(url, maximumBytes = 8_000_000) {
    const text = await upstreamText(url, maximumBytes, "application/json");
    try { return JSON.parse(text); }
    catch { throw new ApiError(502, "Die Datenquelle lieferte kein gültiges JSON."); }
  }

  function doiFromMetadataPath(path, prefix) {
    let doi;
    try { doi = decodeURIComponent(path.slice(prefix.length)); }
    catch { throw new ApiError(400, "Ungültige DOI-Kodierung."); }
    if (!/^10\.\d{4,9}\/[^\s<>]{1,250}$/i.test(doi)) {
      throw new ApiError(400, "Ungültige DOI. Erwartet wird beispielsweise 10.1234/beispiel.");
    }
    return doi;
  }

  async function handleDoiMetadata(path, request, provider) {
    if (request.method !== "GET") throw new ApiError(405, "DOI-Metadaten sind nur lesbar.");
    const prefix = `/api/${provider}/`;
    const doi = doiFromMetadataPath(path, prefix);
    if (provider === "crossref") {
      const pathDoi = encodeURIComponent(doi).replace(/%2F/gi, "/");
      return jsonResponse(await upstreamJson(
        `https://api.crossref.org/works/${pathDoi}`, 3_000_000));
    }
    const workId = encodeURIComponent(`https://doi.org/${doi}`);
    return jsonResponse(await upstreamJson(`https://api.openalex.org/works/${workId}`, 4_000_000));
  }

  function validateSearchRequest(url, maxAllowed) {
    const term = url.searchParams.get("term") || "";
    const startText = url.searchParams.get("retstart") || "0";
    const sizeText = url.searchParams.get("retmax") || "100";
    if (!term.trim() || term.length > 600 || !/^\d{1,4}$/.test(startText) ||
        !/^\d{1,3}$/.test(sizeText)) throw new ApiError(400, "Ungültige Suchanfrage oder Trefferbegrenzung.");
    const start = Number(startText);
    const size = Number(sizeText);
    if (start > 999 || size < 1 || size > maxAllowed || start % size !== 0) {
      throw new ApiError(400, "Ungültiger Trefferbereich.");
    }
    return { term: term.trim(), start, size };
  }

  function normalizeEuropeResult(entry) {
    const authors = entry.authorList?.author || [];
    const names = authors.map(item => item.fullName ||
      [item.lastName, item.firstName].filter(Boolean).join(", ")).filter(Boolean);
    const abstract = String(entry.abstractText || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const source = String(entry.source || "MED");
    const sourceId = String(entry.id || entry.pmid || entry.pmcid || "");
    return { id: source + ":" + sourceId, source, sourceId, pmid: String(entry.pmid || ""),
      pmcid: String(entry.pmcid || ""), doi: entry.doi || "", title: entry.title || "",
      authors: names.join("; ") || entry.authorString || "", year: entry.pubYear || "",
      journal: entry.journalTitle || entry.journalInfo?.journal?.title || "",
      volume: entry.journalInfo?.volume || entry.volume || "", issue: entry.journalInfo?.issue || entry.issue || "",
      pages: entry.pageInfo || "", abstract, type: "Journal Article",
      keywords: entry.keywordList?.keyword || [],
      url: "https://europepmc.org/article/" + encodeURIComponent(source) + "/" + encodeURIComponent(sourceId) };
  }

  function normalizeOpenAlex(work) {
    const id = String(work.id || "").split("/").pop();
    if (!/^W\d+$/.test(id)) throw new ApiError(502, "OpenAlex lieferte einen Datensatz ohne gültige Kennung.");
    const ids = work.ids || {};
    const authors = (work.authorships || []).map(item => item.author?.display_name).filter(Boolean);
    const inverted = work.abstract_inverted_index || {};
    const words = [];
    for (const [word, positions] of Object.entries(inverted)) {
      if (Array.isArray(positions)) for (const position of positions) {
        if (Number.isInteger(position) && position >= 0 && position < 30000) words[position] = word;
      }
    }
    const biblio = work.biblio || {};
    const doi = String(work.doi || ids.doi || "").replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    const pmid = String(ids.pmid || "").replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\//i, "").replace(/\/$/, "");
    const pmcid = String(ids.pmcid || "").replace(/^https?:\/\/www\.ncbi\.nlm\.nih\.gov\/pmc\/articles\//i, "").replace(/\/$/, "");
    return { id: "OA:" + id, source: "OpenAlex", sourceId: id, openalexId: id, doi, pmid, pmcid,
      title: work.display_name || work.title || "", authors: authors.join("; "),
      year: work.publication_year || "", journal: work.primary_location?.source?.display_name || "",
      volume: biblio.volume || "", issue: biblio.issue || "",
      pages: String(biblio.first_page || "") + (biblio.last_page ? "-" + biblio.last_page : ""),
      abstract: words.filter(Boolean).join(" ").slice(0, 30000), type: "Journal Article",
      keywords: (work.keywords || []).map(item => item.display_name).filter(Boolean),
      url: "https://openalex.org/" + id };
  }

  async function handleResearch(url) {
    const path = url.pathname;
    if (path === "/api/europepmc/search") {
      const { term, start, size } = validateSearchRequest(url, 100);
      const params = new URLSearchParams({ query: term, format: "json", resultType: "core",
        pageSize: String(size) });
      const cursor = url.searchParams.get("cursorMark");
      if (cursor !== null) {
        if (cursor.length > 500 || !/^[A-Za-z0-9_+/*=-]+$/.test(cursor)) throw new ApiError(400, "Ungültiger Europe PMC-Cursor.");
        params.set("cursorMark", cursor);
      } else params.set("page", String(start / size + 1));
      const data = await upstreamJson("https://www.ebi.ac.uk/europepmc/webservices/rest/search?" + params);
      if (!Array.isArray(data.resultList?.result) || !Number.isFinite(Number(data.hitCount))) {
        throw new ApiError(502, "Europe PMC lieferte eine unvollständige Antwort.");
      }
      return jsonResponse({ total: Number(data.hitCount), retstart: start,
        results: data.resultList.result.map(normalizeEuropeResult), source: "Europe PMC",
        nextCursorMark: data.nextCursorMark || "" });
    }
    if (path === "/api/openalex/search") {
      const { term, start, size } = validateSearchRequest(url, 100);
      const params = new URLSearchParams({ search: term, per_page: String(size), page: String(start / size + 1) });
      const data = await upstreamJson("https://api.openalex.org/works?" + params);
      if (!Array.isArray(data.results) || !Number.isFinite(Number(data.meta?.count))) {
        throw new ApiError(502, "OpenAlex lieferte eine unvollständige Antwort.");
      }
      return jsonResponse({ total: Number(data.meta.count), retstart: start,
        results: data.results.map(normalizeOpenAlex), source: "OpenAlex" });
    }
    if (path === "/api/pubmed/search") {
      const { term, start, size } = validateSearchRequest(url, 100);
      const searchParams = new URLSearchParams({ db: "pubmed", term, retmode: "json",
        retmax: String(size), retstart: String(start), tool: "DIERS_RefHub" });
      const search = await upstreamJson("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?" + searchParams);
      const result = search.esearchresult;
      if (!result || !Array.isArray(result.idlist) || !Number.isFinite(Number(result.count))) {
        throw new ApiError(502, "PubMed lieferte eine unvollständige Suchantwort.");
      }
      let records = [];
      if (result.idlist.length) {
        const params = new URLSearchParams({ db: "pubmed", id: result.idlist.join(","),
          retmode: "xml", rettype: "abstract", tool: "DIERS_RefHub" });
        const xmlText = await upstreamText(
          "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?" + params,
          5_000_000, "application/xml");
        const xml = new DOMParser().parseFromString(xmlText, "application/xml");
        if (xml.querySelector("parsererror")) throw new ApiError(502, "PubMed lieferte ungültiges XML.");
        const text = (node, selector) => node.querySelector(selector)?.textContent?.trim() || "";
        records = Array.from(xml.querySelectorAll("PubmedArticle")).map(article => {
          const medline = article.querySelector("MedlineCitation");
          const pubmedId = text(medline, "PMID");
          const articleNode = medline?.querySelector("Article");
          const authors = Array.from(articleNode?.querySelectorAll("AuthorList > Author") || []).map(author =>
            text(author, "CollectiveName") || [text(author, "LastName"), text(author, "ForeName")].filter(Boolean).join(", ")).filter(Boolean);
          const dateText = text(articleNode, "JournalIssue PubDate Year") ||
            text(articleNode, "JournalIssue PubDate MedlineDate").match(/\d{4}/)?.[0] || "";
          const abstracts = Array.from(articleNode?.querySelectorAll("Abstract AbstractText") || [])
            .map(item => item.textContent.trim()).filter(Boolean);
          const doiNode = Array.from(article.querySelectorAll("ArticleId")).find(item =>
            item.getAttribute("IdType")?.toLowerCase() === "doi");
          const doi = doiNode?.textContent?.trim() || "";
          const pubTypes = Array.from(articleNode?.querySelectorAll("PublicationType") || [])
            .map(item => item.textContent.toLowerCase());
          return { id: "PMID:" + pubmedId, source: "PubMed", sourceId: pubmedId, pmid: pubmedId,
            pmcid: "", doi, title: text(articleNode, "ArticleTitle"), authors: authors.join("; "),
            year: dateText, journal: text(articleNode, "Journal Title"),
            volume: text(articleNode, "JournalIssue Volume"), issue: text(articleNode, "JournalIssue Issue"),
            pages: text(articleNode, "Pagination"), abstract: abstracts.join(" "),
            type: pubTypes.some(item => item.includes("review")) ? "Review" : "Journal Article",
            keywords: Array.from(medline?.querySelectorAll("Keyword") || []).map(item => item.textContent.trim()).filter(Boolean),
            url: "https://pubmed.ncbi.nlm.nih.gov/" + pubmedId + "/" };
        });
      }
      return jsonResponse({ total: Number(result.count), retstart: start, results: records, source: "PubMed" });
    }
    return errorResponse(404, "Unbekannter Recherche-Endpunkt.");
  }

  async function handleFulltextDiscovery(url) {
    const rawDoi = (url.searchParams.get("doi") || "").trim();
    const doi = rawDoi.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:)/i, "");
    if (!/^10\.\d{4,9}\/[^\s<>]{1,250}$/i.test(doi)) {
      return errorResponse(400, "Eine gültig formatierte DOI ist für die Volltextsuche erforderlich.");
    }
    const candidates = [];
    const warnings = [];
    const seen = new Set();
    const add = (kind, address, source, version, license) => {
      try {
        const parsed = new URL(address);
        const host = parsed.hostname.toLowerCase();
        if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
            host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
            host.endsWith(".internal") || host.endsWith(".test") ||
            /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || /^\[.*\]$/.test(host) ||
            seen.has(parsed.href)) return;
        seen.add(parsed.href);
        candidates.push({ kind, url: parsed.href, source: String(source || "").slice(0, 160),
          version: String(version || "unbekannt").slice(0, 100),
          license: String(license || "").slice(0, 160), verified: false });
      } catch { return; }
    };
    let openAlexFound = false;
    try {
      const id = "https://doi.org/" + doi;
      const data = await upstreamJson("https://api.openalex.org/works/" + encodeURIComponent(id), 4_000_000);
      if (!Array.isArray(data.locations)) throw new ApiError(502, "OpenAlex lieferte keine Fundstellenliste.");
      openAlexFound = true;
      for (const location of [data.best_oa_location, ...data.locations]) {
        if (!location || location.is_oa !== true) continue;
        const source = location.source?.display_name || "OpenAlex";
        add("pdf", location.pdf_url, source, location.version, location.license);
        add("landing", location.landing_page_url, source, location.version, location.license);
      }
    } catch (error) { warnings.push("OpenAlex: " + error.message.slice(0, 180)); }
    try {
      const data = await upstreamJson("https://api.crossref.org/works/" + encodeURIComponent(doi), 3_000_000);
      const message = data.message;
      if (!message || typeof message !== "object") throw new ApiError(502, "Crossref-Antwort ist unvollständig.");
      add("landing", message.URL, "Crossref / Verlag", "", "Zugriff nicht geprüft");
      for (const link of message.link || []) {
        const address = link.URL || "";
        const kind = String(link["content-type"] || "").toLowerCase().includes("pdf") ||
          address.toLowerCase().split("?")[0].endsWith(".pdf") ? "pdf" : "landing";
        add(kind, address, "Crossref / Verlag", "", "Zugriff nicht geprüft");
      }
    } catch (error) { warnings.push("Crossref: " + error.message.slice(0, 180)); }
    add("landing", "https://doi.org/" + doi, "DOI / Verlagsseite", "", "");
    return jsonResponse({ doi, open_access: openAlexFound && candidates.some(item =>
      item.source !== "Crossref / Verlag" && item.source !== "DOI / Verlagsseite"),
      candidates: candidates.slice(0, 60), provider: "OpenAlex + Crossref-Metadaten", warnings });
  }

  async function handleApi(url, request) {
    const path = url.pathname;
    if (["/api/export/docx", "/api/export/pdf", "/api/word/templates"].includes(path)) {
      return nativeFetch(request);
    }
    if (path.startsWith("/api/crossref/")) return handleDoiMetadata(path, request, "crossref");
    if (path.startsWith("/api/openalex/")) return handleDoiMetadata(path, request, "openalex");
    if (path.startsWith("/api/library")) return handleLibrary(path, request);
    if (path.startsWith("/api/smart-groups")) return handleGroups(path, request, "smart");
    if (path.startsWith("/api/combination-groups")) return handleGroups(path, request, "combination");
    if (path.startsWith("/api/evaluation/")) return handleEvaluation(url, request);
    if (["/api/pubmed/search", "/api/europepmc/search", "/api/openalex/search"].includes(path)) {
      return handleResearch(url);
    }
    if (path === "/api/fulltext/discover" && request.method === "GET") return handleFulltextDiscovery(url);
    if (path === "/api/health" && request.method === "GET") {
      return jsonResponse({ ok: true, localFirst: true, storage: "IndexedDB", teamServer: "optional-same-origin" });
    }
    if (path.startsWith("/api/pdfs/")) return handlePdf(path, request);
    if (path === "/api/workspace") return handleWorkspace(url, request);
    if (path === "/api/storage/status" && request.method === "GET") {
      const snapshots = await getAll("snapshots");
      const latest = snapshots.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      return jsonResponse({ has_backup: Boolean(latest), latest: latest || null, versions: snapshots.length,
        storage: "IndexedDB" });
    }
    if (path === "/api/storage/snapshot" && request.method === "POST") {
      const body = await jsonBody(request);
      const current = await readLibrary();
      const snapshot = { id: newId(), createdAt: new Date().toISOString(), refs_count: current.refs.length,
        groups_count: current.groups.length, payload: { ...current, createdBy: body.createdBy || "DIERS RefHub PWA" } };
      await transaction(["snapshots"], "readwrite", tx => tx.objectStore("snapshots").put(snapshot));
      return jsonResponse(snapshot, 201);
    }
    if (path === "/api/storage/latest" && request.method === "GET") {
      const snapshots = await getAll("snapshots");
      const latest = snapshots.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      return latest ? jsonResponse(latest.payload) : errorResponse(404, "Keine lokale Sicherung vorhanden.");
    }
    return errorResponse(501, `Endpunkt ${path} ist in v0.10.0 noch nicht portiert; Daten wurden nicht übertragen.`);
  }

  async function apiFetch(input, init) {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url, window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) {
      return nativeFetch(input, init);
    }
    try {
      await ready;
      return await handleApi(url, request);
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 500;
      if (status === 409) {
        storageWarning = error.message;
        updateStatus();
      }
      return errorResponse(status, error.message || "Lokaler Vorgang fehlgeschlagen.");
    }
  }

  async function digestHex(bytes) {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
  }

  function fromBase64(encoded) {
    if (typeof encoded !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
      throw new Error("Sicherung enthält ungültige PDF-Daten.");
    }
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  }

  function toBase64(bytes) {
    let binary = "";
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
    }
    return btoa(binary);
  }

  async function exportBackup() {
    const current = await readLibrary();
    const clinical = await readClinicalState();
    const files = await getAll("attachments");
    const attachments = [];
    for (const file of files) {
      const bytes = new Uint8Array(await file.blob.arrayBuffer());
      attachments.push({ id: file.id, refId: file.refId, filename: file.filename,
        original_filename: file.original_filename, createdAt: file.createdAt,
        sha256: await digestHex(bytes), base64: toBase64(bytes) });
    }
    const preferences = Array.from(kv, ([key, value]) => ({ key, value }));
    const workspace = await getAll("workspace");
    const backup = { format: "diers-refhub-browser-backup", version: 1, exportedAt: new Date().toISOString(),
      library: current, preferences, workspace, attachments, clinical };
    const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
    if (blob.size > 512 * 1024 * 1024) throw new Error("Sicherung überschreitet 512 MiB; bitte kleinere Batches sichern.");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DIERS_RefHub_PWA_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return { bytes: blob.size, references: current.refs.length, attachments: attachments.length };
  }

  const zipCrcTable = new Uint32Array(256);
  for (let index = 0; index < zipCrcTable.length; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    zipCrcTable[index] = value >>> 0;
  }

  async function zipBlobCrc32(blob) {
    if (typeof blob.stream !== "function") {
      throw new Error("Dieser Browser unterstützt den PDF-ZIP-Export nicht.");
    }
    let crc = 0xffffffff;
    const reader = blob.stream().getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const byte of value) {
          crc = zipCrcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
        }
      }
    } finally {
      reader.releaseLock();
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function zipDateTime(date) {
    const year = Math.min(2107, Math.max(1980, date.getFullYear()));
    return {
      time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
      date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
    };
  }

  function zipSegment(value, fallback) {
    return String(value || "")
      .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, "_")
      .replace(/[. ]+$/g, "")
      .trim()
      .slice(0, 100) || fallback;
  }

  function storedZipBlob(entries) {
    if (entries.length > 0xffff) throw new Error("Zu viele PDF-Dateien für ein ZIP-Archiv.");
    const localParts = [];
    const directoryParts = [];
    let localOffset = 0;
    let directorySize = 0;
    const timestamp = zipDateTime(new Date());
    for (const entry of entries) {
      const name = new TextEncoder().encode(entry.name);
      const size = entry.blob.size;
      if (name.length > 0xffff || size > 0xffffffff || localOffset > 0xffffffff) {
        throw new Error("Das ZIP-Archiv überschreitet die unterstützte Dateigröße.");
      }
      const localHeader = new Uint8Array(30 + name.length);
      const localView = new DataView(localHeader.buffer);
      localView.setUint32(0, 0x04034b50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0x0800, true);
      localView.setUint16(8, 0, true);
      localView.setUint16(10, timestamp.time, true);
      localView.setUint16(12, timestamp.date, true);
      localView.setUint32(14, entry.crc32, true);
      localView.setUint32(18, size, true);
      localView.setUint32(22, size, true);
      localView.setUint16(26, name.length, true);
      localView.setUint16(28, 0, true);
      localHeader.set(name, 30);
      localParts.push(localHeader, entry.blob);

      const directoryHeader = new Uint8Array(46 + name.length);
      const directoryView = new DataView(directoryHeader.buffer);
      directoryView.setUint32(0, 0x02014b50, true);
      directoryView.setUint16(4, 20, true);
      directoryView.setUint16(6, 20, true);
      directoryView.setUint16(8, 0x0800, true);
      directoryView.setUint16(10, 0, true);
      directoryView.setUint16(12, timestamp.time, true);
      directoryView.setUint16(14, timestamp.date, true);
      directoryView.setUint32(16, entry.crc32, true);
      directoryView.setUint32(20, size, true);
      directoryView.setUint32(24, size, true);
      directoryView.setUint16(28, name.length, true);
      directoryView.setUint16(30, 0, true);
      directoryView.setUint16(32, 0, true);
      directoryView.setUint16(34, 0, true);
      directoryView.setUint16(36, 0, true);
      directoryView.setUint32(38, 0, true);
      directoryView.setUint32(42, localOffset, true);
      directoryHeader.set(name, 46);
      directoryParts.push(directoryHeader);
      localOffset += localHeader.length + size;
      directorySize += directoryHeader.length;
      if (localOffset > 0xffffffff || directorySize > 0xffffffff) {
        throw new Error("Das ZIP-Archiv überschreitet die unterstützte Gesamtgröße.");
      }
    }
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, entries.length, true);
    endView.setUint16(10, entries.length, true);
    endView.setUint32(12, directorySize, true);
    endView.setUint32(16, localOffset, true);
    endView.setUint16(20, 0, true);
    if (localOffset + directorySize + end.length > 0xffffffff) {
      throw new Error("Das ZIP-Archiv überschreitet die unterstützte Gesamtgröße.");
    }
    return new Blob([...localParts, ...directoryParts, end], { type: "application/zip" });
  }

  function uniqueZipPath(folder, filename, usedNames) {
    const raw = String(filename || "attachment.pdf").replace(/\\/g, "/").split("/").pop();
    const stem = zipSegment(raw.replace(/\.pdf$/i, ""), "attachment");
    let name = `${folder}/${stem}.pdf`;
    let suffix = 2;
    while (usedNames.has(name.toLocaleLowerCase("en-US"))) {
      name = `${folder}/${stem} (${suffix}).pdf`;
      suffix += 1;
    }
    usedNames.add(name.toLocaleLowerCase("en-US"));
    return name;
  }

  async function exportSelectedPdfs(referenceIds) {
    await ready;
    if (!Array.isArray(referenceIds)) throw new Error("Keine Referenzauswahl für den PDF-Export.");
    const ids = new Set(referenceIds.filter(id => typeof id === "string" && id.length > 0));
    if (!ids.size) throw new Error("Bitte mindestens eine Referenz markieren.");
    const current = await readLibrary();
    const selectedReferences = current.refs.filter(reference => ids.has(reference.id));
    if (!selectedReferences.length) throw new Error("Die markierten Referenzen sind nicht mehr verfügbar.");
    const selectedIds = new Set(selectedReferences.map(reference => reference.id));
    const attachments = (await getAll("attachments")).filter(file => selectedIds.has(file.refId));
    if (!attachments.length) throw new Error("Für die markierten Einträge sind keine PDFs hinterlegt.");

    const referencesById = new Map(selectedReferences.map(reference => [reference.id, reference]));
    const usedNames = new Set();
    const entries = [];
    const referencesWithPdfs = new Set();
    let totalBytes = 0;
    for (const attachment of attachments) {
      if (!(attachment.blob instanceof Blob) || attachment.blob.size < 8) {
        throw new Error(`PDF-Anhang ${attachment.filename || attachment.id} ist ungültig.`);
      }
      const prefix = new Uint8Array(await attachment.blob.slice(0, 5).arrayBuffer());
      if (new TextDecoder().decode(prefix) !== "%PDF-") {
        throw new Error(`PDF-Anhang ${attachment.filename || attachment.id} hat keine PDF-Signatur.`);
      }
      const reference = referencesById.get(attachment.refId);
      if (!reference) continue;
      const sequence = Number.isSafeInteger(Number(reference.sequence)) && Number(reference.sequence) > 0
        ? String(Number(reference.sequence)).padStart(4, "0") : zipSegment(reference.id, "reference");
      const folder = `${sequence}_${zipSegment(reference.title, "untitled")}`;
      entries.push({
        name: uniqueZipPath(folder, attachment.filename, usedNames),
        blob: attachment.blob,
        crc32: await zipBlobCrc32(attachment.blob)
      });
      referencesWithPdfs.add(reference.id);
      totalBytes += attachment.blob.size;
    }
    if (!entries.length) throw new Error("Für die markierten Einträge sind keine PDFs hinterlegt.");
    const archive = storedZipBlob(entries);
    const url = URL.createObjectURL(archive);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DIERS_RefHub_PDFs_${new Date().toISOString().slice(0, 10)}.zip`;
    link.hidden = true;
    document.body.appendChild(link);
    try {
      link.click();
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    } finally {
      link.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return {
      files: entries.length,
      references: selectedReferences.length,
      withoutPdfs: selectedReferences.length - referencesWithPdfs.size,
      bytes: totalBytes
    };
  }

  async function importBackup(file) {
    if (!(file instanceof File) || file.size < 2 || file.size > 512 * 1024 * 1024) {
      throw new Error("Sicherungsdatei fehlt oder überschreitet 512 MiB.");
    }
    let bundle;
    try { bundle = JSON.parse(await file.text()); }
    catch { throw new Error("Sicherungsdatei ist kein gültiges JSON."); }
    if (!["diers-refhub-migration-bundle", "diers-refhub-browser-backup"].includes(bundle.format) ||
        bundle.version !== 1 || !Array.isArray(bundle.attachments)) {
      throw new Error("Unbekanntes Sicherungsformat.");
    }
    const importedLibrary = validateLibrary(bundle.library);
    const importedClinical = bundle.clinical === undefined
      ? clinicalFromLegacyTables(bundle.library.legacyTables) : validateClinicalState(bundle.clinical);
    const existingRefs = new Set(importedLibrary.refs.map(ref => ref.id));
    const attachments = [];
    let totalBytes = 0;
    for (const item of bundle.attachments) {
      if (!item || typeof item.id !== "string" || !/^[a-f0-9]{32}$/.test(item.id) ||
          !existingRefs.has(item.refId) || typeof item.filename !== "string") {
        throw new Error("Sicherung enthält eine ungültige oder nicht zugeordnete PDF-Datei.");
      }
      const bytes = fromBase64(item.base64);
      totalBytes += bytes.byteLength;
      if (bytes.byteLength < 8 || new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
        throw new Error(`Anhang ${item.filename} ist keine gültige PDF-Datei.`);
      }
      if (await digestHex(bytes) !== item.sha256) throw new Error(`Prüfsumme stimmt für ${item.filename} nicht.`);
      attachments.push({ id: item.id, refId: item.refId, filename: item.filename,
        original_filename: item.original_filename || "", createdAt: item.createdAt || new Date().toISOString(),
        blob: new Blob([bytes], { type: "application/pdf" }) });
    }
    if (navigator.storage && navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate();
      if (estimate.quota && estimate.usage + file.size > estimate.quota) {
        throw new Error("Nicht genügend Browser-Speicher für diese Sicherung.");
      }
    }
    const stores = ["state", "attachments", "kv", "workspace"];
    await new Promise((resolve, reject) => {
      const tx = database.transaction(stores, "readwrite");
      const stateStore = tx.objectStore("state");
      const priorRequest = stateStore.get("library");
      priorRequest.onsuccess = () => {
        const priorRevision = priorRequest.result?.value?.revision || 0;
        importedLibrary.revision = Math.max(importedLibrary.revision, priorRevision) + 1;
        stateStore.put({ key: "library", value: importedLibrary });
        if (importedClinical) stateStore.put({ key: "clinical", value: importedClinical });
        const attachmentStore = tx.objectStore("attachments");
        attachmentStore.clear();
        for (const attachment of attachments) attachmentStore.put(attachment);
        const preferenceStore = tx.objectStore("kv");
        preferenceStore.clear();
        for (const entry of bundle.preferences || []) {
          if (typeof entry.key === "string" && typeof entry.value === "string") preferenceStore.put(entry);
        }
        const workspaceStore = tx.objectStore("workspace");
        workspaceStore.clear();
        for (const item of bundle.workspace || []) {
          if (typeof item.kind === "string" && Array.isArray(item.items)) workspaceStore.put(item);
        }
      };
      priorRequest.onerror = () => tx.abort();
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error("Import-Transaktion wurde abgebrochen."));
      tx.onerror = () => reject(tx.error || new Error("Import-Transaktion fehlgeschlagen."));
    });
    library = importedLibrary;
    window.RefHubPwa.revision = importedLibrary.revision;
    if (libraryChannel) libraryChannel.postMessage({ type: "library-updated", revision: importedLibrary.revision });
    kv.clear();
    for (const entry of bundle.preferences || []) {
      if (typeof entry.key === "string" && typeof entry.value === "string") kv.set(entry.key, entry.value);
    }
    return { references: importedLibrary.refs.length, attachments: attachments.length, bytes: totalBytes };
  }

  function updateStatus() {
    const root = document.getElementById("rh-pwa-controls");
    if (!root) return;
    const status = root.querySelector("#rh-pwa-status");
    if (status) {
      status.textContent = storageWarning || (navigator.onLine ? "Privat · Browser" : "Offline · Privat");
      status.title = storageWarning || "Private Daten verbleiben lokal in diesem Browser.";
      status.classList.toggle("warning", Boolean(storageWarning));
    }
  }

  function installControls() {
    const root = document.getElementById("rh-pwa-controls");
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "true";
    root.innerHTML = '<span id="rh-pwa-status" role="status">Privat · Browser</span>' +
      '<button class="btn" type="button" id="rh-pwa-export">Sicherung</button>' +
      '<button class="btn" type="button" id="rh-pwa-import-button">Import</button>' +
      '<input id="rh-pwa-import" type="file" accept=".json,application/json">';
    root.querySelector("#rh-pwa-export").addEventListener("click", async () => {
      try {
        const result = await exportBackup();
        if (typeof window.notify === "function") window.notify(`Lokale Sicherung erstellt: ${result.references} Referenzen, ${result.attachments} PDFs.`);
      } catch (error) {
        storageWarning = error.message;
        updateStatus();
        if (typeof window.notify === "function") window.notify(error.message);
      }
    });
    const input = root.querySelector("#rh-pwa-import");
    root.querySelector("#rh-pwa-import-button").addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) return;
      if (!window.confirm("Diese Datei ersetzt die aktuelle lokale Bibliothek, PDFs und Arbeitsbereichsdaten. Vorher eine Sicherung erstellen. Fortfahren?")) {
        input.value = "";
        return;
      }
      try {
        const result = await importBackup(file);
        window.alert(`Import abgeschlossen: ${result.references} Referenzen und ${result.attachments} PDFs. RefHub wird neu geladen.`);
        window.location.reload();
      } catch (error) {
        window.alert("Import abgebrochen; vorhandene Daten wurden nicht geändert.\n" + error.message);
      } finally {
        input.value = "";
      }
    });
    updateStatus();
  }

  const ready = openDatabase().then(migrateBrowserKeys).then(() => {
    installStorageFacade();
    return readLibrary();
  }).then(async () => {
    if (navigator.storage && navigator.storage.persist) {
      try {
        const persisted = await navigator.storage.persist();
        if (!persisted) storageWarning = "Browser kann Daten bei Speicherknappheit entfernen; regelmäßige Sicherungen empfohlen.";
      } catch (error) {
        storageWarning = "Dauerhafte Speicherreservierung nicht verfügbar: " + error.message;
      }
    }
    return true;
  });

  window.fetch = apiFetch;
  window.RefHubPwa = {
    ready,
    exportBackup,
    exportSelectedPdfs,
    importBackup,
    getLibrary: readLibrary,
    renderTeamView,
    setSelectedPrivateReference,
    loadLegacy: async paths => {
      try {
        await ready;
        for (const path of paths) {
          await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = path;
            script.onload = resolve;
            script.onerror = () => reject(new Error("Oberflächenmodul konnte nicht geladen werden: " + path));
            document.body.appendChild(script);
          });
        }
        installControls();
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.register("service-worker.js").catch(error => {
            storageWarning = "Offline-App-Shell konnte nicht aktiviert werden: " + error.message;
            updateStatus();
          });
        }
        window.addEventListener("online", updateStatus);
        window.addEventListener("offline", updateStatus);
      } catch (error) {
        const panel = document.createElement("div");
        panel.setAttribute("role", "alert");
        panel.style.cssText = "margin:24px;padding:20px;border:2px solid #b00020;background:#fff;color:#222";
        panel.textContent = "DIERS RefHub konnte lokale Browserdaten nicht sicher öffnen. " + error.message;
        document.body.appendChild(panel);
      }
    }
  };
})();

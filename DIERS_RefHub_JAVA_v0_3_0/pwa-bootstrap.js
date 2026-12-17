(() => {
  "use strict";

  const DB_NAME = "diers-refhub-java";
  const DB_VERSION = 1;
  const nativeFetch = window.fetch.bind(window);
  const nativeStorage = window.localStorage;
  const kv = new Map();
  const libraryChannel = typeof BroadcastChannel === "function"
    ? new BroadcastChannel("diers-refhub-library") : null;
  let database;
  let library;
  let storageWarning = "";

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

  async function handleApi(url, request) {
    const path = url.pathname;
    if (path.startsWith("/api/library")) return handleLibrary(path, request);
    if (path.startsWith("/api/smart-groups")) return handleGroups(path, request, "smart");
    if (path.startsWith("/api/combination-groups")) return handleGroups(path, request, "combination");
    if (path === "/api/health" && request.method === "GET") {
      return jsonResponse({ ok: true, localFirst: true, storage: "IndexedDB", teamServer: "not-connected" });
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
    return errorResponse(501, `Endpunkt ${path} ist in v0.3.0 noch nicht portiert; Daten wurden nicht übertragen.`);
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
      library: current, preferences, workspace, attachments };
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
    importBackup,
    getLibrary: readLibrary,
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

(() => {
  "use strict";

  async function commitImportedRecords(records, source) {
    if (!rhDbReady || rhDbError) throw new Error(rhDbError || "IndexedDB ist nicht bereit.");
    if (!Array.isArray(records)) throw new Error("Importdaten sind ungültig.");
    if (rhDbInFlight) throw new Error("Bitte den laufenden Speichervorgang abwarten und erneut versuchen.");
    if (rhDbPending) {
      clearTimeout(rhDbTimer);
      await rhCommitDb();
      if (rhDbError || rhDbPending || rhDbInFlight) {
        throw new Error(rhDbError || "Bibliothek konnte vor dem Import nicht gespeichert werden.");
      }
    }

    const baseRevision = window.RefHubPwa.revision;
    if (!Number.isSafeInteger(baseRevision) || baseRevision < 0) {
      throw new Error("Bibliotheksrevision ist ungültig. Bitte RefHub neu laden.");
    }

    const imported = [];
    let duplicates = 0;
    let review = 0;
    let nextSequence = Math.max(1, Number(localStorage.getItem("refhub_seq_next_v1")) || 1,
      ...refs.map(record => (Number(record.sequence) || 0) + 1));

    for (const item of records) {
      const identity = rhScholarIdentity(item, [...refs, ...imported]);
      if (identity.status === "duplicate") {
        duplicates += 1;
        continue;
      }
      if (identity.status === "review") {
        review += 1;
        continue;
      }
      const metadataSources = Array.isArray(item.metadataSources)
        ? item.metadataSources.filter(value => typeof value === "string")
        : [];
      imported.push(rhNormalizeRecord({
        ...item,
        id: rhId(),
        sequence: nextSequence,
        group: [],
        pdf: false,
        shared: false,
        metadataSources: [...new Set([source, ...metadataSources])],
        metadataRetrievedAt: item.metadataRetrievedAt || new Date().toISOString()
      }));
      nextSequence += 1;
    }

    if (!imported.length) return { added: 0, duplicates, review, lastId: "" };

    const nextRefs = [...refs, ...imported];
    const response = await fetch("/api/library/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refs: nextRefs, nextSequence, baseRevision })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
    if (!result.saved || result.revision !== baseRevision + 1) {
      throw new Error("Import wurde nicht mit der erwarteten Bibliotheksrevision bestätigt.");
    }

    refs = nextRefs;
    localStorage.setItem("refhub_refs_v1", JSON.stringify(refs));
    localStorage.setItem("refhub_seq_next_v1", String(nextSequence));
    rhDbError = "";
    rhDbPending = false;
    rhStorageIndicator();
    return { added: imported.length, duplicates, review, lastId: imported.at(-1).id };
  }

  function finishImport(result) {
    if (result.added) {
      selected = result.lastId;
      checked.clear();
      query = "";
      nav("library");
      rhFocusLibraryEntry(result.lastId);
    }
    notify(`${result.added} importiert · ${result.duplicates} Dubletten übersprungen · ${result.review} zur Prüfung zurückgestellt.`);
  }

  function showImportError(elementId, error) {
    const target = document.getElementById(elementId);
    if (target) {
      const message = document.createElement("p");
      message.className = "rh-import-save-error";
      message.setAttribute("role", "alert");
      message.textContent = "Import nicht gespeichert: " + error.message;
      target.appendChild(message);
    }
    notify("Import nicht gespeichert: " + error.message);
  }

  window.rhPwaCommitImportedRecords = commitImportedRecords;

  window.rhExchangeCommit = async function () {
    try {
      const result = await commitImportedRecords(rhExchangePending, "Bibliografische Importdatei");
      rhExchangePending = [];
      closeModal();
      finishImport(result);
    } catch (error) {
      showImportError("rh-ex-preview", error);
    }
  };

  window.rhCslCommit = async function () {
    try {
      const result = await commitImportedRecords(rhExchangePending, "CSL-JSON");
      rhExchangePending = [];
      closeModal();
      finishImport(result);
    } catch (error) {
      showImportError("rh-csl-preview", error);
    }
  };

  window.rhScholarCommit = async function () {
    if (rhScholarEnrichBusy) {
      notify("Metadatenprüfung läuft noch.");
      return;
    }
    try {
      const result = await commitImportedRecords(rhScholarPending, "BibTeX-Import");
      rhScholarPending = [];
      if (document.getElementById("rhScholarBib")?.closest(".modalbg")) closeModal();
      finishImport(result);
    } catch (error) {
      showImportError("rhScholarPreview", error);
    }
  };
})();

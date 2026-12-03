const investigationStatuses = new Set(["open", "investigating", "resolved"]);

export function applyInvestigationState(records, savedState) {
  return records.map((record) => {
    const saved = savedState?.[record._id];
    if (!saved || !investigationStatuses.has(saved.status)) return { ...record, investigation: null };
    const notes = Array.isArray(saved.notes)
      ? saved.notes.filter((note) => note && typeof note.text === "string" && note.text.length <= 1000)
      : [];
    return {
      ...record,
      investigation: {
        status: saved.status,
        resolvedAt: typeof saved.resolvedAt === "string" ? saved.resolvedAt : null,
        archivedAt: saved.status === "resolved" && typeof saved.archivedAt === "string" ? saved.archivedAt : null,
        notes
      }
    };
  });
}

export function updateInvestigationState(savedState, transactionId, status, note, now = new Date()) {
  if (typeof transactionId !== "string" || !transactionId || !investigationStatuses.has(status)) {
    throw new TypeError("A transaction ID and valid investigation status are required.");
  }
  if (typeof note !== "string" || note.trim().length > 1000) {
    throw new TypeError("Investigation notes must be 1,000 characters or fewer.");
  }
  const saved = savedState?.[transactionId];
  const previous = {
    status: saved?.status || "open",
    resolvedAt: saved?.resolvedAt || null,
    notes: Array.isArray(saved?.notes)
      ? saved.notes.filter((item) => item && typeof item.text === "string" && item.text.length <= 1000).slice(-99)
      : []
  };
  const timestamp = now.toISOString();
  const notes = note.trim() ? [...previous.notes, { text: note.trim(), createdAt: timestamp }] : previous.notes;
  return {
    ...savedState,
    [transactionId]: {
      status,
      resolvedAt: status === "resolved" ? timestamp : null,
      archivedAt: status === "resolved" ? saved?.archivedAt || null : null,
      notes
    }
  };
}

export function archiveInvestigationState(savedState, transactionId, now = new Date()) {
  const saved = savedState?.[transactionId];
  if (typeof transactionId !== "string" || !transactionId || saved?.status !== "resolved") {
    throw new TypeError("Only resolved investigations can be archived.");
  }
  return {
    ...savedState,
    [transactionId]: {
      ...saved,
      archivedAt: now.toISOString()
    }
  };
}

export function reopenInvestigationState(savedState, transactionId, now = new Date()) {
  const saved = savedState?.[transactionId];
  if (typeof transactionId !== "string" || !transactionId || !saved?.archivedAt) {
    throw new TypeError("An archived investigation is required to reopen it.");
  }
  return updateInvestigationState(savedState, transactionId, "open", "", now);
}

export function resetDemoStorage(localStore, sessionStore) {
  localStore.removeItem("webmorph-layout-preferences");
  localStore.removeItem("webmorph-task-trials");
  localStore.removeItem("webmorph-task-comparison-trials-v2");
  localStore.removeItem("webmorph-theme-preference");
  sessionStore.removeItem("webmorph-investigations");
}

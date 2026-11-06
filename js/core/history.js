// Undo and redo. A step is a shallow snapshot of the document: layer settings plus references to layer canvases,
// which are never drawn on once replaced (see PE.writable), so a snapshot costs almost nothing until pixels change.
(function () {
  const PE = window.PE;
  const LIMIT = 50;

  function snapshot(label) {
    const d = PE.doc;
    return {
      label,
      width: d.width, height: d.height, activeId: d.activeId,
      selection: d.selection ? { ...d.selection } : null,
      layers: d.layers.map((l) => ({ ...l })),
    };
  }

  function restore(state) {
    const d = PE.doc;
    d.width = state.width;
    d.height = state.height;
    d.activeId = state.activeId;
    d.selection = state.selection ? { ...state.selection } : null;
    d.layers = state.layers.map((l) => ({ ...l }));
  }

  PE.history = {
    undoStack: [],
    redoStack: [],
    reset() { this.undoStack = []; this.redoStack = []; },
    /// Call before changing the document. `label` names the step in the History panel.
    push(label) {
      if (!PE.doc) return;
      this.undoStack.push(snapshot(label));
      if (this.undoStack.length > LIMIT) this.undoStack.shift();
      this.redoStack = [];
    },
    undo() {
      const step = this.undoStack.pop();
      if (!step) return false;
      this.redoStack.push(snapshot(step.label));
      restore(step);
      PE.preview = null;
      if (PE.adjustment && PE.adjustPreview) PE.adjustPreview();
      PE.changed('history');
      return true;
    },
    redo() {
      const step = this.redoStack.pop();
      if (!step) return false;
      this.undoStack.push(snapshot(step.label));
      restore(step);
      PE.preview = null;
      if (PE.adjustment && PE.adjustPreview) PE.adjustPreview();
      PE.changed('history');
      return true;
    },
    /// Undoes until `count` steps remain.
    goTo(count) {
      while (this.undoStack.length > count && this.undo()) {}
      while (this.undoStack.length < count && this.redo()) {}
    },
  };
})();

import { useCallback, useMemo, useState } from 'react';
import { ICharacterDocument, parseCharacter, serializeCharacter } from './characterDocument';
import { getInitialVisibleKeys } from './characterOperations';

const HISTORY_LIMIT = 100;

export type LayerEdit = 'move' | 'resize' | 'rotate' | 'replace';

export interface IHistoryStep {
  action: LayerEdit | 'open' | 'canvas' | 'add' | 'remove' | 'rename' | 'reorder'
    | 'lock' | 'unlock' | 'show' | 'hide' | 'showAll' | 'hideAll'
    | 'addPreset' | 'renamePreset' | 'editPreset' | 'removePreset';
  target?: string;
}

interface IEditorState {
  doc: ICharacterDocument;
  selectedLayerKey: string | null;
  selectedPresetKey: string | null;
  visibleKeys: Set<string>;
  lockedKeys: Set<string>;
  step: IHistoryStep;
}

interface IHistory {
  entries: IEditorState[];
  index: number;
  draft: IEditorState | null;
  text: string;
}

function createHistory(initialText: string): IHistory {
  const doc = parseCharacter(initialText);
  const current: IEditorState = {
    doc,
    selectedLayerKey: doc.layers[0]?.key ?? null,
    selectedPresetKey: Object.keys(doc.presets ?? {})[0] ?? null,
    visibleKeys: getInitialVisibleKeys(doc),
    lockedKeys: new Set(),
    step: { action: 'open' },
  };
  return { entries: [current], index: 0, draft: null, text: serializeCharacter(doc) };
}

function commit(history: IHistory, current: IEditorState): IHistory {
  const previous = history.entries[history.index];
  const text = previous.doc === current.doc ? history.text : serializeCharacter(current.doc);
  // 点击选层或拖回原位时保留重做记录。
  if (text === history.text && previous.visibleKeys === current.visibleKeys && previous.lockedKeys === current.lockedKeys) {
    return history;
  }
  const entries = history.entries.slice(Math.max(0, history.index + 1 - HISTORY_LIMIT), history.index + 1);
  entries.push(current);
  return { entries, index: entries.length - 1, draft: null, text };
}

function jumpTo(history: IHistory, index: number): IHistory {
  if (history.draft || index === history.index || !history.entries[index]) return history;
  return { ...history, index, text: serializeCharacter(history.entries[index].doc) };
}

type Edit = (state: IEditorState) => (Partial<IEditorState> & { step: IHistoryStep }) | null;

/** 图层、预设和临时状态一起回退，只有文档内容参与保存。 */
export function useCharacterHistory(initialText: string) {
  const [history, setHistory] = useState(() => createHistory(initialText));
  const { entries, index, draft } = history;
  const steps = useMemo(() => entries.map((entry) => entry.step), [entries]);

  function edit(change: Edit) {
    setHistory((prev) => {
      const state = prev.draft ?? prev.entries[prev.index];
      const patch = change(state);
      if (!patch) return prev;
      const next = { ...state, ...patch };
      return prev.draft ? { ...prev, draft: next } : commit(prev, next);
    });
  }

  function select(patch: Partial<Pick<IEditorState, 'selectedLayerKey' | 'selectedPresetKey' | 'visibleKeys'>>) {
    setHistory((prev) => {
      const entries = [...prev.entries];
      entries[prev.index] = { ...entries[prev.index], ...patch };
      return { ...prev, entries };
    });
  }

  // 拖动时只更新预览，松手后再序列化并记录一步。
  function beginDrag() {
    setHistory((prev) => ({ ...prev, draft: prev.entries[prev.index] }));
  }

  function endDrag() {
    setHistory((prev) => prev.draft ? commit({ ...prev, draft: null }, prev.draft) : prev);
  }

  const undo = useCallback(() => setHistory((prev) => jumpTo(prev, prev.index - 1)), []);
  const redo = useCallback(() => setHistory((prev) => jumpTo(prev, prev.index + 1)), []);
  const goToStep = useCallback((index: number) => setHistory((prev) => jumpTo(prev, index)), []);

  return {
    ...(draft ?? entries[index]),
    text: history.text,
    edit,
    select,
    beginDrag,
    endDrag,
    undo: index > 0 && !draft ? undo : undefined,
    redo: index < entries.length - 1 && !draft ? redo : undefined,
    history: { steps, index, goToStep },
  };
}

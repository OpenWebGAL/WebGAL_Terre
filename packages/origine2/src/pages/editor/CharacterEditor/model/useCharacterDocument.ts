import { useEffect, useMemo, useRef } from 'react';
import debounce from 'lodash/debounce';
import { api } from '@/api';
import { useJsonFileText } from '@/pages/editor/ResourceDisplay/JsonResourceDisplay/JsonResourceDisplay';
import { deriveLayerKey, derivePresetKey, ICharacterCanvas, ICharacterComponent } from './characterDocument';
import {
  addLayerToDoc,
  deleteSetKey,
  removeLayerFromDoc,
  removePresetFromDoc,
  renameLayerInDoc,
  renamePresetInDoc,
  reorderLayersInDoc,
  replaceSetKey,
  setPresetFromVisibleInDoc,
  togglePresetLayerInDoc,
  toggleSetKey,
  updateLayerInDoc,
} from './characterOperations';
import { LayerEdit, useCharacterHistory } from './useCharacterHistory';

export type UpdateLayer = (
  key: string,
  action: LayerEdit,
  updater: (comp: ICharacterComponent) => ICharacterComponent,
) => void;

const SAVE_DELAY = 300;

function useCharacterSave(url: string, initialText: string, text: string) {
  const { mutate } = useJsonFileText(url);
  // 新建空 figure.json 时立即触发一次保存
  const lastTextRef = useRef(initialText.trim() === '' ? '' : text);
  const mutateRef = useRef(mutate);
  mutateRef.current = mutate;

  const debouncedSave = useMemo(
    () =>
      debounce((nextText: string) => {
        // 切回脚本编辑器时立即同步 SWR 缓存，避免等待写盘 HTTP 往返导致旧 JSON 闪烁
        mutateRef.current(nextText, { revalidate: false });
        api.manageGameControllerEditTextFile({ textFile: nextText, path: url });
      }, SAVE_DELAY),
    [url],
  );

  useEffect(() => {
    if (text === lastTextRef.current) return;
    lastTextRef.current = text;
    debouncedSave(text);
  }, [text, debouncedSave]);

  useEffect(() => () => {
    debouncedSave.flush();
  }, [debouncedSave]);
}

export function useCharacterDocument(url: string, initialText: string) {
  const { edit, select, text, ...state } = useCharacterHistory(initialText);
  useCharacterSave(url, initialText, text);

  function setCanvasSize(canvas: ICharacterCanvas) {
    edit(({ doc }) => ({
      doc: { ...doc, canvas },
      step: { action: 'canvas', target: `${canvas.width} × ${canvas.height}` },
    }));
  }

  function addLayer(src: string) {
    edit(({ doc, visibleKeys }) => {
      const key = deriveLayerKey(src, doc.layers);
      return {
        doc: addLayerToDoc(doc, key, src),
        step: { action: 'add', target: key },
        visibleKeys: new Set(visibleKeys).add(key),
        selectedLayerKey: key,
        selectedPresetKey: null,
      };
    });
  }

  const updateLayer: UpdateLayer = (key, action, updater) => {
    edit(({ doc, lockedKeys }) => lockedKeys.has(key) ? null : {
      doc: updateLayerInDoc(doc, key, updater),
      step: { action, target: key },
    });
  };

  function renameLayer(oldKey: string, rawNewKey: string): boolean {
    const nextKey = rawNewKey.trim();
    if (!nextKey || state.lockedKeys.has(oldKey) || state.doc.layers.some((layer) => layer.key === nextKey)) return false;
    edit(({ doc, visibleKeys, selectedLayerKey }) => ({
      doc: renameLayerInDoc(doc, oldKey, nextKey),
      step: { action: 'rename', target: `${oldKey} → ${nextKey}` },
      visibleKeys: replaceSetKey(visibleKeys, oldKey, nextKey),
      selectedLayerKey: selectedLayerKey === oldKey ? nextKey : selectedLayerKey,
    }));
    return true;
  }

  function removeLayer(key: string) {
    edit(({ doc, lockedKeys, visibleKeys, selectedLayerKey }) => lockedKeys.has(key) ? null : {
      doc: removeLayerFromDoc(doc, key),
      step: { action: 'remove', target: key },
      visibleKeys: deleteSetKey(visibleKeys, key),
      selectedLayerKey: selectedLayerKey === key ? null : selectedLayerKey,
      selectedPresetKey: null,
    });
  }

  function reorderLayers(fromIndex: number, toIndex: number) {
    edit(({ doc, lockedKeys }) => {
      const layer = doc.layers[fromIndex];
      if (!layer || lockedKeys.has(layer.key)) return null;
      return {
        doc: reorderLayersInDoc(doc, fromIndex, toIndex),
        step: { action: 'reorder', target: layer.key },
        selectedPresetKey: null,
      };
    });
  }

  function toggleLayerLock(key: string) {
    edit(({ lockedKeys }) => ({
      lockedKeys: toggleSetKey(lockedKeys, key),
      step: { action: lockedKeys.has(key) ? 'unlock' : 'lock', target: key },
    }));
  }

  function toggleLayerVisible(key: string) {
    edit(({ visibleKeys }) => ({
      visibleKeys: toggleSetKey(visibleKeys, key),
      step: { action: visibleKeys.has(key) ? 'hide' : 'show', target: key },
      selectedPresetKey: null,
    }));
  }

  function toggleAllVisible() {
    edit(({ doc, visibleKeys }) => {
      if (!doc.layers.length) return null;
      const allVisible = doc.layers.every((layer) => visibleKeys.has(layer.key));
      return {
        visibleKeys: allVisible ? new Set<string>() : new Set(doc.layers.map((layer) => layer.key)),
        step: { action: allVisible ? 'hideAll' : 'showAll' },
        selectedPresetKey: null,
      };
    });
  }

  function selectPreset(selectedPresetKey: string) {
    select({ visibleKeys: new Set(state.doc.presets?.[selectedPresetKey]), selectedPresetKey });
  }

  function createPresetFromVisible() {
    edit(({ doc, visibleKeys }) => {
      const key = derivePresetKey(doc.presets ?? {});
      return {
        doc: setPresetFromVisibleInDoc(doc, key, visibleKeys),
        step: { action: 'addPreset', target: key },
        selectedPresetKey: key,
      };
    });
  }

  function renamePreset(oldKey: string, rawNewKey: string): boolean {
    const nextKey = rawNewKey.trim();
    if (!nextKey || Object.hasOwn(state.doc.presets ?? {}, nextKey)) return false;
    edit(({ doc, selectedPresetKey }) => ({
      doc: renamePresetInDoc(doc, oldKey, nextKey),
      step: { action: 'renamePreset', target: `${oldKey} → ${nextKey}` },
      selectedPresetKey: selectedPresetKey === oldKey ? nextKey : selectedPresetKey,
    }));
    return true;
  }

  function togglePresetLayer(presetKey: string, layerKey: string) {
    edit(({ doc, visibleKeys }) => ({
      doc: togglePresetLayerInDoc(doc, presetKey, layerKey),
      step: { action: 'editPreset', target: `${presetKey} · ${layerKey}` },
      visibleKeys: toggleSetKey(visibleKeys, layerKey),
    }));
  }

  function removePreset(presetKey: string) {
    edit(({ doc, selectedPresetKey }) => ({
      doc: removePresetFromDoc(doc, presetKey),
      step: { action: 'removePreset', target: presetKey },
      selectedPresetKey: selectedPresetKey === presetKey ? null : selectedPresetKey,
    }));
  }

  return {
    ...state,
    setSelectedLayerKey: (selectedLayerKey: string | null) => select({ selectedLayerKey }),
    setCanvasSize,
    addLayer,
    updateLayer,
    renameLayer,
    removeLayer,
    reorderLayers,
    toggleLayerLock,
    toggleLayerVisible,
    toggleAllVisible,
    selectPreset,
    createPresetFromVisible,
    renamePreset,
    togglePresetLayer,
    removePreset,
  };
}

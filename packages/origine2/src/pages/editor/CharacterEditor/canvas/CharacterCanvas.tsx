import { PointerEvent, useMemo, useRef, useState } from 'react';
import {
  buildFigureAssetUrl,
  ICharacterCanvas,
  ICharacterLayer,
  resolveComponentScale,
} from '../model/characterDocument';
import type { UpdateLayer } from '../model/useCharacterDocument';
import { CanvasToolbar } from './CanvasToolbar';
import { IPoint } from './gizmoTransform';
import { findHitLayer, inferCanvasSize, INaturalSize, resolveLayerMetrics } from './hitTestLayer';
import { LayerTransformGizmo } from './LayerTransformGizmo';
import { useCanvasViewport } from './useCanvasViewport';
import styles from './characterCanvas.module.scss';

interface ICharacterCanvasProps {
  charDirPath: string;
  canvas?: ICharacterCanvas;
  layers: ICharacterLayer[];
  visibleKeys: Set<string>;
  lockedKeys: Set<string>;
  onUndo?: () => void;
  onRedo?: () => void;
  onBeginDrag: () => void;
  onEndDrag: () => void;
  selectedLayerKey: string | null;
  naturalSizes: Record<string, INaturalSize>;
  onImageLoad: (url: string, size: INaturalSize) => void;
  onCanvasChange: (canvas: ICharacterCanvas) => void;
  onSelectLayer: (key: string | null) => void;
  onUpdateLayer: UpdateLayer;
}

const DRAG_THRESHOLD_PX = 3;

type DragState =
  | { kind: 'pan'; lastClientX: number; lastClientY: number }
  | { kind: 'layer'; layerKey: string; startClientX: number; startClientY: number; origin?: IPoint };

/**
 * 左侧交互画布：画布尺寸、缩放控制、透明像素穿透选层与拖拽定位
 */
export function CharacterCanvas(props: ICharacterCanvasProps) {
  const {
    charDirPath,
    canvas,
    layers,
    visibleKeys,
    lockedKeys,
    onUndo,
    onRedo,
    onBeginDrag,
    onEndDrag,
    selectedLayerKey,
    naturalSizes,
    onImageLoad,
    onCanvasChange,
    onSelectLayer,
    onUpdateLayer,
  } = props;
  const viewportRef = useRef<HTMLDivElement>(null);
  const imgElementsRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const dragRef = useRef<DragState | null>(null);
  const [dragKind, setDragKind] = useState<'pan' | 'layer' | null>(null);

  const effectiveCanvas = useMemo(
    () => canvas ?? inferCanvasSize(layers, naturalSizes, charDirPath),
    [canvas, layers, naturalSizes, charDirPath],
  );
  const { view, spacePressed, fitToViewport, zoomBy, panBy, markInteracted } = useCanvasViewport(
    viewportRef,
    effectiveCanvas,
    canvas === undefined,
  );

  const bottomToTopVisible = useMemo(
    () => [...layers].reverse().filter((layer) => visibleKeys.has(layer.key)),
    [layers, visibleKeys],
  );

  const selectedLayer = useMemo(
    () => layers.find((layer) => layer.key === selectedLayerKey && visibleKeys.has(layer.key)) ?? null,
    [layers, selectedLayerKey, visibleKeys],
  );
  const selectedAssetUrl = selectedLayer ? buildFigureAssetUrl(charDirPath, selectedLayer.component.src) : null;
  const selectedMetrics = useMemo(() => {
    if (!selectedLayer || !selectedAssetUrl) return null;
    return resolveLayerMetrics(selectedLayer.component, naturalSizes[selectedAssetUrl]);
  }, [selectedLayer, selectedAssetUrl, naturalSizes]);

  const beginTransform = (key: string) => {
    // 属性框在失焦时提交，先完成输入，再切换选中项并记录拖动起点。
    viewportRef.current?.focus({ preventScroll: true });
    if (key !== selectedLayerKey) onSelectLayer(key);
    markInteracted();
    onBeginDrag();
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const isPanGesture = event.button === 1 || (spacePressed && event.button === 0);
    if (isPanGesture) {
      viewport.setPointerCapture(event.pointerId);
      dragRef.current = { kind: 'pan', lastClientX: event.clientX, lastClientY: event.clientY };
      setDragKind('pan');
      return;
    }
    if (event.button !== 0) return;

    const rect = viewport.getBoundingClientRect();
    const stageX = (event.clientX - rect.left - view.panX) / view.zoom;
    const stageY = (event.clientY - rect.top - view.panY) / view.zoom;
    const hit = findHitLayer({
      layers,
      visibleKeys,
      lockedKeys,
      naturalSizes,
      imgElements: imgElementsRef.current,
      charDirPath,
      stageX,
      stageY,
    });
    viewport.setPointerCapture(event.pointerId);
    if (hit) {
      beginTransform(hit.key);
      dragRef.current = {
        kind: 'layer',
        layerKey: hit.key,
        startClientX: event.clientX,
        startClientY: event.clientY,
      };
      setDragKind('layer');
    } else {
      dragRef.current = { kind: 'pan', lastClientX: event.clientX, lastClientY: event.clientY };
      setDragKind('pan');
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    if (drag.kind === 'pan') {
      panBy(event.clientX - drag.lastClientX, event.clientY - drag.lastClientY);
      drag.lastClientX = event.clientX;
      drag.lastClientY = event.clientY;
      return;
    }
    if (selectedLayer?.key !== drag.layerKey) return;
    const dx = event.clientX - drag.startClientX;
    const dy = event.clientY - drag.startClientY;
    // 仅在起拖时过滤点击抖动，并用失焦提交后的坐标作为起点。
    if (!drag.origin) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      const { x = 0, y = 0 } = selectedLayer.component;
      drag.origin = { x, y };
    }
    const x = drag.origin.x + Math.round(dx / view.zoom);
    const y = drag.origin.y + Math.round(dy / view.zoom);
    onUpdateLayer(drag.layerKey, 'move', (comp) => ({ ...comp, x, y }));
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragKind(null);
    onEndDrag();
  };

  const cursor = dragKind === 'pan' ? 'grabbing' : dragKind === 'layer' ? 'move' : spacePressed ? 'grab' : 'default';

  return (
    <div className={styles.root}>
      <CanvasToolbar
        width={effectiveCanvas.width}
        height={effectiveCanvas.height}
        zoom={view.zoom}
        onUndo={onUndo}
        onRedo={onRedo}
        onCanvasChange={onCanvasChange}
        onZoomBy={zoomBy}
        onFitToViewport={fitToViewport}
      />

      <div
        ref={viewportRef}
        tabIndex={-1}
        className={styles.viewport}
        style={{ cursor }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUpCapture={endDrag}
        onPointerCancelCapture={endDrag}
        onLostPointerCapture={endDrag}
      >
        <div
          className={styles.stage}
          style={{
            width: effectiveCanvas.width,
            height: effectiveCanvas.height,
            transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`,
            boxShadow: `0 0 0 ${1 / view.zoom}px var(--black-15pct)`,
          }}
        >
          {bottomToTopVisible.map((layer) => {
            const comp = layer.component;
            const url = buildFigureAssetUrl(charDirPath, comp.src);
            const metrics = resolveLayerMetrics(comp, naturalSizes[url]);
            const { scaleX, scaleY } = resolveComponentScale(comp);
            const rotation = comp.rotation ?? 0;
            const fallbackTransform = [
              rotation ? `rotate(${rotation}rad)` : '',
              scaleX !== 1 || scaleY !== 1 ? `scale(${scaleX}, ${scaleY})` : '',
            ].filter(Boolean).join(' ');
            return (
              <img
                key={layer.key}
                ref={(el) => {
                  if (el) imgElementsRef.current.set(layer.key, el);
                  else imgElementsRef.current.delete(layer.key);
                }}
                className={styles.layerImage}
                src={url}
                alt={layer.key}
                draggable={false}
                style={{
                  left: metrics ? metrics.left : (comp.x ?? 0),
                  top: metrics ? metrics.top : (comp.y ?? 0),
                  ...(metrics
                    ? {
                      width: metrics.width,
                      height: metrics.height,
                      ...(metrics.rotation ? { transform: `rotate(${metrics.rotation}rad)`, transformOrigin: '50% 50%' } : {}),
                    }
                    : fallbackTransform
                      ? { transform: fallbackTransform, transformOrigin: '0 0' }
                      : {}),
                }}
                onLoad={(e) =>
                  onImageLoad(url, { width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })
                }
              />
            );
          })}
        </div>
        {selectedLayer && selectedMetrics && !lockedKeys.has(selectedLayer.key) && (
          <LayerTransformGizmo
            component={selectedLayer.component}
            metrics={selectedMetrics}
            naturalSize={selectedAssetUrl ? naturalSizes[selectedAssetUrl] : undefined}
            view={view}
            viewportRef={viewportRef}
            onStartInteract={() => beginTransform(selectedLayer.key)}
            onUpdate={(action, updater) => onUpdateLayer(selectedLayer.key, action, updater)}
          />
        )}
      </div>
    </div>
  );
}

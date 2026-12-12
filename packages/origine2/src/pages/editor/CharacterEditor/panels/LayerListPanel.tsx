import { useState } from 'react';
import { DragDropContext, Draggable, Droppable, DropResult } from '@hello-pangea/dnd';
import { Button, Tab, TabList } from '@fluentui/react-components';
import { AddRegular, DeleteRegular, EyeOffRegular, EyeRegular, LockClosedRegular, LockOpenRegular } from '@fluentui/react-icons';
import { t } from '@lingui/macro';
import ChooseFile from '@/pages/editor/ChooseFile/ChooseFile';
import { extNameMap } from '@/pages/editor/ChooseFile/chooseFileConfig';
import { buildFigureAssetUrl, ICharacterLayer } from '../model/characterDocument';
import { HistoryPanel, IHistoryPanelProps } from './HistoryPanel';
import styles from './characterPanels.module.scss';

interface ILayerListPanelProps {
  history: IHistoryPanelProps;
  charDirPath: string;
  layers: ICharacterLayer[];
  visibleKeys: Set<string>;
  lockedKeys: Set<string>;
  onToggleLock: (key: string) => void;
  selectedLayerKey: string | null;
  onSelectLayer: (key: string) => void;
  onAddLayer: (src: string) => void;
  onRemoveLayer: (key: string) => void;
  onReorderLayers: (fromIndex: number, toIndex: number) => void;
  onToggleVisible: (key: string) => void;
  onToggleAllVisible: () => void;
}

export function LayerListPanel(props: ILayerListPanelProps) {
  const { charDirPath, layers, visibleKeys, onAddLayer, onToggleAllVisible, history } = props;
  const [showHistory, setShowHistory] = useState(false);
  const allVisible = layers.length > 0 && layers.every((layer) => visibleKeys.has(layer.key));

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <TabList
          size="small"
          selectedValue={showHistory ? 'history' : 'layers'}
          onTabSelect={(_, data) => setShowHistory(data.value === 'history')}
        >
          <Tab value="layers">{t`图层`}</Tab>
          <Tab value="history">{t({ message: '历史记录', context: 'edit history' })}</Tab>
        </TabList>
        {!showHistory && (
          <div className={styles.toolbarRight}>
            <ChooseFile
              rootPath={charDirPath.split('/')}
              extNames={extNameMap.get('image')}
              button={<Button size="small" appearance="subtle" icon={<AddRegular />} title={t`添加图层`} />}
              onChange={(file) => {
                if (file) onAddLayer(file.name);
              }}
            />
            <Button
              size="small"
              appearance="subtle"
              icon={allVisible ? <EyeRegular /> : <EyeOffRegular />}
              title={allVisible ? t`全部隐藏` : t`全部显示`}
              onClick={onToggleAllVisible}
            />
          </div>
        )}
      </div>
      {showHistory ? <HistoryPanel {...history} /> : <LayerList {...props} />}
    </div>
  );
}

function LayerList(props: ILayerListPanelProps) {
  const {
    charDirPath, layers, visibleKeys, lockedKeys, selectedLayerKey,
    onToggleLock, onSelectLayer, onRemoveLayer, onReorderLayers, onToggleVisible,
  } = props;

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    onReorderLayers(result.source.index, result.destination.index);
  };

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <Droppable droppableId="character-layer-list">
        {(droppableProvided) => (
          <div ref={droppableProvided.innerRef} className={styles.scrollList} {...droppableProvided.droppableProps}>
            {layers.map((layer, index) => {
              const isVisible = visibleKeys.has(layer.key);
              const isLocked = lockedKeys.has(layer.key);
              const isSelected = layer.key === selectedLayerKey;
              return (
                <Draggable key={layer.key} draggableId={layer.key} index={index} isDragDisabled={isLocked}>
                  {(draggableProvided) => (
                    <div
                      ref={draggableProvided.innerRef}
                      className={`${styles.listRow} ${isSelected ? styles.selected : ''} ${!isVisible ? styles.layerHidden : ''}`}
                      onClick={() => onSelectLayer(layer.key)}
                      {...draggableProvided.draggableProps}
                      {...draggableProvided.dragHandleProps}
                    >
                      <Button
                        className={styles.eyeButton}
                        size="small"
                        appearance="transparent"
                        icon={isVisible ? <EyeRegular /> : <EyeOffRegular />}
                        title={isVisible ? t`隐藏图层` : t`显示图层`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleVisible(layer.key);
                        }}
                      />
                      {layer.component.src && (
                        <img
                          className={styles.thumb20}
                          src={buildFigureAssetUrl(charDirPath, layer.component.src)}
                          alt={layer.key}
                          draggable={false}
                        />
                      )}
                      <span className={styles.ellipsis} title={layer.key}>{layer.key}</span>
                      <Button
                        className={isLocked ? undefined : styles.hoverAction}
                        size="small"
                        appearance="transparent"
                        icon={isLocked ? <LockClosedRegular /> : <LockOpenRegular />}
                        title={isLocked ? t`解锁图层` : t`锁定图层`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleLock(layer.key);
                        }}
                      />
                      <Button
                        className={styles.hoverAction}
                        disabled={isLocked}
                        size="small"
                        appearance="transparent"
                        icon={<DeleteRegular />}
                        title={t`删除图层`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveLayer(layer.key);
                        }}
                      />
                    </div>
                  )}
                </Draggable>
              );
            })}
            {droppableProvided.placeholder}
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
}

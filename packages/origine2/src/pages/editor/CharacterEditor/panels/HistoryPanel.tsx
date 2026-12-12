import { KeyboardEvent, memo, useLayoutEffect, useRef } from 'react';
import {
  ArrowMoveRegular, ArrowRotateClockwiseRegular, ArrowSortRegular, DeleteRegular, EditRegular,
  EyeOffRegular, EyeRegular, FolderOpenRegular, ImageAddRegular, ImageEditRegular, LockClosedRegular,
  LockOpenRegular, RectangleLandscapeRegular, ResizeRegular, StackRegular,
} from '@fluentui/react-icons';
import { t } from '@lingui/macro';
import type { IHistoryStep } from '../model/useCharacterHistory';
import styles from './characterPanels.module.scss';

export interface IHistoryPanelProps {
  steps: IHistoryStep[];
  index: number;
  goToStep: (index: number) => void;
}

function getStepLabels() {
  return {
    open: [FolderOpenRegular, t`初始状态`],
    canvas: [RectangleLandscapeRegular, t`调整画布大小`],
    move: [ArrowMoveRegular, t`移动图层`],
    resize: [ResizeRegular, t`缩放图层`],
    rotate: [ArrowRotateClockwiseRegular, t`旋转图层`],
    replace: [ImageEditRegular, t`替换素材`],
    add: [ImageAddRegular, t`添加图层`],
    remove: [DeleteRegular, t`删除图层`],
    rename: [EditRegular, t`重命名图层`],
    reorder: [ArrowSortRegular, t`调整图层顺序`],
    lock: [LockClosedRegular, t`锁定图层`],
    unlock: [LockOpenRegular, t`解锁图层`],
    show: [EyeRegular, t`显示图层`],
    hide: [EyeOffRegular, t`隐藏图层`],
    showAll: [EyeRegular, t`全部显示`],
    hideAll: [EyeOffRegular, t`全部隐藏`],
    addPreset: [StackRegular, t`新建预设`],
    renamePreset: [EditRegular, t`重命名预设`],
    editPreset: [StackRegular, t`修改预设`],
    removePreset: [DeleteRegular, t`删除预设`],
  } as const;
}

function HistoryList({ steps, index, goToStep }: IHistoryPanelProps) {
  const currentRef = useRef<HTMLButtonElement>(null);
  const labels = getStepLabels();

  useLayoutEffect(() => {
    const current = currentRef.current;
    if (current?.parentElement?.contains(document.activeElement)) current.focus({ preventScroll: true });
    current?.scrollIntoView({ block: 'nearest' });
  }, [index, steps[index]]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    goToStep(index + (event.key === 'ArrowUp' ? -1 : 1));
  };

  return (
    <div className={styles.scrollList} onKeyDown={handleKeyDown}>
      {steps.map(({ action, target }, i) => {
        const [Icon, label] = labels[action];
        return (
          <button
            key={i}
            type="button"
            ref={i === index ? currentRef : undefined}
            tabIndex={i === index ? 0 : -1}
            className={`${styles.listRow} ${styles.historyRow} ${i > index ? styles.future : ''}`}
            aria-current={i === index ? 'step' : undefined}
            onClick={() => goToStep(i)}
            title={target ? `${label} · ${target}` : label}
          >
            <Icon fontSize={16} />
            {label}
            {target && <span className={styles.ellipsis}>{target}</span>}
          </button>
        );
      })}
    </div>
  );
}

export const HistoryPanel = memo(HistoryList);

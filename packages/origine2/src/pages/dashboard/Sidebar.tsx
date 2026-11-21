import GameElement from "./GameElement";
import styles from "./sidebar.module.scss";
import {useState} from "react";
import {
  Button, Checkbox, Dropdown, Field,
  Input,
  Option,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  Select,
  Subtitle1
} from "@fluentui/react-components";
import {AddFilled, AddRegular, ArrowSyncFilled, ArrowSyncRegular, bundleIcon} from "@fluentui/react-icons";
import {t} from "@lingui/macro";
import useSWR from "swr";
import {api} from "@/api";
import {CreateGameDto, GameInfoDto, TemplateInfoDto} from "@/api/Api";
import {UpgradeLegacyTemplateDialog} from "@/components/UpgradeLegacyTemplateDialog/UpgradeLegacyTemplateDialog";
import normalizeFileName from "@/utils/normalizeFileName";
import {hasTrailingDotOrSpace} from "@/utils/checkFileName";

interface ISidebarProps {
  gameList: GameInfoDto[];
  currentSetGame: string | null;
  setCurrentGame: (currentGame: string) => void;
  createGame: (createGameData: CreateGameDto) => void;
  refreash?: () => void;
}

const AddIcon = bundleIcon(AddFilled, AddRegular);
const ArrowSyncIcon = bundleIcon(ArrowSyncFilled, ArrowSyncRegular);
const DEFAULT_TEMPLATE_DIR = 'WebGAL_Default_Template';

export default function Sidebar(props: ISidebarProps) {

  const [createGameFormOpen, setCreateGameFormOpen] = useState(false);
  const [gameName, setGameName] = useState(t`新的游戏`);
  const [gameDir, setGameDir] = useState(t`新的游戏`);
  const [derivative, setDerivative] = useState<string | undefined>(undefined);
  const [templateDir, setTemplateDir] = useState<string | undefined>(undefined);
  const [ignoreTemplate, setIgnoreTemplate] = useState<boolean>(false);
  const [upgradeDialogOpen, setUpgradeDialogOpen] = useState(false);

  // 可用的衍生版
  const derivativeEnginesResp = useSWR('derivativeEngines', async () => {
    const resp = await api.manageGameControllerGetDerivativeEngines();
    return resp.data as unknown as string[];
  });

  const templatesResp = useSWR('template-list-selector', async () => {
    const resp = await api.manageTemplateControllerGetTemplateList();
    return resp.data as TemplateInfoDto[];
  });

  const DEFAULT_OPTION = '__DEFAULT__';
  const defaultTemplateName = 'WebGAL Refine 2026';

  const selectedTemplateInfo = templateDir
    ? templatesResp.data?.find(e => e.dir === templateDir)
    : undefined;

  const formatTemplateLabel = (tpl: Pick<TemplateInfoDto, 'name' | 'isLegacy'>): string =>
    tpl.isLegacy ? `${tpl.name} (${t`旧版`})` : tpl.name;

  const getTemplateDisplayName = (dir: string | undefined): string => {
    if (!dir) return defaultTemplateName;
    const found = templatesResp.data?.find(e => e.dir === dir);
    return found ? formatTemplateLabel(found) : dir;
  };

  const getDerivativeDisplayName = (val: string | undefined): string => {
    if (!val) return t`WebGAL Standard`;
    return val;
  };

  const selector = <Dropdown value={getDerivativeDisplayName(derivative)}
    selectedOptions={[derivative ?? DEFAULT_OPTION]} onOptionSelect={(_, elem) => {
      setDerivative(elem.optionValue === DEFAULT_OPTION ? undefined : elem.optionValue);
    }}>
    <Option key="default-engine" value={DEFAULT_OPTION}>{t`WebGAL Standard`}</Option>
    {(derivativeEnginesResp.data ?? []).map(e =>
      <Option key={e} value={e}>{e}</Option>
    )}
  </Dropdown>;

  const selectorTemplate = <Dropdown value={getTemplateDisplayName(templateDir)}
    selectedOptions={[templateDir ?? DEFAULT_OPTION]}
    onOptionSelect={(_, elem) => {
      setTemplateDir(elem.optionValue === DEFAULT_OPTION ? undefined : elem.optionValue);
    }}>
    <Option key="default-template" value={DEFAULT_OPTION}>{defaultTemplateName}</Option>
    {(templatesResp.data ?? []).filter(e => e.dir !== DEFAULT_TEMPLATE_DIR).map(e =>
      <Option key={e.dir} value={e.dir}>{formatTemplateLabel(e)}</Option>
    )}
  </Dropdown>;

  // 忽略大小写查重：Windows/macOS 上 test 与 Test 是同一个目录
  const isGameDirTaken = props.gameList.some((item) => item.dir.toLowerCase() === gameDir.trim().toLowerCase());
  const isGameDirInvalid = hasTrailingDotOrSpace(gameDir);

  function doCreateNewGame() {
    props.createGame({
      gameName: gameName.trim(),
      gameDir: gameDir.trim(),
      derivative,
      templateDir,
      ignoreTemplate,
    });
    setCreateGameFormOpen(false);
    setGameName(t`新的游戏`);
  }

  function createNewGame() {
    if (gameName.trim() === '' || gameDir.trim() === '' || isGameDirTaken || isGameDirInvalid) {
      return;
    }
    if (!ignoreTemplate && !derivative && selectedTemplateInfo?.isLegacy) {
      setUpgradeDialogOpen(true);
      return;
    }
    doCreateNewGame();
  }

  return <div className={`${styles.sidebar_main} ${!props.currentSetGame ? styles.sidebar_main_fullwidth : ""}`}>
    <div className={styles.sidebar_top}>
      <span className={styles.sidebar_top_title}>{t`游戏列表`}</span>
      <div className={styles.sidebar_top_buttons}>
        <Popover
          withArrow
          trapFocus
          open={createGameFormOpen}
          onOpenChange={() => setCreateGameFormOpen(!createGameFormOpen)}
        >
          <PopoverTrigger>
            <Button appearance='primary' icon={<AddIcon/>}>{t`新建游戏`}</Button>
          </PopoverTrigger>
          <PopoverSurface>
            <form style={{display: "flex", flexDirection: "column", gap: '16px'}}>
              <Subtitle1>{t`创建新游戏`}</Subtitle1>
              {t`游戏名称`}
              <Input
                value={gameName}
                onChange={(event) => {
                  setGameName(event.target.value);
                  gameDir === normalizeFileName(gameName) && setGameDir(normalizeFileName(event.target.value));
                }}
                onKeyDown={(event) => (event.key === 'Enter') && createNewGame()}
                placeholder={t`游戏名称`}
              />
              <Field
                label={t`游戏目录`}
                validationState={isGameDirInvalid ? 'error' : 'none'}
                validationMessage={isGameDirInvalid ? t`游戏目录不能以句点或空格结尾。` : undefined}
              >
                <Input
                  value={gameDir}
                  onChange={(event) => setGameDir(event.target.value)}
                  onKeyDown={(event) => (event.key === 'Enter') && createNewGame()}
                  placeholder={t`游戏目录`}
                />
              </Field>
              {t`选择游戏引擎版本`}
              {selector}
              <Checkbox
                checked={ignoreTemplate}
                onChange={(_, data) => setIgnoreTemplate(!!data.checked)}
                label={t`不应用模板`}
              />
              {!ignoreTemplate && (
                <>
                  {t`选择应用的模板`}
                  {selectorTemplate}
                </>
              )}
              <Button
                appearance='primary'
                disabled={
                  gameName.trim() === ''
                  || gameDir.trim() === ''
                  || isGameDirTaken
                  || isGameDirInvalid
                }
                onClick={createNewGame}
              >
                {t`创建`}
              </Button>
            </form>
          </PopoverSurface>
        </Popover>
        <Button appearance='secondary' onClick={props.refreash} icon={<ArrowSyncIcon/>}/>
      </div>
    </div>
    <div className={styles.game_list}>
      {
        props.gameList.map(e => {
          const checked = props.currentSetGame === e.dir;
          return <GameElement
            onClick={() => props.setCurrentGame(e.dir)}
            refreash={props.refreash}
            gameInfo={e}
            key={e.dir}
            checked={checked}
          />;
        })
      }
    </div>
    {selectedTemplateInfo && (
      <UpgradeLegacyTemplateDialog
        open={upgradeDialogOpen}
        templateDir={selectedTemplateInfo.dir}
        templateName={selectedTemplateInfo.name}
        onClose={() => setUpgradeDialogOpen(false)}
        onProceed={doCreateNewGame}
      />
    )}
  </div>;
}

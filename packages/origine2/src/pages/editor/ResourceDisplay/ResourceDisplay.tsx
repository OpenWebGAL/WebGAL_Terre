import React from "react";
import {t} from "@lingui/macro";
import styles from "./resourceDisplay.module.scss";
import {AnimationFileEditor} from "@/pages/editor/AnimationEditor/AnimationFileEditor";

export enum ResourceType {
  Image = "image",
  Video = "video",
  Audio = "audio",
  Animation = "animation"
}

export interface IResourceDisplayProps {
  resourceType: ResourceType;
  resourceUrl: string;
  isHidden?: boolean;
}

function getComponent(resourceType: ResourceType, resourceUrl: string) {
  const url = resourceUrl;

  switch (resourceType) {
  case ResourceType.Image:
    return () => <img className={[styles.asset, styles.mosaicBg].join(' ')} src={url} alt={t`素材`}/>;
  case ResourceType.Video:
    return () => (
      <video className={[styles.asset, styles.mosaicBg].join(' ')} controls>
        <source src={url} type="video/mp4"/>
        {t`当前浏览器不支持视频播放。`}
      </video>
    );
  case ResourceType.Audio:
    return () => (
      <audio controls>
        <source src={url} type={url.toLowerCase().endsWith(".opus") ? "audio/ogg" : "audio/mpeg"}/>
        {t`当前浏览器不支持音频播放。`}
      </audio>
    );
  case ResourceType.Animation:
    return () => <AnimationFileEditor url={url} />;
  default:
    return () => <div>{t`无效的资源类型`}</div>;
  }
}

const ResourceDisplay: React.FC<IResourceDisplayProps> = ({resourceType, resourceUrl, isHidden = false}) => {
  const Component = getComponent(resourceType, resourceUrl);

  return (
    <div className={`${styles.resourceDisplay} ${isHidden ? styles.hidden : ""}`}>
      <Component/>
    </div>
  );
};

function processResourceUrl(url: string): string {
  // Do some processing on the resource URL here
  return extractPathAfterPublic(url);
}

export function extractPathAfterPublic(path: string): string {
  const parts = path.split(/[/\\]/);
  const publicIndex = parts.indexOf("public");

  if (publicIndex !== -1) {
    const slicedParts = parts.slice(publicIndex + 1);
    return slicedParts.join("/");
  } else {
    return "";
  }
}


export default ResourceDisplay;

import type { Picture } from './model';
import { pictureFrame } from './picture';
export function PictureGraphic({ picture,url }: {picture:Picture;url?:string}) {
  const {crop,width,height,transform}=pictureFrame(picture);
  return <g role="img" aria-label={picture.alt} transform={transform}>
    <svg aria-hidden="true" width={width} height={height} viewBox={`${crop.x} ${crop.y} ${crop.w} ${crop.h}`} preserveAspectRatio="none" overflow="hidden">
      <image href={url} width="1" height="1" preserveAspectRatio="none" />
    </svg>
  </g>;
}

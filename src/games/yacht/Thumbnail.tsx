import thumbImg from './assets/thumbnail.webp';
import './yacht.css';

export default function YachtThumbnail({ label }: { label: string }) {
  return <img className="yt-thumb" src={thumbImg} alt={label} width={960} height={660} draggable={false} />;
}

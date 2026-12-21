import { think, type Request } from './think';
self.onmessage = ({data}:MessageEvent<Request>) => self.postMessage(think(data));

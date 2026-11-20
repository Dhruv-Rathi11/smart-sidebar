export interface Adapter {
  id: 'youtube' | 'ytmusic' | 'spotify';
  match(url: URL): boolean;
  next(): boolean;
  prev(): boolean;
  toggle?(): boolean;
}


// Asset module declarations for non-standard / uppercase extensions.
// Vite's default typings cover '*.mp3' but not '*.MP3' (uppercase).

declare module '*.MP3' {
  const src: string;
  export default src;
}


declare module '*.m4a' {
  const src: string;
  export default src;
}

declare module 'virtual:njz-song-audio' {
  const sources: Record<string, string>;
  export default sources;
}

declare module 'virtual:njz-xhs-startup';

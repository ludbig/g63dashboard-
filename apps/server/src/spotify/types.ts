export interface SpotifyImage {
  url: string;
  width?: number;
  height?: number;
}

export interface SpotifyArtist {
  name: string;
}

export interface SpotifyAlbum {
  name: string;
  images?: SpotifyImage[];
}

export interface SpotifyTrack {
  id?: string;
  name: string;
  artists?: SpotifyArtist[];
  album?: SpotifyAlbum;
  duration_ms: number;
}

export interface SpotifyDeviceRaw {
  id: string | null;
  name: string;
  is_active: boolean;
  is_restricted?: boolean;
  type?: string;
  volume_percent: number | null;
}

export interface SpotifyPlayerState {
  device?: SpotifyDeviceRaw;
  item?: SpotifyTrack | null;
  progress_ms?: number | null;
  timestamp?: number;
  is_playing?: boolean;
  shuffle_state?: boolean;
  repeat_state?: string;
}

export interface SpotifyTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
}

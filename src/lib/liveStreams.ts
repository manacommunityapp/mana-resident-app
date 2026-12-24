import { api } from './api';

export type StreamOwner = { kind: 'match' | 'event'; id: number };

export interface StreamCamera {
  id: number;
  label: string;
  url: string;
  embedUrl: string;
  platform: string;
  active: boolean;
}

export interface StreamMessage {
  id: number;
  authorName: string;
  text: string;
  commentary: boolean;
}

export interface LiveStream {
  status: 'OFFLINE' | 'LIVE' | 'ENDED';
  title?: string | null;
  cameras: StreamCamera[];
  messages: StreamMessage[];
}

export interface LiveStreamSummary {
  id: number;
  title: string;
  startedAt?: string | null;
}

const path = ({ kind, id }: StreamOwner) => (kind === 'match' ? `/sports/matches/${id}/stream` : `/events/${id}/stream`);

export const liveStreams = {
  liveNow: (kind: StreamOwner['kind']) =>
    api.get<LiveStreamSummary[]>(kind === 'match' ? '/sports/streams/live' : '/events/streams/live'),
  get: (owner: StreamOwner) => api.get<LiveStream>(path(owner)),
  start: (owner: StreamOwner, title?: string) => api.post<LiveStream>(`${path(owner)}/start`, { title }),
  end: (owner: StreamOwner) => api.put<LiveStream>(`${path(owner)}/end`),
  addCamera: (owner: StreamOwner, label: string, url: string) =>
    api.post<LiveStream>(`${path(owner)}/cameras`, { label, url }),
  removeCamera: (owner: StreamOwner, cameraId: number) =>
    api.delete<LiveStream>(`${path(owner)}/cameras/${cameraId}`),
  showCamera: (owner: StreamOwner, cameraId: number) =>
    api.put<LiveStream>(`${path(owner)}/cameras/${cameraId}/active`),
  chat: (owner: StreamOwner, text: string) =>
    api.post<LiveStream>(`${path(owner)}/chat`, { text, commentary: false }),
  commentary: (owner: StreamOwner, text: string) =>
    api.post<LiveStream>(`${path(owner)}/${owner.kind === 'match' ? 'chat' : 'commentary'}`, { text, commentary: true }),
};

const PLAYER_HOSTS = ['www.youtube.com', 'www.youtube-nocookie.com', 'player.twitch.tv'];

/** Address for the player frame, or null for a site the portal does not frame. Twitch must be told who frames it. */
export function playerUrl(embedUrl: string, siteHost: string): string | null {
  try {
    const url = new URL(embedUrl);
    if (url.protocol !== 'https:' || !PLAYER_HOSTS.includes(url.hostname)) return null;
    if (url.hostname === 'player.twitch.tv') url.searchParams.set('parent', siteHost);
    return url.toString();
  } catch {
    return null;
  }
}

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  createHubApi,
  ManaApiError,
  type ChatContactSummary,
  type ChatConversationSummary,
  type CommConversationSummary,
  type CommMemberSummary,
  type CommMessageSummary,
} from '@manacommunityapp/api-sdk';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  NotificationBanner,
  PageHeader,
  Spinner,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { connectCommStomp, type StompConnectionHandle } from './lib/stomp';

const hubApi = createHubApi(api);

type FilterTab = 'ALL' | 'UNREAD' | 'DIRECT' | 'GROUPS' | 'CHANNELS' | 'ARCHIVED';
type PanelMode = 'THREAD' | 'CONTACTS' | 'NEW_GROUP' | 'DISCOVER' | 'SEARCH';

interface WsEnvelope {
  eventType?: string;
  conversationId?: string;
  messageId?: string;
  payload?: unknown;
}

const FILTERS: Array<{ id: FilterTab; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'UNREAD', label: 'Unread' },
  { id: 'DIRECT', label: 'Direct' },
  { id: 'GROUPS', label: 'Groups' },
  { id: 'CHANNELS', label: 'Channels' },
  { id: 'ARCHIVED', label: 'Archived' },
];

function legacyToCommConversation(row: ChatConversationSummary): CommConversationSummary {
  return {
    id: String(row.id),
    legacyId: row.id,
    type: row.isGroup ? 'GROUP' : (row.type || 'DIRECT'),
    title: row.title || row.contact?.name || `Conversation #${row.id}`,
    isGroup: Boolean(row.isGroup),
    lastMessageSeq: 0,
    lastMessagePreview: row.lastMessage ?? null,
    lastMessageAt: row.lastMessageAt ?? row.updatedAt ?? null,
    unreadCount: row.unreadCount ?? 0,
    memberCount: row.isGroup ? 0 : 2,
    directPeer: row.contact
      ? {
          userId: row.contact.id,
          fullName: row.contact.name,
          role: row.contact.role ?? null,
          isOnline: row.contact.isOnline,
          lastSeenAt: row.contact.lastSeenAt ?? null,
        }
      : null,
  };
}

function legacyContactToCommMember(c: ChatContactSummary): CommMemberSummary {
  return {
    userId: c.id,
    fullName: c.name,
    role: c.role ?? null,
    isOnline: c.isOnline,
    lastSeenAt: c.lastSeenAt ?? null,
  };
}

function convTitle(conv: CommConversationSummary): string {
  return conv.title || conv.directPeer?.fullName || `Conversation #${conv.id.slice(0, 8)}`;
}

export default function ResidentChatPage({
  userId,
  communityId,
}: {
  userId: number;
  communityId?: number;
}) {
  const { id: routeConvId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'comm' | 'legacy'>('comm');
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [panelMode, setPanelMode] = useState<PanelMode>('THREAD');
  const [conversations, setConversations] = useState<CommConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(routeConvId ?? null);
  const [messages, setMessages] = useState<CommMessageSummary[]>([]);
  const [nextBeforeSeq, setNextBeforeSeq] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [contacts, setContacts] = useState<CommMemberSummary[]>([]);
  const [discoverGroups, setDiscoverGroups] = useState<CommConversationSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<CommMessageSummary[]>([]);

  const [composerText, setComposerText] = useState('');
  const [replyTo, setReplyTo] = useState<CommMessageSummary | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);

  const [groupTitle, setGroupTitle] = useState('');
  const [groupType, setGroupType] = useState<'GROUP' | 'COMMUNITY'>('GROUP');
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const stompRef = useRef<StompConnectionHandle | null>(null);
  const activeConvRef = useRef<string | null>(activeConvId);
  activeConvRef.current = activeConvId;

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId],
  );

  const loadConversations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await hubApi.listCommConversations(filter);
      setMode('comm');
      setConversations(list);
      if (routeConvId) {
        setActiveConvId(routeConvId);
      } else if (list.length > 0 && !activeConvRef.current) {
        setActiveConvId(list[0].id);
      }
    } catch (cause) {
      if (cause instanceof ManaApiError && (cause.status === 404 || cause.status === 503)) {
        try {
          const legacy = await hubApi.getConversations();
          const mapped = legacy.map(legacyToCommConversation);
          setMode('legacy');
          setConversations(mapped);
          if (routeConvId) {
            setActiveConvId(routeConvId);
          } else if (mapped.length > 0 && !activeConvRef.current) {
            setActiveConvId(mapped[0].id);
          }
          return;
        } catch (fallbackErr) {
          setError(fallbackErr instanceof Error ? fallbackErr.message : 'Could not load conversations.');
          return;
        }
      }
      setError(cause instanceof Error ? cause.message : 'Could not load conversations.');
    } finally {
      setLoading(false);
    }
  }, [filter, routeConvId]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (routeConvId) {
      setActiveConvId(routeConvId);
      setPanelMode('THREAD');
    }
  }, [routeConvId]);

  // Handle deep-links: ?userId=123 or ?contextType=SPORTS&contextId=5&title=...
  useEffect(() => {
    const directUid = searchParams.get('userId');
    const contextType = searchParams.get('contextType');
    const contextId = searchParams.get('contextId');
    const title = searchParams.get('title');

    if (directUid && !Number.isNaN(Number(directUid))) {
      const targetUserId = Number(directUid);
      setSearchParams({}, { replace: true });
      void (async () => {
        try {
          const conv = mode === 'comm'
            ? await hubApi.startDirectComm(targetUserId)
            : legacyToCommConversation(await hubApi.startDirectChat(targetUserId));
          setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
          setActiveConvId(conv.id);
          setPanelMode('THREAD');
          navigate(`/chat/${encodeURIComponent(conv.id)}`, { replace: true });
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Could not open direct conversation.');
        }
      })();
    } else if (contextType && contextId) {
      setSearchParams({}, { replace: true });
      void (async () => {
        try {
          const conv = await hubApi.openCommContext({
            contextType,
            contextId,
            title: title || `${contextType} #${contextId}`,
            communityId,
          });
          setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
          setActiveConvId(conv.id);
          setPanelMode('THREAD');
          navigate(`/chat/${encodeURIComponent(conv.id)}`, { replace: true });
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Could not open contextual conversation.');
        }
      })();
    }
  }, [searchParams, setSearchParams, mode, communityId, navigate]);

  const loadMessages = useCallback(async (convId: string) => {
    setLoadingMessages(true);
    try {
      if (mode === 'comm') {
        const page = await hubApi.getCommMessages(convId, { limit: 40 });
        setMessages(page.messages ?? []);
        setNextBeforeSeq(page.nextBeforeSeq ?? null);
        setHasMore(Boolean(page.hasMore));
        const last = page.messages?.[page.messages.length - 1];
        if (last) {
          void hubApi.markCommRead(convId, last.seqNo, [last.id]).catch(() => {});
          setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)));
        }
      } else {
        const numericId = Number(convId);
        if (Number.isNaN(numericId)) return;
        const rows = await hubApi.getConversationMessages(numericId);
        setMessages(
          rows.map((m) => ({
            id: String(m.id),
            conversationId: String(m.conversationId ?? numericId),
            seqNo: m.id,
            senderId: m.senderId ?? 0,
            senderName: m.senderName || 'Member',
            messageType: m.type || 'TEXT',
            content: m.content,
            createdAt: m.createdAt || new Date().toISOString(),
          })),
        );
        setHasMore(false);
        setNextBeforeSeq(null);
        void hubApi.markChatRead(numericId).catch(() => {});
        setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load messages.');
    } finally {
      setLoadingMessages(false);
    }
  }, [mode]);

  useEffect(() => {
    if (activeConvId) {
      void loadMessages(activeConvId);
    } else {
      setMessages([]);
    }
  }, [activeConvId, loadMessages]);

  // Real-time STOMP WebSocket subscription for /topic/comm/user/{userId} & active thread
  useEffect(() => {
    if (!userId || mode !== 'comm') return;
    const handle = connectCommStomp({ onStateChange: setWsConnected });
    stompRef.current = handle;

    const onEnvelope = (raw: unknown) => {
      if (!raw || typeof raw !== 'object') return;
      const env = raw as WsEnvelope;
      const cid = env.conversationId;
      if (env.eventType === 'MESSAGE_NEW' && env.payload && typeof env.payload === 'object') {
        const incoming = env.payload as CommMessageSummary;
        if (!incoming.id || !cid) return;
        if (cid === activeConvRef.current) {
          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
          void hubApi.markCommRead(cid, incoming.seqNo, [incoming.id]).catch(() => {});
        }
        setConversations((prev) =>
          prev.map((c) =>
            c.id === cid
              ? {
                  ...c,
                  lastMessageSeq: Math.max(c.lastMessageSeq, incoming.seqNo),
                  lastMessagePreview: incoming.content || c.lastMessagePreview,
                  lastMessageAt: incoming.createdAt,
                  unreadCount: cid === activeConvRef.current || incoming.senderId === userId ? 0 : c.unreadCount + 1,
                }
              : c,
          ),
        );
      } else if (env.eventType === 'MESSAGE_EDIT' && env.payload && typeof env.payload === 'object') {
        const edited = env.payload as CommMessageSummary;
        if (cid === activeConvRef.current) {
          setMessages((prev) => prev.map((m) => (m.id === edited.id ? edited : m)));
        }
      } else if (env.eventType === 'MESSAGE_DELETE' && env.messageId) {
        if (cid === activeConvRef.current) {
          setMessages((prev) => prev.filter((m) => m.id !== env.messageId));
        }
      } else if ((env.eventType === 'REACTION_ADD' || env.eventType === 'REACTION_REMOVE') && env.payload && typeof env.payload === 'object') {
        const updated = env.payload as CommMessageSummary;
        if (cid === activeConvRef.current) {
          setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        }
      }
    };

    const unsubUser = handle.subscribe(`/topic/comm/user/${userId}`, onEnvelope);
    const unsubConv = activeConvId ? handle.subscribe(`/topic/comm/conversation/${activeConvId}`, onEnvelope) : () => {};

    return () => {
      unsubConv();
      unsubUser();
      handle.close();
      stompRef.current = null;
      setWsConnected(false);
    };
  }, [userId, activeConvId, mode]);

  async function loadContactsAndOpen(nextPanel: 'CONTACTS' | 'NEW_GROUP') {
    setPanelMode(nextPanel);
    setError('');
    try {
      const rows = mode === 'comm'
        ? await hubApi.getCommContacts()
        : (await hubApi.getChatContacts()).map(legacyContactToCommMember);
      setContacts(rows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load community contacts.');
    }
  }

  async function openDiscover() {
    setPanelMode('DISCOVER');
    setError('');
    try {
      setDiscoverGroups(await hubApi.discoverCommGroups(communityId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load discoverable groups.');
    }
  }

  async function openSavedNotes() {
    if (mode !== 'comm') return;
    setBusy(true);
    setError('');
    try {
      const conv = await hubApi.getSavedNotesComm();
      setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
      setActiveConvId(conv.id);
      setPanelMode('THREAD');
      navigate(`/chat/${encodeURIComponent(conv.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not open Saved Notes.');
    } finally {
      setBusy(false);
    }
  }

  async function startDirectWith(targetUserId: number) {
    setBusy(true);
    setError('');
    try {
      const conv = mode === 'comm'
        ? await hubApi.startDirectComm(targetUserId)
        : legacyToCommConversation(await hubApi.startDirectChat(targetUserId));
      setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
      setActiveConvId(conv.id);
      setPanelMode('THREAD');
      navigate(`/chat/${encodeURIComponent(conv.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start conversation.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateGroup(event: FormEvent) {
    event.preventDefault();
    if (!groupTitle.trim() || selectedMemberIds.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const conv = mode === 'comm'
        ? await hubApi.createCommConversation({
            type: groupType,
            scope: 'SINGLE_COMMUNITY',
            title: groupTitle.trim(),
            memberUserIds: selectedMemberIds,
          })
        : legacyToCommConversation(await hubApi.createGroupChat(groupTitle.trim(), selectedMemberIds));
      setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
      setActiveConvId(conv.id);
      setGroupTitle('');
      setSelectedMemberIds([]);
      setPanelMode('THREAD');
      setNotice('Conversation created.');
      navigate(`/chat/${encodeURIComponent(conv.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create conversation.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSendOrEdit(event: FormEvent) {
    event.preventDefault();
    if (!activeConvId || !composerText.trim()) return;
    const text = composerText.trim();
    setBusy(true);
    setError('');
    try {
      if (editingMsgId && mode === 'comm') {
        const updated = await hubApi.editCommMessage(activeConvId, editingMsgId, text);
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setEditingMsgId(null);
        setComposerText('');
        return;
      }

      if (mode === 'comm') {
        const sent = await hubApi.sendCommMessage(activeConvId, {
          messageType: 'TEXT',
          content: text,
          replyToMessageId: replyTo?.id,
        });
        setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConvId ? { ...c, lastMessagePreview: text, lastMessageAt: sent.createdAt } : c,
          ),
        );
      } else {
        const numericId = Number(activeConvId);
        const sent = await hubApi.sendMessage(numericId, text);
        setMessages((prev) => [
          ...prev,
          {
            id: String(sent.id),
            conversationId: String(numericId),
            seqNo: sent.id,
            senderId: sent.senderId ?? userId,
            senderName: sent.senderName || 'Me',
            messageType: 'TEXT',
            content: sent.content,
            createdAt: sent.createdAt || new Date().toISOString(),
          },
        ]);
      }
      setComposerText('');
      setReplyTo(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send message.');
    } finally {
      setBusy(false);
    }
  }

  async function loadOlderMessages() {
    if (!activeConvId || !nextBeforeSeq || mode !== 'comm') return;
    setLoadingMessages(true);
    try {
      const page = await hubApi.getCommMessages(activeConvId, { beforeSeq: nextBeforeSeq, limit: 40 });
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        return [...(page.messages ?? []).filter((m) => !ids.has(m.id)), ...prev];
      });
      setNextBeforeSeq(page.nextBeforeSeq ?? null);
      setHasMore(Boolean(page.hasMore));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load older messages.');
    } finally {
      setLoadingMessages(false);
    }
  }

  async function runSearch(event: FormEvent) {
    event.preventDefault();
    if (!searchQuery.trim() || mode !== 'comm') return;
    setBusy(true);
    setError('');
    try {
      setSearchHits(await hubApi.searchCommMessages(searchQuery.trim()));
      setPanelMode('SEARCH');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Message search failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Messages & Community Chat"
          description="Direct messages, community groups, announcement channels, saved notes, and contextual threads."
        />
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={wsConnected ? 'success' : 'default'}>
            {mode === 'legacy' ? 'REST Sync' : wsConnected ? 'Live WS' : 'Polling / Reconnecting'}
          </Badge>
          <Button size="sm" variant="outline" onClick={() => void loadContactsAndOpen('CONTACTS')}>New chat</Button>
          <Button size="sm" variant="outline" onClick={() => void loadContactsAndOpen('NEW_GROUP')}>New group</Button>
          {mode === 'comm' ? (
            <>
              <Button size="sm" variant="outline" onClick={() => void openDiscover()}>Discover</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void openSavedNotes()}>Saved notes</Button>
            </>
          ) : null}
          <Button size="sm" variant="outline" disabled={loading} onClick={() => void loadConversations()}>Refresh</Button>
        </div>
      </div>

      {error ? <NotificationBanner variant="error" onDismiss={() => setError('')}>{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success" onDismiss={() => setNotice('')}>{notice}</NotificationBanner> : null}

      {mode === 'comm' ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant={filter === f.id ? 'primary' : 'outline'}
                onClick={() => {
                  setFilter(f.id);
                  setPanelMode('THREAD');
                }}
              >
                {f.label}
              </Button>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={(e) => void runSearch(e)}>
            <Input
              placeholder="Search messages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-56"
            />
            <Button type="submit" size="sm" variant="outline" disabled={busy || !searchQuery.trim()}>Search</Button>
          </form>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Conversation list */}
        <Card>
          <CardHeader><CardTitle>Conversations ({conversations.length})</CardTitle></CardHeader>
          <CardContent className="divide-y divide-[var(--border)] p-3">
            {loading ? (
              <div className="grid min-h-32 place-items-center"><Spinner label="Loading chats" /></div>
            ) : conversations.length === 0 ? (
              <EmptyState
                title="No conversations yet"
                description="Use New chat or New group above to message community members."
              />
            ) : (
              conversations.map((conv) => {
                const active = activeConvId === conv.id && panelMode === 'THREAD';
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setActiveConvId(conv.id);
                      setPanelMode('THREAD');
                      navigate(`/chat/${encodeURIComponent(conv.id)}`);
                    }}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                      active ? 'bg-indigo-50 font-semibold text-indigo-950' : 'hover:bg-[var(--muted)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{convTitle(conv)}</p>
                      <p className="truncate text-xs text-[var(--muted-foreground)]">
                        {conv.lastMessagePreview || conv.type}
                      </p>
                    </div>
                    {conv.unreadCount > 0 ? <Badge variant="info">{conv.unreadCount}</Badge> : null}
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Main Workspace Panel */}
        <Card className="lg:col-span-2">
          {panelMode === 'CONTACTS' ? (
            <>
              <CardHeader><CardTitle>Start Direct Conversation</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {contacts.length === 0 ? (
                  <EmptyState title="No contacts available" description="Community members eligible for chat appear here." />
                ) : (
                  contacts.map((c) => (
                    <div key={c.userId} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3 text-sm">
                      <div>
                        <p className="font-semibold">{c.fullName}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {[c.role, c.flatNo, c.isOnline ? 'Online' : null].filter(Boolean).join(' · ') || 'Member'}
                        </p>
                      </div>
                      <Button size="sm" disabled={busy} onClick={() => void startDirectWith(c.userId)}>Message</Button>
                    </div>
                  ))
                )}
              </CardContent>
            </>
          ) : panelMode === 'NEW_GROUP' ? (
            <>
              <CardHeader><CardTitle>Create Group or Channel</CardTitle></CardHeader>
              <CardContent>
                <form className="space-y-4" onSubmit={(e) => void handleCreateGroup(e)}>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input
                      required
                      placeholder="Group or channel name"
                      value={groupTitle}
                      onChange={(e) => setGroupTitle(e.target.value)}
                      className="sm:col-span-2"
                    />
                    {mode === 'comm' ? (
                      <select
                        aria-label="Conversation type"
                        className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"
                        value={groupType}
                        onChange={(e) => setGroupType(e.target.value as 'GROUP' | 'COMMUNITY')}
                      >
                        <option value="GROUP">Group</option>
                        <option value="COMMUNITY">Community Channel</option>
                      </select>
                    ) : null}
                  </div>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border)] p-3">
                    {contacts.map((c) => {
                      const checked = selectedMemberIds.includes(c.userId);
                      return (
                        <label key={c.userId} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedMemberIds((prev) =>
                                checked ? prev.filter((x) => x !== c.userId) : [...prev, c.userId],
                              )
                            }
                          />
                          <span>{c.fullName}</span>
                          {c.role ? <span className="text-xs text-[var(--muted-foreground)]">({c.role})</span> : null}
                        </label>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={busy || !groupTitle.trim() || selectedMemberIds.length === 0}>
                      Create ({selectedMemberIds.length} selected)
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setPanelMode('THREAD')}>Cancel</Button>
                  </div>
                </form>
              </CardContent>
            </>
          ) : panelMode === 'DISCOVER' ? (
            <>
              <CardHeader><CardTitle>Discover Community Channels & Groups</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {discoverGroups.length === 0 ? (
                  <EmptyState title="No discoverable groups" description="Open community groups and announcement channels appear here." />
                ) : (
                  discoverGroups.map((g) => (
                    <div key={g.id} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3 text-sm">
                      <div>
                        <p className="font-semibold">{convTitle(g)}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {g.description || g.type} · {g.memberCount} members
                        </p>
                      </div>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void (async () => {
                            setBusy(true);
                            try {
                              await hubApi.joinCommGroup(g.id);
                              setNotice(`Joined ${convTitle(g)}.`);
                              await loadConversations();
                              setActiveConvId(g.id);
                              setPanelMode('THREAD');
                            } catch (cause) {
                              setError(cause instanceof Error ? cause.message : 'Could not join group.');
                            } finally {
                              setBusy(false);
                            }
                          })()
                        }
                      >
                        Join
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </>
          ) : panelMode === 'SEARCH' ? (
            <>
              <CardHeader><CardTitle>Search Results ({searchHits.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {searchHits.length === 0 ? (
                  <EmptyState title="No matches" description="Try another keyword." />
                ) : (
                  searchHits.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        setActiveConvId(hit.conversationId);
                        setPanelMode('THREAD');
                        navigate(`/chat/${encodeURIComponent(hit.conversationId)}`);
                      }}
                      className="block w-full rounded-lg border border-[var(--border)] p-3 text-left text-sm hover:bg-[var(--muted)]"
                    >
                      <p className="font-semibold">{hit.senderName}</p>
                      <p className="text-[var(--foreground)]">{hit.content}</p>
                    </button>
                  ))
                )}
              </CardContent>
            </>
          ) : !activeConv ? (
            <CardContent className="p-6">
              <EmptyState title="Select a conversation" description="Choose a thread from the left or start a new chat." />
            </CardContent>
          ) : (
            <>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>{convTitle(activeConv)}</CardTitle>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {activeConv.type}{activeConv.broadcastOnly ? ' · Announcement channel' : ''}
                  </p>
                </div>
                {mode === 'comm' && activeConv.broadcastOnly ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void hubApi.acknowledgeCommAnnouncement(activeConv.id)
                        .then(() => setNotice('Announcement acknowledged.'))
                        .catch((cause) => setError(cause instanceof Error ? cause.message : 'Acknowledge failed.'))
                    }
                  >
                    Acknowledge
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className="space-y-3">
                {hasMore && mode === 'comm' ? (
                  <Button size="sm" variant="outline" disabled={loadingMessages} onClick={() => void loadOlderMessages()}>
                    Load older messages
                  </Button>
                ) : null}

                <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                  {loadingMessages && messages.length === 0 ? (
                    <div className="grid min-h-32 place-items-center"><Spinner label="Loading messages" /></div>
                  ) : messages.length === 0 ? (
                    <p className="text-sm text-[var(--muted-foreground)]">No messages yet. Say hello!</p>
                  ) : (
                    messages.map((msg) => {
                      const mine = msg.senderId === userId;
                      return (
                        <div
                          key={msg.id}
                          className={`rounded-lg border p-3 text-sm ${
                            mine ? 'border-indigo-200 bg-indigo-50/70' : 'border-[var(--border)] bg-[var(--card)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold">
                              {msg.senderName}
                              {msg.isEdited ? <span className="ml-1.5 text-xs font-normal text-[var(--muted-foreground)]">(edited)</span> : null}
                              {msg.isPinned ? <span className="ml-1.5 text-xs font-normal text-amber-700">Pinned</span> : null}
                            </span>
                            {mode === 'comm' ? (
                              <div className="flex flex-wrap gap-1.5 text-xs">
                                <button type="button" className="underline" onClick={() => setReplyTo(msg)}>Reply</button>
                                <button
                                  type="button"
                                  className="underline"
                                  onClick={() =>
                                    void hubApi.toggleCommReaction(activeConv.id, msg.id, '👍')
                                      .then((updated) => setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m))))
                                      .catch(() => {})
                                  }
                                >
                                  👍
                                </button>
                                <button
                                  type="button"
                                  className="underline"
                                  onClick={() =>
                                    void hubApi.toggleCommStar(msg.id)
                                      .then((res) => setNotice(res.starred ? 'Message starred.' : 'Star removed.'))
                                      .catch(() => {})
                                  }
                                >
                                  {msg.isStarredByMe ? 'Unstar' : 'Star'}
                                </button>
                                <button
                                  type="button"
                                  className="underline"
                                  onClick={() =>
                                    void hubApi.toggleCommPin(activeConv.id, msg.id)
                                      .then((updated) => setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m))))
                                      .catch(() => {})
                                  }
                                >
                                  {msg.isPinned ? 'Unpin' : 'Pin'}
                                </button>
                                {mine ? (
                                  <>
                                    <button
                                      type="button"
                                      className="underline"
                                      onClick={() => {
                                        setEditingMsgId(msg.id);
                                        setComposerText(msg.content || '');
                                      }}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      className="text-red-700 underline"
                                      onClick={() =>
                                        void hubApi.deleteCommMessage(activeConv.id, msg.id)
                                          .then(() => setMessages((prev) => prev.filter((m) => m.id !== msg.id)))
                                          .catch((cause) => setError(cause instanceof Error ? cause.message : 'Delete failed.'))
                                      }
                                    >
                                      Delete
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                          <p className="mt-1 whitespace-pre-wrap">{msg.isDeleted ? 'Message deleted' : msg.content}</p>
                          {msg.reactions && msg.reactions.length > 0 ? (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {msg.reactions.map((r) => (
                                <Badge key={r.emoji} variant={r.reactedByMe ? 'info' : 'default'}>
                                  {r.emoji} {r.count}
                                </Badge>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>

                {replyTo || editingMsgId ? (
                  <div className="flex items-center justify-between rounded-lg bg-[var(--muted)] px-3 py-1.5 text-xs">
                    <span>
                      {editingMsgId
                        ? 'Editing message'
                        : `Replying to ${replyTo?.senderName}: ${replyTo?.content ?? ''}`}
                    </span>
                    <button
                      type="button"
                      className="underline"
                      onClick={() => {
                        setReplyTo(null);
                        setEditingMsgId(null);
                        if (editingMsgId) setComposerText('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : null}

                <form className="flex gap-2" onSubmit={(e) => void handleSendOrEdit(e)}>
                  <Input
                    placeholder={activeConv.broadcastOnly ? 'Announcement channel' : 'Type a message...'}
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                  />
                  <Button type="submit" size="sm" disabled={busy || !composerText.trim()}>
                    {editingMsgId ? 'Save' : 'Send'}
                  </Button>
                </form>
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

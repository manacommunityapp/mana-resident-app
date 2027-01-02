import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { createHubApi } from '@manacommunityapp/api-sdk';
import type { ChatContactSummary, ChatConversationSummary, ChatMessageSummary, SocialGroupSummary, SocialPostSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const hubApi = createHubApi(api);
type SocialTab = 'community' | 'inter-community' | 'groups' | 'chat';

export default function ResidentSocialPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<SocialTab>('community');
  const [posts, setPosts] = useState<SocialPostSummary[]>([]);
  const [groups, setGroups] = useState<SocialGroupSummary[]>([]);
  const [conversations, setConversations] = useState<ChatConversationSummary[]>([]);
  const [contacts, setContacts] = useState<ChatContactSummary[]>([]);
  const [showContacts, setShowContacts] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessageSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<'COMMUNITY' | 'PUBLIC'>('COMMUNITY');
  const [chatText, setChatText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'community') {
        const page = await hubApi.getFeed(undefined, 0, 20);
        setPosts(page.content ?? []);
      } else if (tab === 'inter-community') {
        const page = await hubApi.getInterCommunityFeed(0, 20);
        setPosts(page.content ?? []);
      } else if (tab === 'groups') {
        setGroups(await hubApi.getSocialGroups());
      } else {
        const [list, contactRows] = await Promise.all([
          hubApi.getConversations(),
          hubApi.getChatContacts().catch(() => [] as ChatContactSummary[]),
        ]);
        setConversations(list);
        setContacts(contactRows);
        if (list.length > 0 && selectedConvId === null) {
          setSelectedConvId(list[0].id);
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load social data.');
    } finally {
      setLoading(false);
    }
  }, [tab, selectedConvId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (tab !== 'chat' || selectedConvId === null) return;
    hubApi.getConversationMessages(selectedConvId)
      .then((rows) => {
        setMessages(rows);
        void hubApi.markChatRead(selectedConvId).catch(() => {});
        setConversations((prev) => prev.map((c) => (c.id === selectedConvId ? { ...c, unreadCount: 0 } : c)));
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load messages.'));
  }, [tab, selectedConvId]);

  async function submitPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await hubApi.createPost({
        title: title.trim() || undefined,
        content: content.trim(),
        type: 'GENERAL',
        visibility,
      });
      setTitle('');
      setContent('');
      setNotice('Post published.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish post.');
    } finally {
      setBusy(false);
    }
  }

  async function likePost(postId: number) {
    try {
      await hubApi.togglePostLike(postId);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update reaction.');
    }
  }

  async function joinGroup(groupId: number) {
    setBusy(true);
    setError('');
    try {
      await hubApi.joinSocialGroup(groupId);
      setNotice('Joined group.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not join group.');
    } finally {
      setBusy(false);
    }
  }

  async function sendChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedConvId || !chatText.trim()) return;
    setBusy(true);
    try {
      const sent = await hubApi.sendMessage(selectedConvId, chatText.trim());
      setMessages((cur) => [...cur, sent]);
      setChatText('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send message.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Community Social & Chat"
        description="Connect with neighbors, join community groups, browse inter-community updates, and chat."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />

      <div className="flex flex-wrap gap-2">
        {([
          ['community', 'Community feed'],
          ['inter-community', 'Inter-community feed'],
          ['groups', 'Groups'],
          ['chat', 'Chat'],
        ] as Array<[SocialTab, string]>).map(([key, label]) => (
          <Button key={key} size="sm" variant={tab === key ? 'primary' : 'outline'} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </div>

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {(tab === 'community' || tab === 'inter-community') ? (
        <>
          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Create a post</h2>
              <form className="space-y-3" onSubmit={submitPost}>
                <Input placeholder="Optional headline" value={title} onChange={(e) => setTitle(e.target.value)} />
                <Textarea required rows={3} placeholder="Share an update with your community or network..." value={content} onChange={(e) => setContent(e.target.value)} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <select className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" value={visibility} onChange={(e) => setVisibility(e.target.value as 'COMMUNITY' | 'PUBLIC')}>
                    <option value="COMMUNITY">Community only</option>
                    <option value="PUBLIC">Public (Inter-community network)</option>
                  </select>
                  <Button type="submit" size="sm" disabled={busy}>{busy ? 'Posting…' : 'Publish post'}</Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading feed" /></div> : posts.length === 0 ? (
            <EmptyState title="No posts yet" description="No posts are available in this feed right now." />
          ) : (
            <div className="space-y-3">
              {posts.map((post) => (
                <Card key={post.id}>
                  <CardContent className="space-y-2 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{post.title || post.authorName || 'Community post'}</span>
                        {post.official ? <Badge variant="success">Official</Badge> : null}
                        {post.visibility === 'PUBLIC' ? <Badge variant="info">Network</Badge> : null}
                      </div>
                      <span className="text-xs text-slate-500">{post.communityName || (post.createdAt ? new Date(post.createdAt).toLocaleString() : '')}</span>
                    </div>
                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{post.content}</p>
                    <div className="flex items-center gap-3 pt-1 text-xs text-slate-500">
                      <Button size="sm" variant="outline" onClick={() => void likePost(post.id)}>
                        Like ({post.likesCount ?? 0})
                      </Button>
                      <span>{post.commentsCount ?? 0} comments</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : null}

      {tab === 'groups' ? (
        loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading groups" /></div> : groups.length === 0 ? (
          <EmptyState title="No social groups" description="No community groups have been created yet." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {groups.map((group) => (
              <Card key={group.id}>
                <CardContent className="space-y-2 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-semibold">{group.name}</h2>
                    {group.category ? <Badge>{group.category}</Badge> : null}
                  </div>
                  <p className="text-sm text-slate-600">{group.description || 'Community interest group'}</p>
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs text-slate-500">{group.memberCount ?? 0} members</span>
                    <Button size="sm" variant="outline" disabled={busy || Boolean(group.joined)} onClick={() => void joinGroup(group.id)}>
                      {group.joined ? 'Joined' : 'Join group'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : null}

      {tab === 'chat' ? (
        loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading conversations" /></div> : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setShowContacts((v) => !v)}>
                  {showContacts ? 'Hide contacts' : 'New chat'}
                </Button>
                <Button size="sm" onClick={() => navigate('/chat')}>
                  Open Full Chat Workspace (/chat)
                </Button>
              </div>
            </div>

            {showContacts ? (
              <Card>
                <CardContent className="space-y-2 p-4">
                  <h3 className="text-sm font-semibold">Start a direct chat</h3>
                  {contacts.length === 0 ? (
                    <p className="text-xs text-slate-500">No contacts available.</p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {contacts.map((c) => (
                        <Button
                          key={c.id}
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void (async () => {
                              setBusy(true);
                              try {
                                const conv = await hubApi.startDirectChat(c.id);
                                setConversations((prev) => (prev.some((x) => x.id === conv.id) ? prev : [conv, ...prev]));
                                setSelectedConvId(conv.id);
                                setShowContacts(false);
                              } catch (cause) {
                                setError(cause instanceof Error ? cause.message : 'Could not start chat.');
                              } finally {
                                setBusy(false);
                              }
                            })()
                          }
                        >
                          {c.name}{c.isOnline ? ' ●' : ''}
                        </Button>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : null}

            {conversations.length === 0 ? (
              <EmptyState title="No conversations" description="Click New chat above or open the full /chat workspace to message community members." />
            ) : (
              <div className="grid gap-4 md:grid-cols-3">
                <Card>
                  <CardContent className="divide-y p-3">
                    {conversations.map((conv) => (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => setSelectedConvId(conv.id)}
                        className={`w-full px-3 py-2.5 text-left text-sm ${selectedConvId === conv.id ? 'bg-emerald-50 font-semibold text-emerald-900' : 'hover:bg-slate-50'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span>{conv.title || conv.contact?.name || `Conversation #${conv.id}`}</span>
                          {conv.unreadCount ? <Badge variant="info">{conv.unreadCount}</Badge> : null}
                        </div>
                        {conv.lastMessage ? <div className="truncate text-xs text-slate-500">{conv.lastMessage}</div> : null}
                      </button>
                    ))}
                  </CardContent>
                </Card>
                <Card className="md:col-span-2">
                  <CardContent className="space-y-3 p-4">
                    <div className="max-h-72 space-y-2 overflow-y-auto">
                      {messages.length === 0 ? <p className="text-sm text-slate-500">No messages in this thread yet.</p> : messages.map((msg) => (
                        <div key={msg.id} className="rounded-lg bg-slate-50 p-2.5 text-sm">
                          <span className="font-medium text-slate-800">{msg.senderName || 'Member'}: </span>
                          <span className="text-slate-700">{msg.content}</span>
                        </div>
                      ))}
                    </div>
                    <form className="flex gap-2" onSubmit={sendChat}>
                      <Input placeholder="Type a message..." value={chatText} onChange={(e) => setChatText(e.target.value)} />
                      <Button type="submit" size="sm" disabled={busy}>Send</Button>
                    </form>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )
      ) : null}
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MessageSquare, Send } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import { useProfilePictureViewer } from '../context/ProfilePictureViewerContext';
import { EASE_SMOOTH, SPRING_TACTILE } from '../components/common/MotionPrimitives';
import { FieldError } from '../components/common/ValidationMessage';
import { validateTextRule } from '../utils/validation';

const PLACEHOLDER_HANDLES = new Set(['member', 'syntonia']);

function isPlaceholderHandle(handle: string): boolean {
  const cleanHandle = handle.trim().replace(/^@+/, '');
  return !cleanHandle || PLACEHOLDER_HANDLES.has(cleanHandle.toLowerCase());
}

function getParticipantInitials(fullName: string, handle: string, fallback: string): string {
  if (!isPlaceholderHandle(handle)) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    if (parts.length === 1 && parts[0].length >= 2) {
      return parts[0].slice(0, 2).toUpperCase();
    }
  }
  const cleanFallback = fallback.trim();
  if (cleanFallback) return cleanFallback.slice(0, 2).toUpperCase();
  const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
  if (nameParts.length >= 2) {
    return `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase();
  }
  return (nameParts[0] || 'SY').slice(0, 2).toUpperCase();
}

function getParticipantProfilePath(
  handle: string,
  targetUserId: string | undefined,
  currentUserId: string | undefined,
  currentUsername: string
): string | null {
  if (isPlaceholderHandle(handle)) return null;
  const cleanHandle = handle.trim().replace(/^@+/, '');
  if (targetUserId && currentUserId && targetUserId === currentUserId) {
    return null;
  }
  const normalizedCurrent = currentUsername.trim().replace(/^@+/, '').toLowerCase();
  if (normalizedCurrent && cleanHandle.toLowerCase() === normalizedCurrent) {
    return null;
  }
  return `/u/${encodeURIComponent(cleanHandle)}`;
}

const ParticipantAvatar: React.FC<{
  name: string;
  initials: string;
  avatarUrl?: string;
  sizeClass: string;
  targetUserId?: string;
  participantHandle?: string;
}> = ({ name, initials, avatarUrl, sizeClass, targetUserId, participantHandle }) => {
  const { openProfilePictureViewer } = useProfilePictureViewer();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    setFailedUrl(null);
  }, [avatarUrl]);

  const showImage = Boolean(avatarUrl && failedUrl !== avatarUrl);

  const openViewer = (e: React.SyntheticEvent) => {
    if (!showImage || !avatarUrl) return;
    e.preventDefault();
    e.stopPropagation();
    openProfilePictureViewer({
      imageUrl: avatarUrl,
      alt: name,
      ownerUserId: targetUserId,
      ownerUsername: participantHandle,
      isOwn: false,
    });
  };

  return (
    <div
      role={showImage ? 'button' : undefined}
      tabIndex={showImage ? 0 : undefined}
      aria-label={showImage ? `View ${name} profile picture` : undefined}
      onClick={showImage ? openViewer : undefined}
      onKeyDown={
        showImage
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                openViewer(e);
              }
            }
          : undefined
      }
      className={`${sizeClass} rounded-full bg-[#0B1238] text-white flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden ${
        showImage ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''
      }`}
    >
      {showImage ? (
        <img
          src={avatarUrl}
          alt={name}
          onError={() => setFailedUrl(avatarUrl || null)}
          className="w-full h-full object-cover"
        />
      ) : (
        initials
      )}
    </div>
  );
};

export const MessagesPage: React.FC = () => {
  const { user, conversations, activeThreadId, setActiveThreadId, sendMessage } = useSyntonia();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string>('');
  const [sending, setSending] = useState(false);

  const locationState = location.state as { openConversationId?: string } | null;
  const requestedThreadId =
    searchParams.get('thread') || locationState?.openConversationId || null;

  const activeThreadIdRef = useRef(activeThreadId);
  activeThreadIdRef.current = activeThreadId;

  useEffect(() => {
    if (requestedThreadId) {
      if (activeThreadIdRef.current !== requestedThreadId) {
        setActiveThreadId(requestedThreadId);
      }
      return;
    }
    if (activeThreadIdRef.current !== null) {
      setActiveThreadId(null);
    }
  }, [requestedThreadId, setActiveThreadId]);

  const activeThread = activeThreadId
    ? conversations.find((c) => c.id === activeThreadId) || null
    : null;

  const handleSelectThread = (threadId: string) => {
    setDraftError('');
    setActiveThreadId(threadId);
    setSearchParams({ thread: threadId }, { replace: true });
  };

  const handleBackToInbox = () => {
    setDraftError('');
    setActiveThreadId(null);
    setSearchParams({}, { replace: true });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || sending) return;
    const check = validateTextRule('chatMessage', draft);
    if (!check.valid) {
      setDraftError(check.error || 'Enter a message to send.');
      return;
    }
    setDraftError('');
    setSending(true);
    try {
      await sendMessage(activeThread.id, check.cleanedText || draft.trim());
      setDraft('');
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : 'Unable to send message right now.';
      setDraftError(
        rawMessage.includes('Messaging is unavailable because one participant has blocked the other')
          ? 'Messaging is unavailable for this conversation.'
          : rawMessage
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display font-bold text-2xl text-[#0B1238]">Messages</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Share ideas. Create opportunities to grow.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[540px]">
        {/* Conversation List (Inbox) */}
        <aside
          className={`md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 divide-y divide-slate-100 ${
            activeThread ? 'hidden md:block' : 'block'
          }`}
        >
          {conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 space-y-1.5">
              <MessageSquare className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-700">No conversations yet</p>
              <p>Start a chat from a member profile or the Roommates directory.</p>
            </div>
          ) : (
            conversations.map((thread) => {
              const isSelected = activeThread?.id === thread.id;
              const isUnread = thread.unreadCount > 0;
              const lastMsg = thread.messages[thread.messages.length - 1];
              const previewText = isUnread
                ? 'Sent you a message'
                : lastMsg
                  ? lastMsg.text
                  : 'Start a conversation...';

              return (
                <motion.button
                  key={thread.id}
                  type="button"
                  whileTap={{ scale: 0.99 }}
                  onClick={() => handleSelectThread(thread.id)}
                  className="relative w-full text-left p-4 flex items-start gap-3 transition-colors cursor-pointer hover:bg-slate-50"
                >
                  {isSelected && (
                    <motion.span
                      layoutId="active-message-thread"
                      transition={SPRING_TACTILE}
                      className="absolute inset-0 bg-[#0509F9]/8 border-l-2 border-[#0509F9] pointer-events-none"
                    />
                  )}
                  <ParticipantAvatar
                    key={thread.id}
                    name={thread.participantName}
                    initials={getParticipantInitials(
                      thread.participantName,
                      thread.participantHandle,
                      thread.participantInitials
                    )}
                    avatarUrl={thread.participantAvatarUrl}
                    targetUserId={thread.targetUserId}
                    participantHandle={thread.participantHandle}
                    sizeClass="relative z-10 w-10 h-10"
                  />
                  <div className="relative z-10 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-sm truncate ${
                          isUnread ? 'font-bold text-[#0B1238]' : 'font-semibold text-slate-900'
                        }`}
                      >
                        {thread.participantName}
                      </p>
                      <span
                        className={`text-[11px] shrink-0 ${
                          isUnread ? 'font-semibold text-[#0509F9]' : 'text-slate-400'
                        }`}
                      >
                        {thread.lastTimestamp}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#0509F9] truncate">
                      {thread.contextLabel}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p
                        className={`text-xs truncate ${
                          isUnread ? 'font-semibold text-slate-800' : 'text-slate-500'
                        }`}
                      >
                        {previewText}
                      </p>
                      {isUnread && (
                        <motion.span
                          initial={{ scale: 0.7 }}
                          animate={{ scale: 1 }}
                          transition={SPRING_TACTILE}
                          className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#0509F9] text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0"
                        >
                          {thread.unreadCount}
                        </motion.span>
                      )}
                    </div>
                  </div>
                </motion.button>
              );
            })
          )}
        </aside>

        {/* Active Chat Screen */}
        <section
          className={`md:col-span-8 flex-col justify-between bg-[#F6F7FB] ${
            activeThread ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeThread ? (
            <>
              <div className="bg-white px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={handleBackToInbox}
                    aria-label="Back to inbox"
                    className="md:hidden w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200 shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <ParticipantAvatar
                    key={activeThread.id}
                    name={activeThread.participantName}
                    initials={getParticipantInitials(
                      activeThread.participantName,
                      activeThread.participantHandle,
                      activeThread.participantInitials
                    )}
                    avatarUrl={activeThread.participantAvatarUrl}
                    targetUserId={activeThread.targetUserId}
                    participantHandle={activeThread.participantHandle}
                    sizeClass="w-9 h-9"
                  />
                  <div className="min-w-0">
                    {(() => {
                      const profilePath = getParticipantProfilePath(
                        activeThread.participantHandle,
                        activeThread.targetUserId,
                        user.id,
                        user.username
                      );
                      return profilePath ? (
                        <Link
                          to={profilePath}
                          className="font-display font-semibold text-sm text-slate-900 hover:text-[#0509F9] hover:underline truncate block transition-colors"
                        >
                          {activeThread.participantName}
                        </Link>
                      ) : (
                        <p className="font-display font-semibold text-sm text-slate-900 truncate">
                          {activeThread.participantName}
                        </p>
                      );
                    })()}
                    <p className="text-xs text-slate-500 truncate">
                      {activeThread.participantHandle} · {activeThread.contextLabel}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[380px]">
                {activeThread.messages.length > 0 ? (
                  <AnimatePresence initial={false}>
                    {activeThread.messages.map((msg) => (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                        className={`flex flex-col ${
                          msg.sender === 'me' ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            msg.sender === 'me'
                              ? 'bg-[#0509F9] text-white'
                              : 'bg-white border border-slate-200 text-slate-800'
                          }`}
                        >
                          {msg.text}
                        </div>
                        <span className="text-[10px] text-slate-400 mt-1 px-1">
                          {msg.timestamp}
                        </span>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                ) : (
                  <div className="text-center py-12 text-xs text-slate-500">
                    <MessageSquare className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                    Send a message to start chatting with {activeThread.participantName}.
                  </div>
                )}
              </div>

              <form
                onSubmit={handleSend}
                className="bg-white p-3.5 border-t border-slate-200"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={draft}
                    disabled={sending}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (draftError) setDraftError('');
                    }}
                    placeholder={`Message ${activeThread.participantName}...`}
                    className="flex-1 h-10 px-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 focus:bg-white focus:border-[#0509F9] focus:outline-none text-sm disabled:opacity-60"
                  />
                  <motion.button
                    type="submit"
                    disabled={sending}
                    whileTap={{ scale: 0.95 }}
                    transition={SPRING_TACTILE}
                    className="h-10 px-4 rounded-xl bg-[#0509F9] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#0407d4] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sending ? 'Sending...' : 'Send'}</span>
                  </motion.button>
                </div>
                <FieldError message={draftError} />
              </form>
            </>
          ) : (
            <div className="p-8 text-center space-y-2 m-auto max-w-xs">
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 text-[#0509F9] flex items-center justify-center mx-auto shadow-xs">
                <MessageSquare className="w-5 h-5" />
              </div>
              <p className="font-display font-semibold text-sm text-[#0B1238]">
                Your Inbox
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Select a conversation from the list to view messages and reply.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

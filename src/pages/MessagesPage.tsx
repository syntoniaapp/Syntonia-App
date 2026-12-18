import React, { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import { EASE_SMOOTH, SPRING_TACTILE } from '../components/common/MotionPrimitives';
import { FieldError } from '../components/common/ValidationMessage';
import { validateTextRule } from '../utils/validation';

export const MessagesPage: React.FC = () => {
  const { conversations, activeThreadId, setActiveThreadId, sendMessage } = useSyntonia();
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string>('');
  const [sending, setSending] = useState(false);

  const activeThread =
    conversations.find((c) => c.id === activeThreadId) || conversations[0] || null;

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
      setDraftError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display font-bold text-2xl text-[#0B1238]">Messages</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Direct conversations with roommate matches and housing connections.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[540px]">
        {/* Conversation List */}
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 divide-y divide-slate-100">
          {conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 space-y-1.5">
              <MessageSquare className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-700">No conversations yet</p>
              <p>Start a chat from the Roommates directory to connect with potential roommates.</p>
            </div>
          ) : (
            conversations.map((thread) => {
              const isSelected = activeThread?.id === thread.id;
              const lastMsg = thread.messages[thread.messages.length - 1];
              return (
                <motion.button
                  key={thread.id}
                  type="button"
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setActiveThreadId(thread.id)}
                  className="relative w-full text-left p-4 flex items-start gap-3 transition-colors cursor-pointer hover:bg-slate-50"
                >
                  {isSelected && (
                    <motion.span
                      layoutId="active-message-thread"
                      transition={SPRING_TACTILE}
                      className="absolute inset-0 bg-[#0509F9]/8 border-l-2 border-[#0509F9] pointer-events-none"
                    />
                  )}
                  <div className="relative z-10 w-10 h-10 rounded-full bg-[#0B1238] text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {thread.participantInitials}
                  </div>
                  <div className="relative z-10 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm text-slate-900 truncate">
                        {thread.participantName}
                      </p>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {thread.lastTimestamp}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#0509F9] truncate">
                      {thread.contextLabel}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p className="text-xs text-slate-500 truncate">
                        {lastMsg ? lastMsg.text : 'Start a conversation...'}
                      </p>
                      {thread.unreadCount > 0 && (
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
        <section className="md:col-span-8 flex flex-col justify-between bg-[#F6F7FB]">
          {activeThread ? (
            <>
              <div className="bg-white px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#0B1238] text-white flex items-center justify-center text-xs font-bold">
                    {activeThread.participantInitials}
                  </div>
                  <div>
                    <p className="font-display font-semibold text-sm text-slate-900">
                      {activeThread.participantName}
                    </p>
                    <p className="text-xs text-slate-500">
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
            <div className="p-8 text-center text-sm text-slate-500 m-auto">
              Select a conversation or start one from the Roommates directory.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

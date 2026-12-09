import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@heroui/react/avatar";
import { Button } from "@heroui/react/button";
import clsx from "clsx";
import { Bot, ImagePlus, MessageCircle, Reply, Send, Users, X } from "lucide-react";

import DefaultLayout from "@/layouts/default";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/utils/api";
import { avatarUrl, formatDateTime } from "@/utils/format";
import { toastError } from "@/utils/toast";

interface ChatUser {
  id: number;
  username: string;
  avatar?: string | null;
  is_admin?: boolean;
  assistant?: boolean;
}

interface QuoteMessage {
  id: string;
  user: ChatUser;
  content: string;
  content_type: "text" | "image";
  created_at?: string;
}

interface ChatMessage {
  id: string;
  user: ChatUser;
  content: string;
  content_type: "text" | "image";
  reply_to?: QuoteMessage | null;
  created_at: string;
}

interface SocketPayload {
  type: "init" | "message" | "presence" | "error";
  messages?: ChatMessage[];
  message?: ChatMessage;
  online_count?: number;
  users?: ChatUser[];
  error?: string;
}

const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";
const siteBase = apiBase.replace(/\/api\/?$/, "");

function absoluteUrl(url: string) {
  if (/^https?:\/\//.test(url)) return url;
  return `${siteBase}${url.startsWith("/") ? url : `/${url}`}`;
}

function websocketUrl() {
  const token = localStorage.getItem("access_token") || "";
  return `${apiBase.replace(/^http/, "ws")}/chat/ws?token=${encodeURIComponent(token)}`;
}

function quoteText(message?: QuoteMessage | ChatMessage | null) {
  if (!message) return "";
  return message.content_type === "image" ? "[图片]" : message.content;
}

export default function ChatPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<ChatUser[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [text, setText] = useState("");
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [showUsers, setShowUsers] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [uploading, setUploading] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const assistantOnline = useMemo<ChatUser>(() => ({
    id: 0,
    username: "小助手",
    avatar: "",
    assistant: true,
  }), []);

  const mentionMatch = /(^|\s)@([^\s@]*)$/.exec(text);
  const mentionOptions = useMemo(() => {
    const query = (mentionMatch?.[2] || "").toLowerCase();
    const options = [assistantOnline, ...onlineUsers.filter((item) => item.id !== user?.id)];

    if (!mentionMatch) return [];
    return options.filter((item) => {
      const name = item.assistant ? "小助手" : item.username;
      return name.toLowerCase().includes(query);
    }).slice(0, 6);
  }, [assistantOnline, mentionMatch, onlineUsers, user?.id]);

  useEffect(() => {
    let closed = false;
    let retryTimer: number | undefined;

    const connect = () => {
      const socket = new WebSocket(websocketUrl());
      socketRef.current = socket;

      socket.onopen = () => setConnected(true);
      socket.onclose = () => {
        setConnected(false);
        if (!closed) retryTimer = window.setTimeout(connect, 1800);
      };
      socket.onerror = () => setConnected(false);
      socket.onmessage = (event) => {
        const payload = JSON.parse(event.data) as SocketPayload;

        if (payload.type === "init") {
          setMessages(payload.messages || []);
          setOnlineUsers(payload.users || []);
          setOnlineCount(payload.online_count || 0);
          return;
        }

        if (payload.type === "message" && payload.message) {
          setMessages((items) => [...items, payload.message!]);
          return;
        }

        if (payload.type === "presence") {
          setOnlineUsers(payload.users || []);
          setOnlineCount(payload.online_count || 0);
          return;
        }

        if (payload.type === "error") {
          toastError({ message: payload.error || "消息发送失败" });
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      socketRef.current?.close();
    };
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const sendMessage = (content: string, contentType: "text" | "image" = "text") => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      toastError({ message: "聊天室正在重连，请稍后再试" });
      return;
    }

    socket.send(JSON.stringify({
      content,
      content_type: contentType,
      reply_to_id: replyingTo?.id,
    }));
    setReplyingTo(null);
  };

  const mentionAssistant = () => {
    setText((value) => value.trimStart().startsWith("@小助手") ? value : `@小助手 ${value}`);
  };

  const insertMention = (target: ChatUser) => {
    const name = target.assistant ? "小助手" : target.username;
    setText((value) => {
      const match = /(^|\s)@([^\s@]*)$/.exec(value);
      if (!match) return `${value}@${name} `;

      const start = match.index + match[1].length;
      return `${value.slice(0, start)}@${name} `;
    });
  };

  const handleSubmit = () => {
    const content = text.trim();
    if (!content) return;
    sendMessage(content);
    setText("");
  };

  const handleImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const formData = new FormData();
    formData.append("image", file);

    setUploading(true);
    try {
      const { data } = await api.post("/chat/images", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      sendMessage(data.url, "image");
    } catch (err) {
      toastError(err, "图片发送失败");
    } finally {
      setUploading(false);
    }
  };

  return (
    <DefaultLayout>
      <div className="grid h-[calc(100vh-7.25rem)] min-h-[620px] gap-4 overflow-hidden lg:h-[calc(100vh-9rem)] lg:grid-cols-[1fr_280px]">
        <section className="glass flex min-h-0 flex-col overflow-hidden rounded-3xl border border-[var(--border)] shadow-[var(--shadow-md)]">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-3 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-default-50/70 dark:bg-default-100/20">
                <MessageCircle className="h-5 w-5 text-default-600" strokeWidth={1.9} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-sm font-semibold">公共频道</h1>
                  <span className={clsx("h-1.5 w-1.5 rounded-full", connected ? "bg-emerald-500" : "bg-zinc-400")} />
                </div>
                <p className="truncate text-[11px] text-default-500">@小助手 提问，回复消息可引用</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                className="hidden items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/15 dark:text-emerald-300 sm:inline-flex"
                type="button"
                onClick={mentionAssistant}
              >
                <Bot className="h-3.5 w-3.5" strokeWidth={2} />
                @小助手
              </button>
              <button
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[color-mix(in_oklab,var(--card)_84%,transparent)] px-3 py-1.5 text-xs font-medium text-default-600 backdrop-blur-xl lg:hidden"
                type="button"
                onClick={() => setShowUsers(true)}
              >
                <Users className="h-3.5 w-3.5" strokeWidth={2} />
                <span className="tabular-nums">{onlineCount}</span>
              </button>
              <div className="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[color-mix(in_oklab,var(--card)_84%,transparent)] px-3 py-1.5 text-xs text-default-600 backdrop-blur-xl lg:inline-flex">
                <Users className="h-3.5 w-3.5" strokeWidth={2} />
                <span className="tabular-nums">{onlineCount} 在线</span>
              </div>
            </div>
          </div>

          <div ref={listRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center">
                <div className="max-w-xs">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-default-50/70 dark:bg-default-100/20">
                    <MessageCircle className="h-5 w-5 text-default-500" strokeWidth={1.8} />
                  </div>
                  <h2 className="mt-3 text-sm font-semibold">还没有消息</h2>
                  <p className="mt-1 text-xs leading-5 text-default-500">发一条消息，或输入 @小助手 提问。</p>
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <ChatBubble
                  key={message.id}
                  isMine={message.user.id === user?.id}
                  message={message}
                  onPreviewImage={setPreviewImage}
                  onReply={() => setReplyingTo(message)}
                />
              ))
            )}
          </div>

          <div className="border-t border-[var(--border)] bg-[color-mix(in_oklab,var(--card)_76%,transparent)] p-3 backdrop-blur-xl sm:p-4">
            {replyingTo && (
              <div className="mb-2 flex items-start gap-2 rounded-2xl border border-[var(--border)] bg-default-50/70 px-3 py-2 dark:bg-default-100/20">
                <Reply className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-default-500" strokeWidth={2} />
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-[11px] font-medium text-default-600">回复 {replyingTo.user.username}</p>
                  <p className="truncate text-xs text-default-500">{quoteText(replyingTo)}</p>
                </div>
                <button aria-label="取消引用" className="rounded-full p-1 text-default-500 hover:bg-default-100" type="button" onClick={() => setReplyingTo(null)}>
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              </div>
            )}

            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-default-50/70 px-3 py-1.5 text-xs font-medium text-default-600 transition-colors hover:text-foreground dark:bg-default-100/20 sm:hidden"
                type="button"
                onClick={mentionAssistant}
              >
                <Bot className="h-3.5 w-3.5" />
                @小助手
              </button>
              <span className="ml-auto text-[11px] text-default-500">图片 ≤ 5MB</span>
            </div>

            <div className="flex items-end gap-2">
              <input ref={fileRef} accept="image/*" className="hidden" type="file" onChange={handleImage} />
              <Button
                aria-label="发送图片"
                isDisabled={uploading}
                isIconOnly
                size="md"
                variant="ghost"
                onPress={() => fileRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" strokeWidth={2} />
              </Button>
              <div className="relative flex-1">
                {mentionMatch && mentionOptions.length > 0 && (
                  <div className="glass absolute inset-x-0 bottom-[calc(100%+0.5rem)] z-20 overflow-hidden rounded-2xl border border-[var(--border)] shadow-[var(--shadow-lg)]">
                    <div className="border-b border-[var(--border)] px-3 py-2 text-[11px] font-medium text-default-500">
                      选择要 @ 的在线用户
                    </div>
                    <div className="max-h-56 overflow-y-auto p-1.5">
                      {mentionOptions.map((item) => (
                        <button
                          key={item.id}
                          className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-default-100/70 dark:hover:bg-default-100/20"
                          type="button"
                          onClick={() => insertMention(item)}
                        >
                          <Avatar size="sm">
                            <Avatar.Image
                              alt={item.username}
                              src={item.assistant ? avatarUrl("PaperShare AI") : avatarUrl(item.username, item.avatar)}
                            />
                            <Avatar.Fallback>{item.assistant ? "AI" : item.username.slice(0, 1)}</Avatar.Fallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">@{item.assistant ? "小助手" : item.username}</p>
                            <p className="text-[11px] text-default-500">{item.assistant ? "AI 助手" : "在线"}</p>
                          </div>
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <textarea
                  className="max-h-32 min-h-11 w-full resize-none rounded-2xl border border-[var(--border)] bg-[color-mix(in_oklab,var(--card)_88%,transparent)] px-4 py-3 text-sm leading-5 text-foreground outline-none backdrop-blur-xl placeholder:text-default-400 focus:border-sky-400/60"
                  placeholder="输入消息，或 @小助手 提问..."
                  rows={1}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      handleSubmit();
                    }
                  }}
                />
              </div>
              <Button isIconOnly size="md" variant="primary" onPress={handleSubmit}>
                <Send className="h-4 w-4" strokeWidth={2.3} />
              </Button>
            </div>
          </div>
        </section>

        <aside className="glass hidden min-h-0 overflow-hidden rounded-3xl border border-[var(--border)] shadow-[var(--shadow-sm)] lg:flex lg:flex-col">
          <UserList assistant={assistantOnline} onlineCount={onlineCount} users={onlineUsers} />
        </aside>


        {previewImage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setPreviewImage(null)}>
            <button
              aria-label="关闭大图"
              className="absolute right-4 top-4 rounded-full bg-white/12 p-2 text-white backdrop-blur-xl transition-colors hover:bg-white/20"
              type="button"
              onClick={() => setPreviewImage(null)}
            >
              <X className="h-5 w-5" strokeWidth={2} />
            </button>
            <img
              alt="聊天大图"
              className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-[var(--shadow-lg)]"
              src={absoluteUrl(previewImage)}
              onClick={(event) => event.stopPropagation()}
            />
          </div>
        )}

        {showUsers && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button aria-label="关闭在线用户" className="absolute inset-0 bg-black/25 backdrop-blur-sm" type="button" onClick={() => setShowUsers(false)} />
            <div className="glass absolute inset-x-0 bottom-0 max-h-[76vh] overflow-hidden rounded-t-3xl border border-[var(--border)] shadow-[var(--shadow-lg)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold">在线成员</h2>
                  <p className="text-xs text-default-500">当前 {onlineCount} 人在线</p>
                </div>
                <button aria-label="关闭" className="rounded-full p-2 text-default-500 hover:bg-default-100" type="button" onClick={() => setShowUsers(false)}>
                  <X className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
              <div className="max-h-[calc(76vh-4rem)] overflow-y-auto p-3">
                <OnlineUser user={assistantOnline} />
                {onlineUsers.map((item) => <OnlineUser key={item.id} user={item} />)}
              </div>
            </div>
          </div>
        )}
      </div>
    </DefaultLayout>
  );
}

function ChatBubble({
  message,
  isMine,
  onPreviewImage,
  onReply,
}: {
  message: ChatMessage;
  isMine: boolean;
  onPreviewImage: (url: string) => void;
  onReply: () => void;
}) {
  const isAssistant = Boolean(message.user.assistant);

  return (
    <div className={clsx("group flex gap-2.5 sm:gap-3", isMine && "flex-row-reverse")}>
      <Avatar className="mt-0.5 flex-shrink-0" size="sm">
        <Avatar.Image
          alt={message.user.username}
          src={isAssistant ? avatarUrl("PaperShare AI") : avatarUrl(message.user.username, message.user.avatar)}
        />
        <Avatar.Fallback>{isAssistant ? "AI" : message.user.username.slice(0, 1)}</Avatar.Fallback>
      </Avatar>
      <div className={clsx("max-w-[82%] sm:max-w-[76%]", isMine && "text-right")}>
        <div className={clsx("mb-1 flex items-center gap-2", isMine && "justify-end")}>
          <span className="text-xs font-medium text-foreground">{message.user.username}</span>
          <span className="hidden text-[10px] text-default-400 sm:inline">{formatDateTime(message.created_at)}</span>
        </div>
        <div
          className={clsx(
            "inline-block overflow-hidden rounded-2xl border px-3.5 py-2.5 text-left text-sm leading-6 shadow-[var(--shadow-sm)]",
            isMine
              ? "border-sky-400/30 bg-sky-500/12 text-foreground"
              : isAssistant
                ? "border-emerald-400/30 bg-emerald-500/10 text-foreground"
                : "border-[var(--border)] bg-[color-mix(in_oklab,var(--card)_88%,transparent)] text-foreground",
          )}
        >
          {message.reply_to && (
            <div className="mb-2 rounded-xl border border-[var(--border)] bg-black/[0.03] px-3 py-2 dark:bg-white/[0.04]">
              <p className="text-[11px] font-medium text-default-600">{message.reply_to.user.username}</p>
              <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-default-500">{quoteText(message.reply_to)}</p>
            </div>
          )}
          {message.content_type === "image" ? (
            <button
              className="block cursor-zoom-in overflow-hidden rounded-xl"
              type="button"
              onClick={() => onPreviewImage(message.content)}
            >
              <img
                alt="聊天图片"
                className="max-h-72 max-w-full object-contain transition-transform duration-200 hover:scale-[1.01]"
                src={absoluteUrl(message.content)}
              />
            </button>
          ) : (
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
          )}
        </div>
        <div className={clsx("mt-1 flex", isMine && "justify-end")}>
          <button
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-default-400 opacity-100 transition-colors hover:bg-default-100 hover:text-default-700 sm:opacity-0 sm:group-hover:opacity-100"
            type="button"
            onClick={onReply}
          >
            <Reply className="h-3 w-3" strokeWidth={2} />
            回复
          </button>
        </div>
      </div>
    </div>
  );
}

function UserList({ assistant, onlineCount, users }: { assistant: ChatUser; onlineCount: number; users: ChatUser[] }) {
  return (
    <>
      <div className="border-b border-[var(--border)] px-4 py-4">
        <h2 className="text-sm font-semibold">在线成员</h2>
        <p className="mt-1 text-xs text-default-500">当前 {onlineCount} 人在线</p>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
        <OnlineUser user={assistant} />
        {users.map((item) => <OnlineUser key={item.id} user={item} />)}
      </div>
    </>
  );
}

function OnlineUser({ user }: { user: ChatUser }) {
  return (
    <div className="flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-default-100/60 dark:hover:bg-default-100/20">
      <Avatar size="sm">
        <Avatar.Image
          alt={user.username}
          src={user.assistant ? avatarUrl("PaperShare AI") : avatarUrl(user.username, user.avatar)}
        />
        <Avatar.Fallback>{user.assistant ? "AI" : user.username.slice(0, 1)}</Avatar.Fallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-medium text-foreground">{user.username}</p>
          {user.assistant && <Bot className="h-3.5 w-3.5 text-emerald-500" strokeWidth={2} />}
        </div>
        <p className="text-[11px] text-default-500">{user.assistant ? "AI 助手" : "在线"}</p>
      </div>
      <span className="h-2 w-2 rounded-full bg-emerald-500" />
    </div>
  );
}

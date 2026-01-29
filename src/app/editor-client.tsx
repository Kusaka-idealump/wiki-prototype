"use client";

import { useEditorChange, useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import { useCallback, useEffect, useRef, useState } from "react";

type Article = {
  id: string;
  title: string;
  content: unknown[];
  createdAt: string;
  updatedAt: string;
};

const ARTICLES_KEY = "wiki-prototype:articles:v1";
const CURRENT_ID_KEY = "wiki-prototype:articles:current";
const LEGACY_STORAGE_KEY = "wiki-prototype:article:v1";
const LEGACY_ID_KEY = "wiki-prototype:article:id";
const AUTOSAVE_DELAY = 400;
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
const API_ENABLED = process.env.NEXT_PUBLIC_API_ENABLED === "true";

const formatTime = (value: Date) =>
  new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(value);

export default function EditorClient() {
  const editor = useCreateBlockNote();
  const [title, setTitle] = useState("");
  const [articles, setArticles] = useState<Article[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const titleRef = useRef(title);
  const currentIdRef = useRef<string | null>(null);
  const articlesRef = useRef<Article[]>([]);
  const isSwitchingRef = useRef(false);
  const hydratedRef = useRef(false);
  const saveTimeout = useRef<number | null>(null);
  const titleInputRef = useRef<HTMLTextAreaElement | null>(null);

  const syncArticles = useCallback((next: Article[]) => {
    articlesRef.current = next;
    setArticles(next);
    localStorage.setItem(ARTICLES_KEY, JSON.stringify(next));
  }, []);

  const resizeTitle = useCallback(() => {
    const element = titleInputRef.current;
    if (!element) return;
    element.style.height = "0px";
    element.style.height = `${element.scrollHeight}px`;
  }, []);

  const applyActiveArticle = useCallback(
    (article: Article) => {
      isSwitchingRef.current = true;
      setCurrentId(article.id);
      currentIdRef.current = article.id;
      localStorage.setItem(CURRENT_ID_KEY, article.id);
      setTitle(article.title);
      titleRef.current = article.title;
      setLastSaved(article.updatedAt ? new Date(article.updatedAt) : null);
      editor.replaceBlocks(editor.document, (article.content ?? []) as any);
      window.setTimeout(() => {
        isSwitchingRef.current = false;
      }, 0);
    },
    [editor]
  );

  const createLocalArticle = useCallback(
    (seed?: Partial<Article>) => {
      const now = new Date().toISOString();
      const article: Article = {
        id:
          seed?.id ??
          (typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `local-${Date.now()}`),
        title: seed?.title ?? "",
        content: seed?.content ?? [],
        createdAt: seed?.createdAt ?? now,
        updatedAt: seed?.updatedAt ?? now,
      };
      const next = [article, ...articlesRef.current];
      syncArticles(next);
      applyActiveArticle(article);
      return article;
    },
    [applyActiveArticle, syncArticles]
  );

  const deleteLocalArticle = useCallback(
    (id: string) => {
      const next = articlesRef.current.filter((article) => article.id !== id);
      syncArticles(next);
      if (next.length > 0) {
        applyActiveArticle(next[0]);
      } else {
        createLocalArticle();
      }
    },
    [applyActiveArticle, createLocalArticle, syncArticles]
  );

  const persist = useCallback(
    (content: unknown[]) => {
      if (!hydratedRef.current || isSwitchingRef.current) return;
      const activeId = currentIdRef.current;
      if (!activeId) return;
      const now = new Date();
      const normalizedTitle = titleRef.current.trim() || "Untitled";
      const nextArticles = articlesRef.current.map((article) =>
        article.id === activeId
          ? {
              ...article,
              title: normalizedTitle,
              content,
              updatedAt: now.toISOString(),
            }
          : article
      );
      syncArticles(nextArticles);
      setLastSaved(now);
    },
    [syncArticles]
  );

  const schedulePersist = useCallback(
    (content: unknown[]) => {
      if (saveTimeout.current) {
        window.clearTimeout(saveTimeout.current);
      }
      saveTimeout.current = window.setTimeout(() => {
        persist(content);
      }, AUTOSAVE_DELAY);
    },
    [persist]
  );

  useEffect(() => {
    titleRef.current = title;
    resizeTitle();
  }, [title, resizeTitle]);

  useEffect(() => {
    const storedList = localStorage.getItem(ARTICLES_KEY);
    let parsedArticles: Article[] = [];
    if (storedList) {
      try {
        parsedArticles = JSON.parse(storedList) as Article[];
      } catch {
        parsedArticles = [];
      }
    } else {
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        try {
          const parsedLegacy = JSON.parse(legacy) as Omit<Article, "id">;
          const legacyId =
            localStorage.getItem(LEGACY_ID_KEY) ??
            (typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `local-${Date.now()}`);
          parsedArticles = [
            {
              id: legacyId,
              title: parsedLegacy.title ?? "",
              content: parsedLegacy.content ?? [],
              createdAt:
                parsedLegacy.createdAt ?? new Date().toISOString(),
              updatedAt:
                parsedLegacy.updatedAt ?? new Date().toISOString(),
            },
          ];
        } catch {
          parsedArticles = [];
        }
      }
    }

    if (parsedArticles.length === 0) {
      createLocalArticle();
      hydratedRef.current = true;
      return;
    }

    syncArticles(parsedArticles);
    const storedCurrentId = localStorage.getItem(CURRENT_ID_KEY);
    const activeArticle =
      parsedArticles.find((article) => article.id === storedCurrentId) ??
      parsedArticles[0];
    applyActiveArticle(activeArticle);
    hydratedRef.current = true;
  }, [applyActiveArticle, createLocalArticle, syncArticles]);

  useEditorChange(
    (nextEditor) => {
      if (!hydratedRef.current || isSwitchingRef.current) return;
      schedulePersist(nextEditor.document);
    },
    editor
  );

  useEffect(() => {
    if (!hydratedRef.current || isSwitchingRef.current) return;
    schedulePersist(editor.document);
  }, [title, editor, schedulePersist]);

  useEffect(() => {
    return () => {
      if (saveTimeout.current) {
        window.clearTimeout(saveTimeout.current);
      }
    };
  }, []);

  const getPayload = useCallback(
    () => ({
      id: currentIdRef.current ?? "unknown",
      title: titleRef.current.trim() || "Untitled",
      content: editor.document as unknown[],
    }),
    [editor]
  );

  const handleRequest = useCallback(
    async (
      action: "create" | "update" | "delete" | "publish",
      overridePayload?: ReturnType<typeof getPayload>
    ) => {
      const payload = overridePayload ?? getPayload();
      const method =
        action === "create"
          ? "POST"
          : action === "update"
          ? "PUT"
          : action === "delete"
          ? "DELETE"
          : "POST";
      const path =
        action === "create"
          ? "/documents"
          : action === "publish"
          ? `/documents/${payload.id}/publish`
          : `/documents/${payload.id}`;
      const body = action === "delete" ? undefined : payload;

      console.log("[request]", action, { method, path, body: body ?? null });

      if (!API_ENABLED) return;

      try {
        const response = await fetch(`${API_BASE_URL}${path}`, {
          method,
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
        });
        const text = await response.text();
        console.log("[response]", action, response.status, text);
      } catch (error) {
        console.error("[request:error]", action, error);
      }
    },
    [getPayload]
  );

  const handleCreate = useCallback(() => {
    const created = createLocalArticle();
    void handleRequest("create", {
      id: created.id,
      title: created.title,
      content: created.content,
    });
  }, [createLocalArticle, handleRequest]);

  const handleDelete = useCallback(() => {
    const payload = getPayload();
    void handleRequest("delete", payload);
    if (currentIdRef.current) {
      deleteLocalArticle(currentIdRef.current);
    }
  }, [deleteLocalArticle, getPayload, handleRequest]);

  const handleSelect = useCallback(
    (id: string) => {
      const article = articlesRef.current.find((item) => item.id === id);
      if (!article) return;
      applyActiveArticle(article);
    },
    [applyActiveArticle]
  );

  return (
    <div className="min-h-screen">
      <main className="relative mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-6 pb-24 pt-16 sm:px-10 lg:flex-row lg:items-start lg:pt-20">
        <aside className="w-full shrink-0 rounded-3xl border border-[#efe6da] bg-white/60 p-5 shadow-sm backdrop-blur lg:max-w-[260px]">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.2em] text-[#9b938a]">
            Articles
            <span className="rounded-full bg-[#f1eadf] px-2 py-1 text-[0.65rem] text-[#7d746c]">
              {articles.length}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCreate}
            className="mt-4 w-full rounded-2xl border border-[#e5ded3] bg-white px-3 py-2 text-sm font-medium text-[#5f564d] transition hover:border-[#cbbcae] hover:text-[#3e3630]"
          >
            New article
          </button>
          <div className="mt-4 flex max-h-[420px] flex-col gap-2 overflow-auto pr-1">
            {articles.map((article) => (
              <button
                key={article.id}
                type="button"
                onClick={() => handleSelect(article.id)}
                className={`w-full rounded-2xl border px-3 py-3 text-left transition ${
                  article.id === currentId
                    ? "border-[#d7c7b6] bg-[#f6efe5] text-[#2d2721]"
                    : "border-transparent bg-white/70 text-[#6f675f] hover:border-[#e6dacd]"
                }`}
              >
                <div className="text-sm font-semibold">
                  {article.title.trim() || "Untitled"}
                </div>
                <div className="mt-1 text-xs text-[#a29c95]">
                  {new Date(article.updatedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}
                </div>
              </button>
            ))}
          </div>
        </aside>

        <section className="flex-1">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 text-[0.7rem] uppercase tracking-[0.28em] text-[#8c857e]">
              <span className="h-2 w-2 rounded-full bg-[#c7a26d]" />
              Local draft
              {lastSaved ? (
                <span className="text-[0.68rem] normal-case tracking-normal text-[#a29c95]">
                  Saved {formatTime(lastSaved)}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <button
                type="button"
                onClick={handleCreate}
                className="rounded-full border border-[#e5ded3] bg-white/70 px-3 py-1 text-[#6f675f] transition hover:border-[#cbbcae] hover:text-[#3e3630]"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => void handleRequest("update")}
                className="rounded-full border border-[#e5ded3] bg-white/70 px-3 py-1 text-[#6f675f] transition hover:border-[#cbbcae] hover:text-[#3e3630]"
              >
                Update
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="rounded-full border border-[#e5ded3] bg-white/70 px-3 py-1 text-[#6f675f] transition hover:border-[#cbbcae] hover:text-[#3e3630]"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => void handleRequest("publish")}
                className="rounded-full bg-[#1f1a14] px-4 py-1 text-[#f7efe5] transition hover:bg-[#2f261e]"
              >
                Publish
              </button>
            </div>
          </div>

          <textarea
            ref={titleInputRef}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Untitled"
          rows={1}
          className="title-input mt-6 w-full resize-none bg-transparent pb-1 pt-2 text-[2.75rem] font-semibold leading-[1.12] text-[#201f1c] placeholder:text-[#c2bbb2] focus:outline-none sm:text-[3.25rem]"
        />

          <div className="mt-6 h-px w-full bg-gradient-to-r from-transparent via-[#e5ded3] to-transparent" />

          <div className="editor-shell mt-8 w-full">
            <BlockNoteView editor={editor} className="min-h-[60vh]" />
          </div>
        </section>
      </main>
    </div>
  );
}

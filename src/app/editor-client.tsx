"use client";

import type { Block } from "@blocknote/core";
import { useEditorChange, useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import { useCallback, useEffect, useRef, useState } from "react";

type StoredArticle = {
  title: string;
  content: Block[];
  createdAt: string;
  updatedAt: string;
};

const STORAGE_KEY = "wiki-prototype:article:v1";
const AUTOSAVE_DELAY = 400;

const formatTime = (value: Date) =>
  new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(value);

export default function EditorClient() {
  const editor = useCreateBlockNote();
  const [title, setTitle] = useState("");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const titleRef = useRef(title);
  const createdAtRef = useRef<string | null>(null);
  const hydratedRef = useRef(false);
  const saveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleInputRef = useRef<HTMLTextAreaElement | null>(null);

  const resizeTitle = useCallback(() => {
    const element = titleInputRef.current;
    if (!element) return;
    element.style.height = "0px";
    element.style.height = `${element.scrollHeight}px`;
  }, []);

  const persist = useCallback((content: Block[]) => {
    if (!hydratedRef.current) return;
    const now = new Date();
    const normalizedTitle = titleRef.current.trim() || "Untitled";
    const payload: StoredArticle = {
      title: normalizedTitle,
      content,
      createdAt: createdAtRef.current ?? now.toISOString(),
      updatedAt: now.toISOString(),
    };

    createdAtRef.current = payload.createdAt;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    setLastSaved(now);
  }, []);

  const schedulePersist = useCallback(
    (content: Block[]) => {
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
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as StoredArticle;
        if (parsed?.content?.length) {
          editor.replaceBlocks(editor.document, parsed.content);
        }
        setTitle(parsed?.title ?? "");
        createdAtRef.current = parsed?.createdAt ?? null;
        if (parsed?.updatedAt) {
          setLastSaved(new Date(parsed.updatedAt));
        }
      } catch {
        createdAtRef.current = new Date().toISOString();
      }
    } else {
      createdAtRef.current = new Date().toISOString();
    }
    hydratedRef.current = true;
  }, [editor]);

  useEditorChange(
    (nextEditor) => {
      if (!hydratedRef.current) return;
      schedulePersist(nextEditor.document);
    },
    editor
  );

  useEffect(() => {
    if (!hydratedRef.current) return;
    schedulePersist(editor.document);
  }, [title, editor, schedulePersist]);

  useEffect(() => {
    return () => {
      if (saveTimeout.current) {
        window.clearTimeout(saveTimeout.current);
      }
    };
  }, []);

  return (
    <div className="min-h-screen">
      <main className="relative mx-auto flex w-full max-w-[780px] flex-col px-6 pb-24 pt-16 sm:px-10 sm:pt-20">
        <div className="flex flex-wrap items-center gap-3 text-[0.7rem] uppercase tracking-[0.28em] text-[#8c857e]">
          <span className="h-2 w-2 rounded-full bg-[#c7a26d]" />
          Local draft
          {lastSaved ? (
            <span className="text-[0.68rem] normal-case tracking-normal text-[#a29c95]">
              Saved {formatTime(lastSaved)}
            </span>
          ) : null}
        </div>

        <textarea
          ref={titleInputRef}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Untitled"
          rows={1}
          className="title-input mt-6 w-full resize-none bg-transparent text-[2.75rem] font-semibold leading-[1.05] text-[#201f1c] placeholder:text-[#c2bbb2] focus:outline-none sm:text-[3.25rem]"
        />

        <div className="mt-6 h-px w-full bg-gradient-to-r from-transparent via-[#e5ded3] to-transparent" />

        <div className="editor-shell mt-8 w-full">
          <BlockNoteView editor={editor} className="min-h-[60vh]" />
        </div>
      </main>
    </div>
  );
}

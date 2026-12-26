"use client";

import { useEffect, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import * as Y from "yjs";
import { Bold, Italic, Heading2, List, ListOrdered, Quote, Table as TableIcon, Save } from "lucide-react";
import { Button } from "@/components/ui/primitives";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function DocEditor({
  initialHtml,
  onSave,
  saving = false,
}: {
  initialHtml: string;
  onSave: (payload: { html: string; text: string; yjsUpdateBase64: string }) => Promise<void> | void;
  saving?: boolean;
}) {
  const [ydoc] = useState(() => new Y.Doc());

  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false, autolink: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: initialHtml,
    immediatelyRender: false,
    onUpdate: ({ editor: ed }) => {
      const yText = ydoc.getText("content");
      ydoc.transact(() => {
        yText.delete(0, yText.length);
        yText.insert(0, ed.getHTML());
      });
    },
  });

  useEffect(() => {
    if (editor && initialHtml !== editor.getHTML()) {
      editor.commands.setContent(initialHtml, { emitUpdate: false });
    }
  }, [editor, initialHtml]);

  if (!editor) {
    return <div className="h-72 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />;
  }

  function handleSave() {
    if (!editor) return;
    const update = Y.encodeStateAsUpdate(ydoc);
    void onSave({
      html: editor.getHTML(),
      text: editor.getText(),
      yjsUpdateBase64: bytesToBase64(update),
    });
  }

  return (
    <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border-default)] px-3 py-2">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          aria-label="Bold"
          className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          aria-label="Italic"
          className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
        >
          <Italic className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          aria-label="Heading"
          className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
        >
          <Heading2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          aria-label="Bullet list"
          className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          aria-label="Numbered list"
          className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          aria-label="Quote"
          className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
        >
          <Quote className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() =>
            editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
          }
          aria-label="Insert table"
          className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
        >
          <TableIcon className="h-4 w-4" />
        </button>
        <Button size="sm" className="ml-auto" onClick={handleSave} disabled={saving}>
          <Save className="h-3.5 w-3.5" />
          {saving ? "Saving..." : "Save & snapshot"}
        </Button>
      </div>
      <div className="p-4">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

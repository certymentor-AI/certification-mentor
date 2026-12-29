'use client';
import {
  Bold,
  Italic,
  Heading2,
  List,
  Code,
  Link2,
  Undo2,
  ImagePlus,
} from 'lucide-react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import Image from '@tiptap/extension-image';
import { useState } from 'react';

const LocalImage = Image.extend({
  renderHTML({ HTMLAttributes: attrs }) {
    if (!/^\/api\/media\/file\/[^/]+$/.test(attrs.src))
      return ['span', {}, 'Unsupported image'];
    return ['img', { src: attrs.src, alt: attrs.alt ?? '' }];
  },
});
export function Lesson({
  body,
  readonly,
  change,
}: {
  body: string;
  readonly: boolean;
  change: (value: string) => void;
}) {
  const [error, setError] = useState('');
  const editor = useEditor({
    immediatelyRender: false,
    editable: !readonly,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      Markdown,
      LocalImage,
    ],
    content: body,
    contentType: 'markdown',
    onUpdate: ({ editor }) => change(editor.getMarkdown()),
  });
  async function upload(file?: File) {
    if (!file || !editor) return;
    const alt = window.prompt('Describe the image for readers');
    if (!alt?.trim()) return;
    const form = new FormData();
    form.append('file', file);
    form.append('_payload', JSON.stringify({ alt }));
    try {
      const response = await fetch('/api/media', {
        method: 'POST',
        body: form,
      });
      const result = await response.json();
      if (!response.ok)
        throw Error(result.errors?.[0]?.message || 'Upload failed');
      editor
        .chain()
        .focus()
        .setImage({
          src: '/api/media/file/' + encodeURIComponent(result.doc.filename),
          alt,
        })
        .run();
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="cm-lesson">
      {editor && !readonly && (
        <div className="cm-tools">
          <button
            title="Bold"
            aria-label="Bold"
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold size={18} aria-hidden="true" />
          </button>
          <button
            title="Italic"
            aria-label="Italic"
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic size={18} aria-hidden="true" />
          </button>
          <button
            title="Heading"
            aria-label="Heading"
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 2 }).run()
            }
          >
            <Heading2 size={18} aria-hidden="true" />
          </button>
          <button
            title="Bulleted list"
            aria-label="Bulleted list"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List size={18} aria-hidden="true" />
          </button>
          <button
            title="Code block"
            aria-label="Code block"
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          >
            <Code size={18} aria-hidden="true" />
          </button>
          <button
            title="Insert link"
            aria-label="Insert link"
            onClick={() => {
              const href = window.prompt('HTTPS link');
              if (href?.startsWith('https://'))
                editor
                  .chain()
                  .focus()
                  .extendMarkRange('link')
                  .setLink({ href })
                  .run();
            }}
          >
            <Link2 size={18} aria-hidden="true" />
          </button>
          <button
            title="Undo"
            aria-label="Undo"
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Undo2 size={18} aria-hidden="true" />
          </button>
          <label className="cm-upload">
            <ImagePlus size={18} aria-hidden="true" /> Image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                upload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <EditorContent editor={editor} />
    </div>
  );
}

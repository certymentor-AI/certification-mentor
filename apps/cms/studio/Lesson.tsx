'use client';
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
            aria-label="Bold"
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <b>B</b>
          </button>
          <button
            aria-label="Italic"
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <i>I</i>
          </button>
          <button
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 2 }).run()
            }
          >
            H2
          </button>
          <button
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            • List
          </button>
          <button
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          >
            Code
          </button>
          <button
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
            Link
          </button>
          <button onClick={() => editor.chain().focus().undo().run()}>
            Undo
          </button>
          <label className="cm-upload">
            + Image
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

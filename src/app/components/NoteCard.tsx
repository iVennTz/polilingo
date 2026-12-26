import { paragraphs } from '../../content/paragraphs';
import type { GrammarNote } from '../../content/schema';

export function NoteCard({ note }: { note: GrammarNote }) {
  return (
    <article className="note">
      <h2>{note.titleEs}</h2>
      {paragraphs(note.bodyEs).map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <ul>
        {note.examples.map((example) => (
          <li key={example.it}>
            <span lang="it">{example.it}</span>
            <br />
            {example.es}
          </li>
        ))}
      </ul>
    </article>
  );
}

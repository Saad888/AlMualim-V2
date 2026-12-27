import { useEffect, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, Header, Input, Label } from 'semantic-ui-react';
import { Arrow, FullPageLoader, ListLink, NoteItem, Panel, PdfViewer } from '../components/common';
import { allTopics, findSurah, historyNotes, loadLibrary, orderedProphets, searchNotes, surahs } from '../lib/library';
import titleCase from '../lib/titleCase';
import home from '../styles/Home.module.css';
import styles from '../styles/Lists.module.css';

const WithLibrary = ({ children }) => {
  const [library, setLibrary] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => { loadLibrary().then(setLibrary, () => setFailed(true)); }, []);

  if (failed) return (
    <Panel>
      <Header as="h1">The notes couldn’t be loaded</Header>
      <p>Please check your connection and try again.</p>
      <Button color="green" onClick={() => window.location.reload()}>Try again</Button>
    </Panel>
  );
  if (!library) return <FullPageLoader />;
  return children(library);
};

const NoteList = ({ title, notes }) => (
  <Panel>
    <Header as="h1">{title}</Header>
    {notes.map(n => <NoteItem note={n} key={n.id} />)}
    {notes.length === 0 && <p>No notes found.</p>}
  </Panel>
);

export const Home = () => (
  <div className={home.home}><img src="/static/img/Title.svg" alt="AlMualim" className={home.title} /></div>
);

export const SurahList = () => (
  <WithLibrary>{({ notes }) => (
    <Panel>
      <Header as="h1">Notes By Surah</Header>
      {surahs.filter(s => notes.some(n => n.surah === s.id)).map(s => (
        <Link key={s.id} to={`/surah/${s.id}`} className={`${styles.list} ${styles.surah_list}`}>
          <div className={styles.surah_id}>{s.id}</div>
          <div className={styles.surah_name}>{s.complexName} ({s.englishName})</div>
          <div className={styles.surah_name_mobile}>{s.complexName}</div>
          <div className={styles.surah_arabic} lang="ar">{s.arabicName}</div>
          <Arrow />
        </Link>
      ))}
    </Panel>
  )}</WithLibrary>
);

export const Surah = () => {
  const surah = findSurah(useParams().id);
  if (!surah) return <Navigate to="/surah" replace />;
  return (
    <WithLibrary>{({ notes }) => {
      const mine = notes.filter(n => n.surah === surah.id);
      const rukus = [...new Set(mine.map(n => n.ruku))].sort((a, b) => a - b);
      return (
        <Panel>
          <Header as="h1">{surah.complexName} ({surah.englishName})</Header>
          {rukus.map(ruku => (
            <div key={ruku}>
              <div className={styles.surah_ruku_title}>{ruku ? `Ruku ${ruku}` : 'General Notes'}</div>
              {mine.filter(n => n.ruku === ruku).map(n => <NoteItem note={n} key={n.id} />)}
            </div>
          ))}
          {mine.length === 0 && <p>No notes found.</p>}
        </Panel>
      );
    }}</WithLibrary>
  );
};

export const ProphetList = () => (
  <WithLibrary>{library => (
    <Panel>
      <Header as="h1">Notes By Prophets</Header>
      {orderedProphets(library).map(p => <ListLink key={p} to={`/prophets/${encodeURIComponent(p)}`} label={titleCase(p)} />)}
    </Panel>
  )}</WithLibrary>
);

export const Prophet = () => {
  const { name } = useParams();
  return <WithLibrary>{({ notes }) => <NoteList title={titleCase(name)} notes={notes.filter(n => n.prophets.includes(name))} />}</WithLibrary>;
};

export const TopicList = () => (
  <WithLibrary>{({ notes }) => (
    <Panel>
      <Header as="h1">Notes By Topics</Header>
      {allTopics(notes).map(t => <ListLink key={t} to={`/topics/${encodeURIComponent(t)}`} label={titleCase(t)} />)}
    </Panel>
  )}</WithLibrary>
);

export const Topic = () => {
  const { name } = useParams();
  return <WithLibrary>{({ notes }) => <NoteList title={titleCase(name)} notes={notes.filter(n => n.topics.includes(name))} />}</WithLibrary>;
};

export const History = () => (
  <WithLibrary>{({ notes }) => <NoteList title="Notes By History" notes={historyNotes(notes)} />}</WithLibrary>
);

export const Search = () => {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const [text, setText] = useState(query);
  const submit = (e) => { e.preventDefault(); setParams(text.trim() ? { q: text.trim() } : {}); };

  return (
    <WithLibrary>{({ notes }) => {
      const results = searchNotes(notes, query);
      return (
        <Panel>
          <Header as="h1">Search Notes</Header>
          <form onSubmit={submit}>
            <Input
              action={{ color: 'green', labelPosition: 'right', icon: 'search', content: 'Search', type: 'submit' }}
              value={text} onChange={e => setText(e.target.value)} placeholder="Search" aria-label="Search notes"
              style={{ width: '100%', marginBottom: 5 }}
            />
          </form>
          {query && <Header as="h2">Results</Header>}
          {results.map(n => <NoteItem note={n} key={n.id} />)}
          {query && results.length === 0 && <p>No notes found for “{query}”.</p>}
        </Panel>
      );
    }}</WithLibrary>
  );
};

export const Note = () => {
  const { id } = useParams();
  return (
    <WithLibrary>{({ notes }) => {
      const note = notes.find(n => n.id === id);
      if (!note) return <NoteList title="These notes are no longer available" notes={[]} />;
      const surah = findSurah(note.surah);
      return (
        <Panel>
          <Header as="h1">{titleCase(note.title)}{surah && ` - ${surah.complexName} (${surah.englishName})`}</Header>
          <div style={{ fontSize: 16, marginBottom: 10 }}>{note.description}</div>
          <div className="toolbar">
            <div>{[...note.topics, ...note.prophets].map(t => <Label size="large" key={t}>{titleCase(t)}</Label>)}</div>
            <Button as="a" href={note.file} target="_blank" rel="noreferrer" color="green">Open</Button>
          </div>
          <PdfViewer src={note.file} />
        </Panel>
      );
    }}</WithLibrary>
  );
};

export const About = () => (
  <Panel>
    <Header as="h1">About</Header>
    <p>Uzma Jabeen has a masters in Islamic Studies from Punjab University Lahore, and was awarded the Bagum Afzal Hussain Gold Medal and Silver Medal from her university.</p>
    <p>She also has a masters in Arabic Literature from the same university.</p>
    <p>She taught a masters level program of Islamic Studies at Garden College in Lahore for two years. After that, she taught Islamic Studies at F-7/2 Girls College in Islamabad. After moving to Canada, she continues to teach many students through her notes.</p>
    <p><i>“These notes are part of my life journey in learning about Islam”</i></p>
    <p style={{ marginTop: 100 }}>Website designed and developed by <a href="https://teraflare.dev">Teraflare Development Inc.</a></p>
  </Panel>
);

import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { List, arrayMove } from 'react-movable';
import { Button, Confirm, Container, Grid, Header, Segment, Table } from 'semantic-ui-react';
import NoteForm from '../components/NoteForm';
import { FullPageLoader, Panel, PdfViewer } from '../components/common';
import * as api from '../lib/adminApi';
import { getToken, logout } from '../lib/auth';
import { allTopics, findSurah, historyNotes, orderedProphets } from '../lib/library';
import titleCase from '../lib/titleCase';
import styles from '../styles/Reorder.module.css';
import Stats from './stats';

// Admin pages read through the API, so they always show the latest saved version.
const WithLibrary = ({ children }) => {
  const [library, setLibrary] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api.getLibrary().then(setLibrary, setError); }, []);
  if (error) return <Panel><Header as="h1">Something went wrong</Header><p role="alert">{error.message}</p></Panel>;
  return library ? children(library) : <FullPageLoader />;
};

const useSaver = () => {
  const [saving, setSaving] = useState(false);
  const save = async (action, message, after) => {
    setSaving(true);
    try {
      await action();
      alert(message);
      after();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };
  return [saving, save];
};

const tagText = (tags) => tags.map(titleCase).join(', ');

const NotesTable = () => (
  <WithLibrary>{({ notes }) => (
    <Container>
      <Header as="h1">All Notes</Header>
      <Segment inverted>
        <Button as={Link} to="/admin/add" color="green">Add</Button>
        <Button as={Link} to="/admin/reorder/prophets">Re-order Prophets</Button>
        <Button as={Link} to="/admin/reorder/history">Re-order History Notes</Button>
        <Button as={Link} to="/admin/visitors">Visitors</Button>
        <Button color="red" onClick={logout}>Log Out</Button>
      </Segment>
      <Segment inverted>
        <Table celled>
          <Table.Header><Table.Row>
            {['Title', 'Surah', 'Topics', 'Prophets', 'History', 'Edit'].map(h => <Table.HeaderCell key={h}>{h}</Table.HeaderCell>)}
          </Table.Row></Table.Header>
          <Table.Body>
            {notes.map(n => (
              <Table.Row key={n.id}>
                <Table.Cell>{titleCase(n.title)}</Table.Cell>
                <Table.Cell>{findSurah(n.surah)?.name}</Table.Cell>
                <Table.Cell>{tagText(n.topics)}</Table.Cell>
                <Table.Cell>{tagText(n.prophets)}</Table.Cell>
                <Table.Cell>{n.isHistory ? 'Yes' : 'No'}</Table.Cell>
                <Table.Cell collapsing><Button as={Link} to={`/admin/edit/${n.id}`} color="green">Edit</Button></Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </Segment>
    </Container>
  )}</WithLibrary>
);

const Editor = ({ library, note }) => {
  const navigate = useNavigate();
  const [pdf, setPdf] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, save] = useSaver();
  const preview = useMemo(() => pdf && URL.createObjectURL(pdf), [pdf]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const choose = (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf') return alert('Please choose a PDF file.');
    setPdf(file);
  };
  const back = () => navigate('/admin');
  const submit = (values) => save(async () => {
    const file = pdf ? await api.uploadPdf(pdf) : note.file;
    await (note ? api.updateNote(note.id, { ...values, file }) : api.createNote({ ...values, file }));
  }, note ? 'Notes updated.' : 'Notes added.', back);
  const src = preview ?? note?.file;

  return (
    <Container>
      <FullPageLoader active={saving} />
      <div className="toolbar">
        <Header as="h1">{note ? 'Edit Notes' : 'Add New Notes'}</Header>
        <div>
          {note && <Button color="red" onClick={() => setConfirming(true)}>Delete</Button>}
          <Button color="green" onClick={back}>Back</Button>
        </div>
      </div>
      <Confirm content="Are you sure you wish to delete these notes?" open={confirming} onCancel={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); save(() => api.deleteNote(note.id), 'Notes deleted.', back); }} />
      <Grid stackable>
        <Grid.Column width={11}>
          <label className="file-upload" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files[0]); }}>
            <input type="file" accept="application/pdf" onChange={e => choose(e.target.files[0])} />
            {pdf ? pdf.name : note ? 'Choose or drop a PDF here to replace the current one' : 'Choose or drop a PDF here'}
          </label>
          <div style={{ marginTop: 15 }}>{src && <PdfViewer src={src} />}</div>
        </Grid.Column>
        <Grid.Column width={5}>
          {src && <Segment inverted><NoteForm note={note} topics={allTopics(library.notes)} prophets={orderedProphets(library)} onSubmit={submit} /></Segment>}
        </Grid.Column>
      </Grid>
    </Container>
  );
};

const AddNote = () => <WithLibrary>{library => <Editor library={library} />}</WithLibrary>;

const EditNote = () => {
  const { id } = useParams();
  return <WithLibrary>{library => {
    const note = library.notes.find(n => n.id === id);
    return note ? <Editor library={library} note={note} /> : <Navigate to="/admin" replace />;
  }}</WithLibrary>;
};

const Reorder = ({ title, initial, label, onSave }) => {
  const navigate = useNavigate();
  const [items, setItems] = useState(initial);
  const [saving, save] = useSaver();
  return (
    <Container>
      <FullPageLoader active={saving} />
      <div className="toolbar">
        <Header as="h1">{title}</Header>
        <div>
          <Button color="green" onClick={() => save(() => onSave(items), 'Order saved.', () => navigate('/admin'))}>Save</Button>
          <Button color="red" onClick={() => navigate('/admin')}>Back</Button>
        </div>
      </div>
      <Segment inverted>
        <List
          values={items}
          onChange={({ oldIndex, newIndex }) => setItems(arrayMove(items, oldIndex, newIndex))}
          renderList={({ children, props }) => <ul className={styles.list} {...props}>{children}</ul>}
          renderItem={({ value, props: { key, ...props } }) => <li key={key} className={styles.list_item} {...props}>{label(value)}</li>}
        />
      </Segment>
    </Container>
  );
};

const ReorderHistory = () => <WithLibrary>{({ notes }) => (
  <Reorder title="Reorder History Notes" initial={historyNotes(notes)} label={n => titleCase(n.title)} onSave={items => api.saveHistoryOrder(items.map(n => n.id))} />
)}</WithLibrary>;

const ReorderProphets = () => <WithLibrary>{library => (
  <Reorder title="Reorder Prophets" initial={orderedProphets(library)} label={titleCase} onSave={api.saveProphetOrder} />
)}</WithLibrary>;

export default function Admin() {
  if (!getToken()) return <Navigate to="/login" replace />;
  return (
    <Routes>
      <Route index element={<NotesTable />} />
      <Route path="add" element={<AddNote />} />
      <Route path="edit/:id" element={<EditNote />} />
      <Route path="visitors" element={<Stats />} />
      <Route path="reorder/history" element={<ReorderHistory />} />
      <Route path="reorder/prophets" element={<ReorderProphets />} />
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}

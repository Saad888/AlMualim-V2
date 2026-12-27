import { useState } from 'react';
import { Button, Card, Checkbox, Dropdown, Form, Icon, Input, Label } from 'semantic-ui-react';
import { surahs } from '../lib/library';
import titleCase from '../lib/titleCase';

const surahOptions = [{ key: 0, value: 0, text: 'None' }, ...surahs.map(s => ({ key: s.id, value: s.id, text: `(${s.id}) ${s.name}` }))];

const TagPicker = ({ kind, known, selected, onChange }) => {
  const [text, setText] = useState('');
  const items = [...new Set([...known, ...selected])];
  const toggle = (item) => onChange(selected.includes(item) ? selected.filter(t => t !== item) : [...selected, item]);
  const add = () => {
    const item = text.trim().toLowerCase();
    if (item && !selected.includes(item)) onChange([...selected, item]);
    setText('');
  };

  return (
    <Card style={{ width: '100%' }}>
      <div className="content" style={{ height: 120, overflowY: 'scroll' }}>
        {items.map(item => (
          <Form.Field key={item}><Checkbox label={titleCase(item)} checked={selected.includes(item)} onChange={() => toggle(item)} /></Form.Field>
        ))}
      </div>
      {selected.length > 0 && (
        <div className="content">
          {selected.map(item => <Label color="green" key={item}>{titleCase(item)}<Icon onClick={() => toggle(item)} name="delete" /></Label>)}
        </div>
      )}
      <div className="content">
        <Input type="text" action placeholder={`New ${kind}...`}>
          <input value={text} aria-label={`New ${kind}`} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <Button type="button" onClick={add}>Add</Button>
        </Input>
      </div>
    </Card>
  );
};

export default function NoteForm({ note, topics, prophets, onSubmit }) {
  const [values, setValues] = useState({
    title: note?.title ?? '', description: note?.description ?? '', surah: note?.surah ?? 0, ruku: note?.ruku ?? 0,
    topics: note?.topics ?? [], prophets: note?.prophets ?? [], isHistory: note?.isHistory ?? false,
  });
  const set = (field) => (value) => setValues(v => ({ ...v, [field]: value }));

  return (
    <Form onSubmit={() => onSubmit({ ...values, ruku: Number(values.ruku) })}>
      <Form.Field>
        <label htmlFor="title">Title</label>
        <input id="title" required value={values.title} onChange={e => set('title')(e.target.value)} placeholder="Title" />
      </Form.Field>
      <Form.Field>
        <label htmlFor="description">Description</label>
        <textarea id="description" rows="2" value={values.description} onChange={e => set('description')(e.target.value)} />
      </Form.Field>
      <Form.Field>
        <label>Surah</label>
        <Dropdown fluid search selection options={surahOptions} value={values.surah} onChange={(_, { value }) => set('surah')(value)} />
      </Form.Field>
      <Form.Field>
        <label htmlFor="ruku">Ruku</label>
        <input id="ruku" type="number" min="0" max="100" value={values.ruku} onChange={e => set('ruku')(e.target.value)} />
      </Form.Field>
      <Form.Field><label>Topics</label><TagPicker kind="topic" known={topics} selected={values.topics} onChange={set('topics')} /></Form.Field>
      <Form.Field><label>Prophets</label><TagPicker kind="prophet" known={prophets} selected={values.prophets} onChange={set('prophets')} /></Form.Field>
      <Form.Field>
        <Checkbox label="Are these notes on Islamic History?" checked={values.isHistory} onChange={(_, { checked }) => set('isHistory')(checked)} />
      </Form.Field>
      <Button color="green" type="submit">Save</Button>
    </Form>
  );
}

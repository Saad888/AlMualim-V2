import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Container, Header, Segment, Table } from 'semantic-ui-react';
import { FullPageLoader, Panel } from '../components/common';
import * as api from '../lib/adminApi';
import { findSurah } from '../lib/library';
import titleCase from '../lib/titleCase';
import styles from '../styles/Stats.module.css';

const RANGES = [7, 30, 90];
const SECTIONS = { '/': 'Home', '/surah': 'Surah list', '/prophets': 'Prophets list', '/topics': 'Topics list', '/history': 'History', '/search': 'Search', '/about': 'About' };
const number = (value) => value.toLocaleString('en-CA');
const shortDate = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const pageName = (path, notes) => {
  if (SECTIONS[path]) return SECTIONS[path];
  const [, section, ...rest] = path.split('/');
  const name = rest.join('/');
  if (section === 'notes') return titleCase(notes.find(n => n.id === name)?.title ?? 'Deleted note');
  if (section === 'surah') return `Surah: ${findSurah(name)?.name ?? name}`;
  return `${section === 'topics' ? 'Topic' : 'Prophet'}: ${titleCase(name)}`;
};

const niceMax = (value) => {
  if (value <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 6, 8, 10].map(n => n * step).find(n => n >= value);
};

const DailyViews = ({ days }) => {
  const [active, setActive] = useState(null);
  const top = niceMax(Math.max(...days.map(d => d.views)));
  const every = Math.ceil(days.length / 6);
  return (
    <div className={styles.chart} onPointerLeave={() => setActive(null)}>
      {[top, top / 2, 0].map(v => <div key={v} className={styles.gridline} style={{ bottom: `${(v / top) * 100}%` }}><span>{number(v)}</span></div>)}
      <div className={styles.bars}>
        {days.map((d, i) => (
          <div key={d.day} className={styles.slot} tabIndex={0} role="img" aria-label={`${shortDate(d.day)}: ${d.views} views, ${d.visitors} visitors`}
            onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
            <div className={`${styles.bar} ${active === i ? styles.barActive : ''}`} style={{ height: `${(d.views / top) * 100}%` }} />
            {i % every === 0 && <span className={styles.tick}>{shortDate(d.day)}</span>}
          </div>
        ))}
      </div>
      {active !== null && days[active] && (
        <div className={styles.tooltip} style={{ left: `${Math.min(88, Math.max(12, ((active + 0.5) / days.length) * 100))}%` }}>
          <strong>{number(days[active].views)}</strong> views<br /><strong>{number(days[active].visitors)}</strong> visitors<br />{shortDate(days[active].day)}
        </div>
      )}
    </div>
  );
};

export default function Stats() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [range, setRange] = useState(30);
  useEffect(() => {
    Promise.all([api.getStats(), api.getLibrary()]).then(([stats, library]) => setData({ days: stats.days, notes: library.notes }), setError);
  }, []);

  if (error) return <Panel><Header as="h1">Something went wrong</Header><p role="alert">{error.message}</p></Panel>;
  if (!data) return <FullPageLoader />;

  const days = data.days.slice(-range);
  const total = (field) => days.reduce((sum, d) => sum + d[field], 0);
  const pages = {};
  days.forEach(d => Object.entries(d.pages).forEach(([path, views]) => { pages[path] = (pages[path] ?? 0) + views; }));
  const ranked = Object.entries(pages).sort((a, b) => b[1] - a[1]);
  const list = (title, rows) => (
    <Segment inverted>
      <Header as="h2">{title}</Header>
      {rows.length === 0 ? <p>No visits yet.</p> : (
        <Table unstackable compact>
          <Table.Header><Table.Row><Table.HeaderCell>Page</Table.HeaderCell><Table.HeaderCell textAlign="right">Views</Table.HeaderCell></Table.Row></Table.Header>
          <Table.Body>{rows.slice(0, 15).map(([path, views]) => (
            <Table.Row key={path}><Table.Cell>{pageName(path, data.notes)}</Table.Cell><Table.Cell textAlign="right">{number(views)}</Table.Cell></Table.Row>
          ))}</Table.Body>
        </Table>
      )}
    </Segment>
  );

  return (
    <Container>
      <div className="toolbar"><Header as="h1">Visitors</Header><Button as={Link} to="/admin" color="green">Back</Button></div>
      <Button.Group>
        {RANGES.map(r => <Button key={r} color={r === range ? 'green' : undefined} aria-pressed={r === range} onClick={() => setRange(r)}>{r} days</Button>)}
      </Button.Group>
      <div className={styles.tiles}>
        <Segment inverted><div className={styles.value}>{number(total('views'))}</div>Page views</Segment>
        <Segment inverted><div className={styles.value}>{number(total('visitors'))}</div>Daily visitors, added up</Segment>
      </div>
      <Segment inverted><Header as="h2">Page views per day</Header><DailyViews days={days} /></Segment>
      {list('Most viewed notes', ranked.filter(([path]) => path.startsWith('/notes/')))}
      {list('Other pages', ranked.filter(([path]) => !path.startsWith('/notes/')))}
      <Segment inverted>
        <details>
          <summary>Daily numbers</summary>
          <Table unstackable compact>
            <Table.Header><Table.Row><Table.HeaderCell>Day</Table.HeaderCell><Table.HeaderCell textAlign="right">Views</Table.HeaderCell><Table.HeaderCell textAlign="right">Visitors</Table.HeaderCell></Table.Row></Table.Header>
            <Table.Body>{[...days].reverse().map(d => (
              <Table.Row key={d.day}><Table.Cell>{shortDate(d.day)}</Table.Cell><Table.Cell textAlign="right">{number(d.views)}</Table.Cell><Table.Cell textAlign="right">{number(d.visitors)}</Table.Cell></Table.Row>
            ))}</Table.Body>
          </Table>
        </details>
        <p style={{ marginTop: 12 }}>Someone who visits on three different days counts as three daily visitors. Visits by logged-in admins aren’t counted. Days follow Toronto time.</p>
      </Segment>
    </Container>
  );
}

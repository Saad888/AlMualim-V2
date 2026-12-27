import { Link } from 'react-router-dom';
import { Container, Dimmer, Icon, Loader, Segment } from 'semantic-ui-react';
import titleCase from '../lib/titleCase';
import styles from '../styles/Lists.module.css';

export const FullPageLoader = ({ active = true }) => (
  <Dimmer active={active} style={{ position: 'fixed', height: '100vh', width: '100vw', top: 0, left: 0 }}>
    <Loader />
  </Dimmer>
);

export const Panel = ({ children }) => (
  <Container>
    <Segment inverted>{children}</Segment>
  </Container>
);

export const Arrow = () => <div className={styles.icon}><span className={styles.icon_img} /></div>;

export const ListLink = ({ to, label }) => (
  <Link to={to} className={styles.list}>
    <div className={styles.title}>{label}</div>
    <Arrow />
  </Link>
);

export const NoteItem = ({ note }) => (
  <Link to={`/notes/${note.id}`} className={styles.list}>
    <div className={styles.docIcon}><Icon size="large" inverted name="file text" /></div>
    <div className={styles.title}>{titleCase(note.title)}</div>
    <Arrow />
  </Link>
);

export const PdfViewer = ({ src }) => <iframe className="pdf" title="PDF" src={`${src}#toolbar=0`} />;

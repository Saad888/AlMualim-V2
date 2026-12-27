import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from '../styles/Header.module.css';

const links = [['/surah', 'Surah'], ['/prophets', 'Prophets'], ['/topics', 'Topics'], ['/history', 'History'], ['/search', 'Search'], ['/about', 'About']];

export default function Header() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <div className={styles.header}>
      <Link to="/" onClick={close}><img src="/static/img/AM.svg" alt="AlMualim home" className={styles.headerLogo} /></Link>
      <nav className={styles.navigation}>
        {links.map(([to, label]) => <Link key={to} to={to} className={styles.headerLink}>{label}</Link>)}
      </nav>
      <div className={styles.mobileNavigation}>
        <button type="button" className={styles.menuButton} aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <img src="/static/img/mobile.svg" alt="" className={styles.mobileToggle} />
        </button>
        <nav className={`${styles.mobileMenu} ${open ? styles.mobileMenuShow : ''}`} inert={open ? undefined : ''}>
          {links.map(([to, label]) => <Link key={to} to={to} onClick={close} className={`${styles.headerLink} ${styles.mobileHeaderLink}`}>{label}</Link>)}
        </nav>
      </div>
    </div>
  );
}

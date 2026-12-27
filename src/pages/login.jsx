import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Header } from 'semantic-ui-react';
import { FullPageLoader, Panel } from '../components/common';
import { finishLogin, getToken, startLogin } from '../lib/auth';

export default function Login() {
  const navigate = useNavigate();
  const started = useRef(false);
  const params = new URLSearchParams(window.location.search);
  const [error, setError] = useState(params.get('error') ? 'Login was cancelled or failed.' : null);
  const returning = params.has('code');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (getToken()) navigate('/admin', { replace: true });
    else if (returning) finishLogin(params).then(() => navigate('/admin', { replace: true }), err => {
      navigate('/login', { replace: true });
      setError(err.message);
    });
  }, []);

  if (returning && !error) return <FullPageLoader />;
  return (
    <Panel>
      <Header as="h1">Admin Login</Header>
      {error && <p role="alert">{error}</p>}
      <Button color="green" onClick={startLogin}>Log in</Button>
    </Panel>
  );
}

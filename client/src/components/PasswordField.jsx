import { useState } from 'react';
import { Field } from './Field.jsx';

export function PasswordField(props) {
  const [visible, setVisible] = useState(false);
  return (
    <Field {...props} type={visible ? 'text' : 'password'}>
      <button
        type="button"
        className="ghost-button"
        onClick={() => setVisible((value) => !value)}
        aria-pressed={visible}
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? 'Hide' : 'Show'}
      </button>
    </Field>
  );
}

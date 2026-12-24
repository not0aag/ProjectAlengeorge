const LABELS = ['Very weak', 'Weak', 'Fair', 'Strong', 'Excellent'];

export function PasswordMeter({ score = 0 }) {
  return (
    <div className="meter" aria-live="polite">
      <div className="meter-bars" aria-hidden="true">
        {[0, 1, 2, 3].map((index) => (
          <span key={index} className={score > index ? `on s${score}` : ''} />
        ))}
      </div>
      <p>Strength: {LABELS[score] || LABELS[0]}</p>
    </div>
  );
}

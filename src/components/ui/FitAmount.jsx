/** A headline amount on one line: it shrinks to fit its column instead of breaking in the middle of the number. */
export default function FitAmount({ children }) {
  return (
    <span className="fit-amount-box">
      <span className="fit-amount" style={{ '--chars': String(children).length }}>
        {children}
      </span>
    </span>
  );
}

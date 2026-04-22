import type { Person } from '../types';
import { initials, TYPE_COLOR, TYPE_FILL } from '../utils/personNode';

interface Props {
  person: Person;
  size?: number;
  color?: string;
  fill?: string;
  style?: React.CSSProperties;
}

export default function PersonAvatar({ person, size = 34, color, fill, style }: Props) {
  const c = color ?? TYPE_COLOR[person.type];
  const f = fill ?? TYPE_FILL[person.type];
  const base: React.CSSProperties = {
    width: size, height: size, borderRadius: '50%',
    border: `1px solid ${c}`,
    flexShrink: 0,
    ...style,
  };

  if (person.avatarUrl) {
    return (
      <img
        src={person.avatarUrl}
        alt={person.name}
        style={{ ...base, objectFit: 'cover', display: 'block' }}
      />
    );
  }

  return (
    <div style={{
      ...base,
      background: f,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: Math.round(size * 0.38),
      fontWeight: 'bold',
      color: c,
      fontFamily: "'Courier New', monospace",
    }}>
      {initials(person.name)}
    </div>
  );
}

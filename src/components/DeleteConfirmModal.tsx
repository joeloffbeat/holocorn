import { colors } from '../theme/tokens';

interface Props {
  personName: string;
  relationshipCount: number;
  onConfirm: () => void;
  onClose: () => void;
}

export default function DeleteConfirmModal({ personName, relationshipCount, onConfirm, onClose }: Props) {
  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'rgba(18,13,6,0.85)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 100,
    }} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: colors.sidebar,
          border: '1px solid rgba(200,60,60,0.3)',
          width: 380,
          padding: '28px 24px',
        }}
      >
        <div style={{ fontSize: 11, color: 'rgba(220,60,60,0.8)', letterSpacing: 2, marginBottom: 16 }}>
          // DELETE NODE
        </div>
        <p style={{ fontSize: 12, color: colors.text, lineHeight: 1.6, marginBottom: 8 }}>
          Remove <strong style={{ color: colors.gold }}>{personName}</strong> from the archive?
        </p>
        {relationshipCount > 0 && (
          <p style={{ fontSize: 11, color: 'rgba(200,160,32,0.6)', marginBottom: 16 }}>
            This will also remove {relationshipCount} relationship{relationshipCount !== 1 ? 's' : ''}.
          </p>
        )}
        <div style={{ display: 'flex', gap: 10, marginTop: 24, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: `1px solid rgba(240,224,196,0.15)`,
              color: colors.textDim,
              padding: '7px 16px',
              fontSize: 10,
              letterSpacing: 1.5,
            }}
          >
            CANCEL
          </button>
          <button
            onClick={onConfirm}
            style={{
              background: 'rgba(200,60,60,0.1)',
              border: '1px solid rgba(200,60,60,0.5)',
              color: 'rgba(220,80,80,0.9)',
              padding: '7px 20px',
              fontSize: 10,
              letterSpacing: 1.5,
              cursor: 'pointer',
            }}
          >
            DELETE
          </button>
        </div>
      </div>
    </div>
  );
}

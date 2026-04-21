import type { ReactNode } from 'react';
import type { ViewName } from '../App';
import { colors, spacing } from '../theme/tokens';

interface Props {
  activeView: ViewName;
  onNavigate: (v: ViewName) => void;
  children: ReactNode;
}

const NAV = [
  { section: 'NETWORK', items: [
    { id: 'network' as ViewName,        icon: '◆', label: 'Living Network' },
    { id: 'pulse' as ViewName,          icon: '◎', label: 'Pulse Monitor' },
    { id: 'transmissions' as ViewName,  icon: '⌖', label: 'Transmissions' },
  ]},
  { section: 'GENEALOGY', items: [
    { id: 'forest' as ViewName,  icon: '⬡', label: 'Family Forest' },
    { id: 'tree' as ViewName,    icon: '⊢', label: 'Tree View' },
    { id: 'gedcom' as ViewName,  icon: '↧', label: 'GEDCOM Import' },
  ]},
  { section: 'ARCHIVE', items: [
    { id: 'records' as ViewName,  icon: '▣', label: 'Historical Records' },
    { id: 'timeline' as ViewName, icon: '⊶', label: 'Timeline' },
  ]},
];

export default function AppShell({ activeView, onNavigate, children }: Props) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', userSelect: 'none' }}>
      {/* Titlebar */}
      <div style={{
        height: spacing.titlebarHeight,
        background: colors.bgDeep,
        borderBottom: `1px solid ${colors.sidebarBorder}`,
        display: 'flex',
        alignItems: 'center',
        padding: '0 14px',
        gap: 7,
        flexShrink: 0,
        WebkitAppRegion: 'drag' as unknown as undefined,
      } as React.CSSProperties}>
        <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#FF5F56' }} />
        <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#FFBD2E' }} />
        <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#27C93F' }} />
        <span style={{
          margin: '0 auto',
          fontSize: 12,
          letterSpacing: 3,
          color: colors.greenDim,
          textTransform: 'uppercase',
          WebkitAppRegion: 'drag' as unknown as undefined,
        } as React.CSSProperties}>
          HOLOCRON · JEDI ARCHIVES
        </span>
      </div>

      {/* Body */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Sidebar */}
        <div style={{
          width: spacing.sidebarWidth,
          background: colors.sidebar,
          borderRight: `1px solid ${colors.sidebarBorder}`,
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
        }}>
          {/* Logo */}
          <div style={{
            padding: '22px 20px 18px',
            borderBottom: `1px solid ${colors.goldBorder}`,
            background: 'linear-gradient(to bottom, rgba(200,160,32,0.04), transparent)',
          }}>
            <div style={{ fontSize: 20, fontWeight: 'bold', color: colors.gold, letterSpacing: 4, textShadow: `0 0 20px rgba(200,160,32,0.3)` }}>
              HOLOCRON
            </div>
            <div style={{ fontSize: 11, color: colors.goldDim, letterSpacing: 2, marginTop: 4 }}>
              PERSONAL RELATIONSHIP INTELLIGENCE
            </div>
            <div style={{
              fontSize: 11,
              color: colors.textFaint,
              marginTop: 10,
              fontStyle: 'italic',
              lineHeight: 1.5,
              borderLeft: `2px solid rgba(200,160,32,0.2)`,
              paddingLeft: 8,
            }}>
              "A living forest of relationships,<br />bloodlines, and history."
            </div>
          </div>

          {/* Nav */}
          <nav style={{ flex: 1, padding: '16px 0', overflowY: 'auto' }}>
            {NAV.map(({ section, items }) => (
              <div key={section} style={{ marginBottom: 18 }}>
                <div style={{
                  fontSize: 10,
                  color: colors.textFaint,
                  letterSpacing: 2.5,
                  textTransform: 'uppercase',
                  padding: '0 18px 6px',
                  borderBottom: `1px solid ${colors.goldFaint}`,
                  marginBottom: 6,
                }}>
                  {section}
                </div>
                {items.map((item) => {
                  const isActive = activeView === item.id;
                  return (
                    <div
                      key={item.label}
                      onClick={() => onNavigate(item.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 18px',
                        fontSize: 13,
                        letterSpacing: 0.5,
                        color: isActive ? colors.green : colors.textDim,
                        background: isActive ? colors.greenFaint : 'transparent',
                        borderRight: isActive ? `2px solid ${colors.greenBorder}` : '2px solid transparent',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}
                    >
                      <span style={{ fontSize: 13, width: 16, textAlign: 'center' }}>{item.icon}</span>
                      <span>{item.label}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Footer */}
          <div style={{
            padding: '14px 18px',
            borderTop: `1px solid rgba(200,160,32,0.1)`,
            background: 'rgba(200,160,32,0.02)',
          }}>
            <div
              onClick={() => onNavigate('settings')}
              style={{
                display: 'flex', alignItems: 'center', gap: 9,
                padding: '6px 0', marginBottom: 10, cursor: 'pointer',
                color: activeView === 'settings' ? colors.green : colors.textFaint,
                fontSize: 12, letterSpacing: 1.5,
              }}
            >
              <span style={{ fontSize: 14 }}>⚙</span>
              <span>SETTINGS</span>
            </div>
            <div style={{ fontSize: 11, color: colors.textFaint, letterSpacing: 1.5, marginBottom: 4 }}>
              // FORCE STATUS
            </div>
            <div style={{ fontSize: 11, color: colors.greenDim }}>● ACTIVE</div>
          </div>
        </div>

        {/* Main content */}
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

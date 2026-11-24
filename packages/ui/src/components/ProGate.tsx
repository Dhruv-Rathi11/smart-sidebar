import { h, ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Lock } from 'lucide-preact';
import { isPro } from '../lib/license';

export interface ProGateProps {
  feature?: string;
  title?: string;
  description?: string;
  fallback?: ComponentChildren;
  children?: ComponentChildren;
}

export function ProGate({
  feature,
  title = 'Pro Feature',
  description = 'Upgrade to SlimBar Pro to unlock this feature and supercharge your productivity.',
  fallback,
  children,
}: ProGateProps) {
  const [unlocked, setUnlocked] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    isPro(feature).then((pro) => {
      if (mounted) setUnlocked(pro);
    });
    return () => {
      mounted = false;
    };
  }, [feature]);

  // While checking, render nothing or fallback to avoid flash
  if (unlocked === null) {
    return null;
  }

  if (unlocked) {
    return <>{children}</>;
  }

  if (fallback) {
    return <>{fallback}</>;
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '24px 16px',
        background: 'rgba(15, 23, 42, 0.75)',
        border: '1px dashed rgba(59, 130, 246, 0.4)',
        borderRadius: '8px',
        color: '#f8fafc',
      }}
    >
      <div
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '50%',
          background: 'rgba(59, 130, 246, 0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '12px',
          color: '#60a5fa',
        }}
      >
        <Lock size={18} />
      </div>
      <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '6px' }}>{title}</div>
      <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 16px 0', maxWidth: '280px', lineHeight: 1.5 }}>
        {description}
      </p>
      <a
        href="https://slimbar.dev/#pricing"
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '8px 16px',
          background: '#2563eb',
          color: '#ffffff',
          borderRadius: '6px',
          fontSize: '12px',
          fontWeight: 600,
          textDecoration: 'none',
          boxShadow: '0 2px 8px rgba(37, 99, 235, 0.4)',
        }}
      >
        Upgrade to Pro ⚡
      </a>
    </div>
  );
}


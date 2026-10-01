import type { ReactNode } from 'react';
import { Arrow } from './artwork/Arrow';
export function ToolCard({
  kind,
  number,
  english,
  title,
  description,
  features,
  href,
  action,
  artwork,
  external = false,
  children,
}: {
  kind: string;
  number: string;
  english: string;
  title: string;
  description: string;
  features: string[];
  href: string;
  action: string;
  artwork: ReactNode;
  external?: boolean;
  children?: ReactNode;
}) {
  return (
    <article className={`tool-card tool-card--${kind}`}>
      <a
        className="tool-card-link"
        href={href}
        aria-label={title + ' — ' + action + (external ? '（在新标签页打开）' : '')}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        <div className="card-topline">
          <span className="card-number">{number}</span>
          <span className="card-english">{english}</span>
          {external && (
            <span className="external-label">
              社区工具 <Arrow external />
            </span>
          )}
        </div>
        <div className="card-artwork">{artwork}</div>
        <div className="card-copy">
          <h3>{title}</h3>
          <p>{description}</p>
          <ul className="card-features">
            {features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </div>
        <div className="card-bottom">
          <span>{action}</span>
          <span className="card-arrow">
            <Arrow external={external} />
          </span>
        </div>
      </a>
      {children}
    </article>
  );
}

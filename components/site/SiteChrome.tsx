"use client";

import { AccountArea } from "../AccountArea";
import { ShipsiteHeaderMenu } from "../ShipsiteHeaderMenu";

import { usePathname } from "next/navigation";
import type { SiteConfig } from "../../lib/site-config";
import { SiteEvents } from "../SiteEvents";
import { uiStringsFor } from "../../lib/ui-strings";

function normalize(path: string | undefined | null): string {
  if (!path) return "/";
  if (!path.startsWith("/")) return `/${path}`;
  return path.endsWith("/") ? path : `${path}/`;
}

function isCurrent(href: string, here: string): boolean {
  const a = normalize(href);
  const b = normalize(here);
  if (a === "/") return b === "/";
  return b === a || b.startsWith(a);
}

export function SiteHeader({
  config,
  current,
  currentPath,
}: {
  config: SiteConfig;
  current?: string;
  currentPath?: string;
}) {
  const pathname = usePathname();
  const here = normalize(current ?? currentPath ?? pathname);
  const t = uiStringsFor(config.language ?? "en");
  const nav = Array.isArray(config.nav) ? config.nav : [];
  const brandLogo = config.brandLogo;

  return (
    <header className="site-header resume-bar" data-site-header="">
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <div className="site-header-inner">
        <a className="site-brand" href="/" aria-current={here === "/" ? "page" : undefined}>
          {config.brandLogo ? <img className="brand-logo" src={config.brandLogo} alt="" width={32} height={32} /> : null}
          <span className="site-brand-name">{config.brandName}</span>
        </a>
        <ShipsiteHeaderMenu className="ss-header-menu">
          <summary aria-label={t.menu}><span>{t.menu}</span></summary>
          <nav className="resume-drawer" aria-label={t.primaryNav}>
            {nav.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="site-nav-link"
                aria-current={isCurrent(link.href, here) ? "page" : undefined}
              >
                {link.label}
              </a>
            ))}
            <AccountArea layout="list" pricingHref="" />
          </nav>
        </ShipsiteHeaderMenu>
        <nav className="site-nav" aria-label={t.primaryNav}>
          {nav.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="site-nav-link"
              aria-current={isCurrent(link.href, here) ? "page" : undefined}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="resume-account">
          <AccountArea pricingHref="" />
        </div>
      </div>
      <SiteEvents />
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = Array.isArray(config.footerGroups) ? config.footerGroups : [];
  const note = (config as unknown as { footerNote?: string }).footerNote;

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <a className="site-brand" href="/">
            <span className="site-brand-name">{config.brandName}</span>
          </a>
          {note ? <p className="site-footer-note">{note}</p> : null}
        </div>
        <div className="site-footer-groups">
          {groups.map((group) => (
            <div key={group.title} className="site-footer-group">
              <h2 className="site-footer-title">{group.title}</h2>
              <ul className="site-footer-links">
                {(group.links ?? []).map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
}

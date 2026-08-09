import type { Child } from 'hono/jsx';
import { raw } from 'hono/html';
import { CSS } from '../styles';

export interface LayoutProps {
  title: string;
  /** Right-hand slot in the header — the archive count, or admin nav. */
  headerNote?: Child;
  /** og:/twitter: image for link previews. Absolute URL. */
  ogImage?: string;
  description?: string;
  canonical?: string;
  children?: Child;
}

export const Layout = ({
  title,
  headerNote,
  ogImage,
  description,
  canonical,
  children,
}: LayoutProps) => (
  <>
    {/* Without this the browser falls into quirks mode and the CSS breaks. */}
    {raw('<!doctype html>')}
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        {description ? <meta name="description" content={description} /> : null}
        {canonical ? <link rel="canonical" href={canonical} /> : null}

        <meta property="og:site_name" content="TEDDYSPOTS" />
        <meta property="og:title" content={title} />
        <meta property="og:type" content="website" />
        {description ? <meta property="og:description" content={description} /> : null}
        {canonical ? <meta property="og:url" content={canonical} /> : null}
        {ogImage ? <meta property="og:image" content={ogImage} /> : null}
        <meta name="twitter:card" content={ogImage ? 'summary_large_image' : 'summary'} />

        {/* Monochrome browser chrome to match the page, in both schemes. */}
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0b0b0b" />

        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <header class="hdr">
          <div class="hdr-in">
            <a class="mark" href="/">
              Teddyspots
            </a>
            {headerNote ? <div class="eyebrow">{headerNote}</div> : null}
          </div>
        </header>
        {children}
      </body>
    </html>
  </>
);

export const Footer = ({ count }: { count?: number }) => (
  <footer>
    <span class="eyebrow">Teddyspots &copy; {new Date().getUTCFullYear()}</span>
    {count !== undefined ? (
      <span class="eyebrow">
        {count} {count === 1 ? 'Spot' : 'Spots'}
      </span>
    ) : null}
  </footer>
);

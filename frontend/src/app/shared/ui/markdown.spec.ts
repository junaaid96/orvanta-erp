import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('escapes HTML from model output', () => {
    expect(renderMarkdown('<script>alert(1)</script>')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  });

  it('renders bold text and bullet lists', () => {
    const html = renderMarkdown('Top items:\n- **Laptop** sold 5\n- Mouse');
    expect(html).toContain('<strong>Laptop</strong>');
    expect(html).toContain('<ul><li>');
    expect(html.match(/<li>/g)?.length).toBe(2);
  });

  it('renders numbered lists', () => {
    expect(renderMarkdown('1. One\n2. Two')).toBe('<ol><li>One</li><li>Two</li></ol>');
  });
});

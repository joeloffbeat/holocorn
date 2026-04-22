import * as d3 from 'd3';
import type { Person } from '../types';
import { colors } from '../theme/tokens';

export function initials(name: string): string {
  return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
}

export const TYPE_COLOR: Record<Person['type'], string> = {
  living: colors.nodeLiving,
  historical: colors.nodeHistorical,
  unknown: 'rgba(240,224,196,0.3)',
};

export const TYPE_FILL: Record<Person['type'], string> = {
  living: 'rgba(60,179,113,0.12)',
  historical: 'rgba(200,160,32,0.12)',
  unknown: 'rgba(240,224,196,0.05)',
};

/**
 * Appends a circular avatar (or initials fallback) + optional name label to a D3 SVG group.
 * Used by all SVG/D3 tree and network views.
 */
export function appendSvgNode(
  g: d3.Selection<SVGGElement, any, any, any>,
  person: Person,
  r: number,
  strokeWidth: number,
  color: string,
  fill: string,
  defs: d3.Selection<SVGDefsElement, unknown, null, undefined>,
  showLabel = true,
): void {
  if (person.avatarUrl) {
    const clipId = `clip-${person.id}`;
    defs.append('clipPath').attr('id', clipId).append('circle').attr('r', r - 2);
    g.append('circle').attr('r', r).attr('fill', 'transparent').attr('stroke', color).attr('stroke-width', strokeWidth);
    g.append('image')
      .attr('href', person.avatarUrl)
      .attr('x', -(r - 2)).attr('y', -(r - 2))
      .attr('width', (r - 2) * 2).attr('height', (r - 2) * 2)
      .attr('preserveAspectRatio', 'xMidYMid slice')
      .attr('clip-path', `url(#${clipId})`);
  } else {
    g.append('circle').attr('r', r).attr('fill', fill).attr('stroke', color).attr('stroke-width', strokeWidth);
    g.append('text')
      .attr('text-anchor', 'middle').attr('dy', '0.35em')
      .attr('fill', color).attr('font-size', 11)
      .attr('font-family', "'Courier New', monospace").attr('font-weight', 'bold')
      .text(initials(person.name));
  }
  if (showLabel) {
    g.append('text')
      .attr('text-anchor', 'middle').attr('dy', r + 18)
      .attr('fill', 'rgba(240,224,196,0.5)').attr('font-size', 9)
      .attr('font-family', "'Courier New', monospace")
      .text(person.name.split(' ')[0]);
  }
}

import { useRef, useEffect, useState, useCallback } from 'react';
import * as d3 from 'd3';
import type { Person, Relationship, RelationshipType } from '../types';
import { colors } from '../theme/tokens';
import { getAllPersons } from '../db/PersonRepository';
import { getAllRelationships } from '../db/RelationshipRepository';
import PersonDetailPanel from '../components/PersonDetailPanel';
import PersonFormModal from '../components/PersonFormModal';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import { updatePerson, deletePerson, getRelationshipCount } from '../db/PersonRepository';
import type { CreatePersonInput } from '../types';

const EDGE_STYLE: Record<RelationshipType, { color: string; dash?: string; width: number }> = {
  parent:  { color: colors.edgeParent, width: 1.5 },
  spouse:  { color: colors.edgeSpouse, dash: '4,3', width: 1.5 },
  sibling: { color: 'rgba(240,224,196,0.22)', width: 1 },
  adopted: { color: 'rgba(240,224,196,0.18)', dash: '2,4', width: 1 },
  social:  { color: 'rgba(240,224,196,0.1)', dash: '1,4', width: 1 },
};

type FilterState = Record<RelationshipType, boolean>;

const ALL_TYPES: RelationshipType[] = ['parent', 'spouse', 'sibling', 'adopted', 'social'];

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
}

export default function LivingNetworkView() {
  const svgRef = useRef<SVGSVGElement>(null);
  const simRef = useRef<d3.Simulation<d3.SimulationNodeDatum & Person, undefined> | null>(null);
  const [persons, setPersons] = useState<Person[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [selected, setSelected] = useState<Person | null>(null);
  const [editTarget, setEditTarget] = useState<Person | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ person: Person; relCount: number } | null>(null);
  const [filter, setFilter] = useState<FilterState>({ parent: true, spouse: true, sibling: true, adopted: true, social: true });

  const load = useCallback(async () => {
    const [ps, rs] = await Promise.all([getAllPersons(), getAllRelationships()]);
    setPersons(ps);
    setRelationships(rs);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!svgRef.current || persons.length === 0) return;
    renderNetwork();
    return () => { simRef.current?.stop(); };
  }, [persons, relationships, filter]);

  function renderNetwork() {
    if (!svgRef.current) return;
    simRef.current?.stop();

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = svgRef.current.clientWidth || 800;
    const height = svgRef.current.clientHeight || 600;

    const svgDefs = svg.append<SVGDefsElement>('defs');
    const g = svg.append('g');
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', event => g.attr('transform', event.transform));
    svg.call(zoom);

    type SimNode = d3.SimulationNodeDatum & Person;
    const nodes: SimNode[] = persons.map(p => ({ ...p }));
    const nodeById = new Map(nodes.map(n => [n.id, n]));

    const activeRels = relationships.filter(r => filter[r.type]);
    type SimLink = d3.SimulationLinkDatum<SimNode> & { relType: RelationshipType };
    const links: SimLink[] = activeRels
      .filter(r => nodeById.has(r.fromId) && nodeById.has(r.toId))
      .map(r => ({ source: r.fromId, target: r.toId, relType: r.type }));

    const simulation = d3.forceSimulation<SimNode>(nodes)
      .force('link', d3.forceLink<SimNode, SimLink>(links).id(d => d.id).distance(120))
      .force('charge', d3.forceManyBody<SimNode>().strength(-280))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide<SimNode>(36));

    simRef.current = simulation;

    // Links
    const linkSel = g.selectAll<SVGLineElement, SimLink>('line.edge')
      .data(links)
      .enter().append('line')
      .attr('class', 'edge')
      .attr('stroke', d => EDGE_STYLE[d.relType].color)
      .attr('stroke-width', d => EDGE_STYLE[d.relType].width)
      .attr('stroke-dasharray', d => EDGE_STYLE[d.relType].dash ?? null);

    // Node groups
    const nodeG = g.selectAll<SVGGElement, SimNode>('g.net-node')
      .data(nodes)
      .enter().append('g')
      .attr('class', 'net-node')
      .style('cursor', 'pointer')
      .on('click', (_, d) => setSelected(d))
      .call(d3.drag<SVGGElement, SimNode>()
        .on('start', (event, d) => { if (!event.active) simulation.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y; })
        .on('end', (event, d) => { if (!event.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; }),
      );

    // Outer sync ring — only visible for always-in-sync nodes
    nodeG.filter(d => !!d.alwaysInSync)
      .append('circle')
      .attr('r', 27)
      .attr('fill', 'none')
      .attr('stroke', colors.nodeLiving)
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3,3')
      .attr('opacity', 0.5);

    const NODE_FILL = (d: SimNode) => d.type === 'living' ? 'rgba(60,179,113,0.12)' : d.type === 'historical' ? 'rgba(200,160,32,0.12)' : 'rgba(240,224,196,0.05)';
    const NODE_STROKE = (d: SimNode) => d.type === 'living' ? colors.nodeLiving : d.type === 'historical' ? colors.nodeHistorical : colors.nodeUnknown;

    nodeG.each(function(d) {
      const sel = d3.select<SVGGElement, SimNode>(this);
      const color = NODE_STROKE(d);
      const sw = d.alwaysInSync ? 2 : 1.5;
      if (d.avatarUrl) {
        const clipId = `net-clip-${d.id}`;
        svgDefs.append('clipPath').attr('id', clipId).append('circle').attr('r', 18);
        sel.append('circle').attr('r', 20).attr('fill', 'transparent').attr('stroke', color).attr('stroke-width', sw);
        sel.append('image')
          .attr('href', d.avatarUrl)
          .attr('x', -18).attr('y', -18).attr('width', 36).attr('height', 36)
          .attr('preserveAspectRatio', 'xMidYMid slice')
          .attr('clip-path', `url(#${clipId})`);
      } else {
        sel.append('circle').attr('r', 20).attr('fill', NODE_FILL(d)).attr('stroke', color).attr('stroke-width', sw);
        sel.append('text')
          .attr('text-anchor', 'middle').attr('dy', '0.35em')
          .attr('font-size', 10).attr('font-family', "'Courier New', monospace").attr('font-weight', 'bold')
          .attr('fill', color).attr('pointer-events', 'none')
          .text(initials(d.name));
      }
    });

    const NODE_R = 20;
    simulation.on('tick', () => {
      linkSel
        .attr('x1', d => {
          const s = d.source as SimNode, t = d.target as SimNode;
          const dx = (t.x ?? 0) - (s.x ?? 0), dy = (t.y ?? 0) - (s.y ?? 0);
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          return (s.x ?? 0) + (dx / dist) * NODE_R;
        })
        .attr('y1', d => {
          const s = d.source as SimNode, t = d.target as SimNode;
          const dx = (t.x ?? 0) - (s.x ?? 0), dy = (t.y ?? 0) - (s.y ?? 0);
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          return (s.y ?? 0) + (dy / dist) * NODE_R;
        })
        .attr('x2', d => {
          const s = d.source as SimNode, t = d.target as SimNode;
          const dx = (t.x ?? 0) - (s.x ?? 0), dy = (t.y ?? 0) - (s.y ?? 0);
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          return (t.x ?? 0) - (dx / dist) * NODE_R;
        })
        .attr('y2', d => {
          const s = d.source as SimNode, t = d.target as SimNode;
          const dx = (t.x ?? 0) - (s.x ?? 0), dy = (t.y ?? 0) - (s.y ?? 0);
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          return (t.y ?? 0) - (dy / dist) * NODE_R;
        });
      nodeG.attr('transform', d => `translate(${d.x ?? 0},${d.y ?? 0})`);
    });
  }

  async function handleUpdate(data: CreatePersonInput) {
    if (!editTarget) return;
    await updatePerson(editTarget.id, data);
    setEditTarget(null); setShowForm(false);
    await load();
  }
  async function handleDeleteInit(person: Person) {
    const relCount = await getRelationshipCount(person.id);
    setDeleteTarget({ person, relCount });
  }
  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    await deletePerson(deleteTarget.person.id);
    if (selected?.id === deleteTarget.person.id) setSelected(null);
    setDeleteTarget(null);
    await load();
  }

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ padding: '14px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: colors.greenDim, letterSpacing: 1.5 }}>// LIVING NETWORK</span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            {ALL_TYPES.map(t => (
              <button key={t} onClick={() => setFilter(f => ({ ...f, [t]: !f[t] }))} style={{
                background: filter[t] ? 'rgba(60,179,113,0.08)' : 'transparent',
                border: `1px solid ${filter[t] ? colors.greenBorder : 'rgba(240,224,196,0.1)'}`,
                color: filter[t] ? colors.green : colors.textFaint,
                padding: '4px 8px', fontSize: 11, letterSpacing: 1, cursor: 'pointer', textTransform: 'uppercase',
              }}>
                {t}
              </button>
            ))}
          </div>
        </div>

        {persons.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 13, fontStyle: 'italic' }}>
            No nodes in the archive.
          </div>
        ) : (
          <svg ref={svgRef} style={{ flex: 1, width: '100%', height: '100%' }} />
        )}
      </div>

      {selected && (
        <PersonDetailPanel person={selected} onEdit={() => { setEditTarget(selected); setShowForm(true); }} onDelete={() => handleDeleteInit(selected)} onPersonChanged={load} />
      )}
      {showForm && editTarget && (
        <PersonFormModal person={editTarget} onSave={handleUpdate} onClose={() => { setShowForm(false); setEditTarget(null); }} />
      )}
      {deleteTarget && (
        <DeleteConfirmModal personName={deleteTarget.person.name} relationshipCount={deleteTarget.relCount} onConfirm={handleDeleteConfirm} onClose={() => setDeleteTarget(null)} />
      )}
    </div>
  );
}

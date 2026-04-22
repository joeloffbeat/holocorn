import { useState, useEffect, useRef, useCallback } from 'react';
import * as d3 from 'd3';
import type { Person, Relationship } from '../types';
import { colors } from '../theme/tokens';
import { getAllPersons } from '../db/PersonRepository';
import { getAllRelationships } from '../db/RelationshipRepository';
import PersonDetailPanel from '../components/PersonDetailPanel';
import PersonFormModal from '../components/PersonFormModal';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import { updatePerson, deletePerson, getRelationshipCount } from '../db/PersonRepository';
import type { CreatePersonInput } from '../types';

interface TreeNode {
  person: Person;
  children: TreeNode[];
}

const TYPE_COLOR: Record<Person['type'], string> = {
  living: colors.nodeLiving,
  historical: colors.nodeHistorical,
  unknown: 'rgba(240,224,196,0.3)',
};

const TYPE_FILL: Record<Person['type'], string> = {
  living: 'rgba(60,179,113,0.12)',
  historical: 'rgba(200,160,32,0.12)',
  unknown: 'rgba(240,224,196,0.05)',
};

function buildTree(rootId: string, persons: Person[], relationships: Relationship[], visited = new Set<string>(), globalClaimed?: Set<string>): TreeNode | null {
  if (visited.has(rootId)) return null;
  if (globalClaimed?.has(rootId)) return null;
  visited.add(rootId);
  globalClaimed?.add(rootId);
  const person = persons.find(p => p.id === rootId);
  if (!person) return null;

  const childRels = relationships.filter(
    r => r.type === 'parent' && r.fromId === rootId
  );
  const children: TreeNode[] = [];
  for (const rel of childRels) {
    const child = buildTree(rel.toId, persons, relationships, new Set(visited), globalClaimed);
    if (child) children.push(child);
  }
  return { person, children };
}

function treeToD3(node: TreeNode): d3.HierarchyNode<TreeNode> {
  return d3.hierarchy(node, n => n.children.length ? n.children : null);
}

/** Walks the ancestor chain of personId (following parent rels upward) and returns all top-level roots. */
function findPersonRoots(personId: string, persons: Person[], relationships: Relationship[]): Person[] {
  const parentRels = relationships.filter(r => r.type === 'parent');
  const visited = new Set<string>();
  const roots: Person[] = [];
  function walkUp(id: string) {
    if (visited.has(id)) return;
    visited.add(id);
    const myParentIds = parentRels.filter(r => r.toId === id).map(r => r.fromId);
    if (myParentIds.length === 0) {
      const p = persons.find(p => p.id === id);
      if (p) roots.push(p);
    } else {
      for (const pid of myParentIds) walkUp(pid);
    }
  }
  walkUp(personId);
  return roots;
}

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
}

/**
 * Appends circle + avatar/initials + name label to a node group.
 * If person has an avatarUrl the image is clipped to a circle; otherwise initials are shown.
 */
function appendNodeContent(
  g: d3.Selection<SVGGElement, any, any, any>,
  person: Person,
  r: number,
  strokeWidth: number,
  color: string,
  fill: string,
  defs: d3.Selection<SVGDefsElement, unknown, null, undefined>,
) {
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
  g.append('text')
    .attr('text-anchor', 'middle').attr('dy', r + 18)
    .attr('fill', 'rgba(240,224,196,0.5)').attr('font-size', 9)
    .attr('font-family', "'Courier New', monospace")
    .text(person.name.split(' ')[0]);
}

/**
 * Recursively renders the ancestor chain of a person above their node position.
 * If they have one parent, it's directly above. If two, they're shown as a couple
 * with a dashed couple bar. Recurses upward until no more known parents.
 */
function renderAncestorChain(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  personId: string,
  x: number,
  y: number,
  persons: Person[],
  relationships: Relationship[],
  renderedIds: Set<string>,
  onSelect: (p: Person) => void,
  defs: d3.Selection<SVGDefsElement, unknown, null, undefined>,
  nodeW: number,
  hGap: number,
) {
  const step = 130; // nodeH(50) + vGap(80)
  const parentY = y - step;

  const myParentIds = relationships
    .filter(r => r.type === 'parent' && r.toId === personId)
    .map(r => r.fromId)
    .filter(id => !renderedIds.has(id));

  if (myParentIds.length === 0) return;

  if (myParentIds.length === 1) {
    const pid = myParentIds[0];
    const parent = persons.find(p => p.id === pid);
    if (!parent) return;
    renderedIds.add(pid);

    g.append('line')
      .attr('x1', x).attr('y1', parentY + 24)
      .attr('x2', x).attr('y2', y - 24)
      .attr('stroke', colors.edgeParent).attr('stroke-width', 1);

    const pg = g.append('g').attr('transform', `translate(${x},${parentY})`)
      .style('cursor', 'pointer').on('click', () => onSelect(parent));
    appendNodeContent(pg, parent, 24, 1, TYPE_COLOR[parent.type], TYPE_FILL[parent.type], defs);
    renderAncestorChain(g, pid, x, parentY, persons, relationships, renderedIds, onSelect, defs, nodeW, hGap);

  } else {
    const p1Id = myParentIds[0];
    const p2Id = myParentIds[1];
    const p1 = persons.find(p => p.id === p1Id);
    const p2 = persons.find(p => p.id === p2Id);
    if (!p1 || !p2) return;
    renderedIds.add(p1Id);
    renderedIds.add(p2Id);

    const spread = nodeW + hGap;
    const p1x = x - spread / 2;
    const p2x = x + spread / 2;

    g.append('line')
      .attr('x1', p1x + 24).attr('y1', parentY)
      .attr('x2', p2x - 24).attr('y2', parentY)
      .attr('stroke', colors.edgeSpouse).attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '4,3');
    g.append('line')
      .attr('x1', x).attr('y1', parentY)
      .attr('x2', x).attr('y2', y - 24)
      .attr('stroke', colors.edgeParent).attr('stroke-width', 1);

    for (const [pid, px, parent] of [
      [p1Id, p1x, p1] as [string, number, Person],
      [p2Id, p2x, p2] as [string, number, Person],
    ]) {
      const pg = g.append('g').attr('transform', `translate(${px},${parentY})`)
        .style('cursor', 'pointer').on('click', () => onSelect(parent));
      appendNodeContent(pg, parent, 24, 1, TYPE_COLOR[parent.type], TYPE_FILL[parent.type], defs);
      renderAncestorChain(g, pid, px, parentY, persons, relationships, renderedIds, onSelect, defs, nodeW, hGap);
    }
  }
}

/** Returns an SVG path string connecting two node circles edge-to-edge. */
function circleBorderPath(sx: number, sy: number, tx: number, ty: number, r = 24): string {
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1) return '';
  const ox = (dx / dist) * r;
  const oy = (dy / dist) * r;
  return `M${sx + ox},${sy + oy}L${tx - ox},${ty - oy}`;
}

function renderSpouseNodes(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  nodes: d3.HierarchyPointNode<TreeNode>[],
  persons: Person[],
  relationships: Relationship[],
  basePerson: Person | null,
  nodeW: number,
  hGap: number,
  onSelect: (p: Person) => void,
  coupleBarPairs: Set<string> = new Set(),
  defs: d3.Selection<SVGDefsElement, unknown, null, undefined> = d3.select<SVGDefsElement, unknown>(document.createElementNS('http://www.w3.org/2000/svg', 'defs')),
  extraRenderedIds: Set<string> = new Set(),
) {
  const renderedIds = new Set([...nodes.map(n => n.data.person.id), ...extraRenderedIds]);

  nodes.forEach(node => {
    const spouseRels = relationships.filter(
      r => r.type === 'spouse' &&
        (r.fromId === node.data.person.id || r.toId === node.data.person.id),
    );

    for (const rel of spouseRels) {
      const spouseId = rel.fromId === node.data.person.id ? rel.toId : rel.fromId;
      if (renderedIds.has(spouseId)) continue;
      const spouse = persons.find(p => p.id === spouseId);
      if (!spouse) continue;
      renderedIds.add(spouseId);

      const sx = node.x - (nodeW + hGap / 2);
      const sy = node.y;

      // Dashed gold connector — skipped when a couple bar covers this pair
      if (!coupleBarPairs.has(`${node.data.person.id}:${spouseId}`)) {
        g.append('line')
          .attr('x1', node.x - 24).attr('y1', node.y)
          .attr('x2', sx + 24).attr('y2', sy)
          .attr('stroke', colors.edgeSpouse)
          .attr('stroke-width', 1)
          .attr('stroke-dasharray', '4,3');
      }

      const spouseG = g.append('g')
        .attr('transform', `translate(${sx},${sy})`)
        .style('cursor', 'pointer')
        .on('click', () => onSelect(spouse));

      const spouseColor = TYPE_COLOR[spouse.type];
      const spouseFill = TYPE_FILL[spouse.type];
      appendNodeContent(spouseG, spouse, 24, 1, spouseColor, spouseFill, defs);
      spouseG.select<SVGCircleElement>('circle').attr('stroke-dasharray', '3,2');

      // Render the spouse's ancestor chain above their floating node
      renderAncestorChain(g, spouseId, sx, sy, persons, relationships, renderedIds, onSelect, defs, nodeW, hGap);
    }
  });
}

/**
 * Draws all parent-child edges using orthogonal (H + V) segments only.
 *
 * For each tree node that has children:
 *   - If a floating co-parent spouse exists: horizontal couple bar + vertical drop from midpoint
 *   - Otherwise: straight vertical drop from the parent circle bottom
 *   - Horizontal sibling bus spanning all children (extended to meet the drop)
 *   - Vertical drops from bus to each child circle top
 *
 * Returns coupleBarPairs so renderSpouseNodes can suppress the dashed connector for those pairs.
 */
function renderOrthogonalEdges(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  nodes: d3.HierarchyPointNode<TreeNode>[],
  persons: Person[],
  relationships: Relationship[],
  nodeW: number,
  hGap: number,
): Set<string> {
  const coupleBarPairs = new Set<string>();
  const nodeById = new Map(nodes.map(n => [n.data.person.id, n]));
  const processedSpouseIds = new Set<string>();

  for (const node of nodes) {
    const treeChildren = node.children ?? [];
    if (treeChildren.length === 0) continue;

    const pid = node.data.person.id;
    const px = node.x;
    const py = node.y;
    const childY = treeChildren[0].y; // all siblings at the same depth share a y
    const busY = (py + childY) / 2;

    // Vertical drop from parent center — D3 centers px over children; circle drawn on top covers overlap
    let dropX = px;
    let dropStartY = py;

    // Look for a floating co-parent whose children overlap with the tree children
    const spouseRels = relationships.filter(
      r => r.type === 'spouse' && (r.fromId === pid || r.toId === pid),
    );
    for (const sRel of spouseRels) {
      const spouseId = sRel.fromId === pid ? sRel.toId : sRel.fromId;
      if (nodeById.has(spouseId)) continue; // spouse is a main-tree node, skip
      if (processedSpouseIds.has(spouseId)) continue;

      const spouseChildIds = new Set(
        relationships.filter(r => r.type === 'parent' && r.fromId === spouseId).map(r => r.toId),
      );
      if (!treeChildren.some(c => spouseChildIds.has(c.data.person.id))) continue;

      processedSpouseIds.add(spouseId);
      coupleBarPairs.add(`${pid}:${spouseId}`);

      const sx = px - (nodeW + hGap / 2);

      // Horizontal couple bar (circle edge to circle edge)
      g.append('line')
        .attr('x1', sx + 24).attr('y1', py)
        .attr('x2', px - 24).attr('y2', py)
        .attr('stroke', colors.edgeSpouse)
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '4,3');

      // Drop from couple bar midpoint — halfway between the two parent circles
      dropX = (sx + px) / 2;
      break; // one co-parent per node
    }

    const minCx = Math.min(...treeChildren.map(c => c.x));
    const maxCx = Math.max(...treeChildren.map(c => c.x));

    // Vertical stem from parent/couple to bus level
    g.append('line')
      .attr('x1', dropX).attr('y1', dropStartY)
      .attr('x2', dropX).attr('y2', busY)
      .attr('stroke', colors.edgeParent)
      .attr('stroke-width', 1);

    // Horizontal sibling bus — always spans from min to max child x,
    // extended to include the stem landing point if it falls outside
    g.append('line')
      .attr('x1', Math.min(dropX, minCx)).attr('y1', busY)
      .attr('x2', Math.max(dropX, maxCx)).attr('y2', busY)
      .attr('stroke', colors.edgeParent)
      .attr('stroke-width', 1);

    // Vertical drops from bus to each child circle top
    for (const child of treeChildren) {
      g.append('line')
        .attr('x1', child.x).attr('y1', busY)
        .attr('x2', child.x).attr('y2', childY - 24)
        .attr('stroke', colors.edgeParent)
        .attr('stroke-width', 1);
    }
  }

  return coupleBarPairs;
}

type TreeMode = 'base' | 'all';

interface ComponentInfo {
  roots: Person[];
  nodeCount: number;
  persons: Person[];
}

function findConnectedComponents(persons: Person[], relationships: Relationship[]): ComponentInfo[] {
  const nonSocial = relationships.filter(r => r.type !== 'social');
  const adj = new Map<string, Set<string>>();
  for (const p of persons) adj.set(p.id, new Set());
  for (const r of nonSocial) {
    adj.get(r.fromId)?.add(r.toId);
    adj.get(r.toId)?.add(r.fromId);
  }

  const visited = new Set<string>();
  const childIds = new Set(nonSocial.filter(r => r.type === 'parent').map(r => r.toId));
  const components: ComponentInfo[] = [];

  for (const person of persons) {
    if (visited.has(person.id)) continue;
    const component: Person[] = [];
    const queue = [person.id];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      const p = persons.find(p => p.id === id);
      if (p) component.push(p);
      for (const neighbor of adj.get(id) ?? []) {
        if (!visited.has(neighbor)) queue.push(neighbor);
      }
    }
    const roots = component.filter(p => !childIds.has(p.id));
    components.push({ roots: roots.length > 0 ? roots : [component[0]], nodeCount: component.length, persons: component });
  }

  return components.sort((a, b) => b.nodeCount - a.nodeCount);
}

export default function FamilyTreeView() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [persons, setPersons] = useState<Person[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [basePerson, setBasePerson] = useState<Person | null>(null);
  const [baseCouple, setBaseCouple] = useState<{ p1: Person; p2: Person } | null>(null);
  const [selected, setSelected] = useState<Person | null>(null);
  const [showBasePicker, setShowBasePicker] = useState(false);
  const [editTarget, setEditTarget] = useState<Person | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ person: Person; relCount: number } | null>(null);
  const [treeMode, setTreeMode] = useState<TreeMode>('base');
  const [focusedComponentIdx, setFocusedComponentIdx] = useState(0);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const componentXRef = useRef<number[]>([]);

  const load = useCallback(async () => {
    const [ps, rs] = await Promise.all([getAllPersons(), getAllRelationships()]);
    setPersons(ps);
    setRelationships(rs);
    if (!basePerson && ps.length > 0) setBasePerson(ps[0]);
  }, [basePerson]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!svgRef.current || persons.length === 0) return;
    if (treeMode === 'base' && basePerson) renderTree();
    else if (treeMode === 'all') renderAllTrees();
  }, [treeMode, basePerson, persons, relationships]);

  useEffect(() => {
    if (treeMode !== 'all' || !svgRef.current || !zoomRef.current) return;
    const cx = componentXRef.current[focusedComponentIdx];
    if (cx === undefined) return;
    const width = svgRef.current.clientWidth || 800;
    const height = svgRef.current.clientHeight || 600;
    d3.select(svgRef.current)
      .transition().duration(500)
      .call(zoomRef.current.translateTo, cx, height / 3);
  }, [focusedComponentIdx, treeMode]);

  function renderTree() {
    if (!svgRef.current || !basePerson) return;
    const root = buildTree(basePerson.id, persons, relationships);
    if (!root) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = svgRef.current.clientWidth || 800;
    const height = svgRef.current.clientHeight || 600;
    const nodeW = 120, nodeH = 50, hGap = 40, vGap = 80;
    const treeLayoutFn = d3.tree<TreeNode>().nodeSize([nodeW + hGap, nodeH + vGap]);

    // Layout main tree
    const hierarchy = treeToD3(root);
    treeLayoutFn(hierarchy);
    const mainNodes = hierarchy.descendants() as d3.HierarchyPointNode<TreeNode>[];
    const baseNode = mainNodes[0]; // root is always first
    const mainNodeIds = new Set(mainNodes.map(n => n.data.person.id));

    // Build spouse ancestor trees: for each external spouse who has an ancestor lineage,
    // build their tree and translate it so the spouse node aligns with the floating spouse position.
    interface SpouseTree {
      spouseId: string;
      nodes: d3.HierarchyPointNode<TreeNode>[];
      tx: number; // translation to apply to the sub-g
      ty: number;
    }
    const spouseTrees: SpouseTree[] = [];
    const renderedInSpouseTree = new Set<string>(); // suppress floating node for these

    const floatX = baseNode.x - (nodeW + hGap / 2);
    const floatY = baseNode.y;

    const extSpouseIds = relationships
      .filter(r => r.type === 'spouse' && (r.fromId === basePerson.id || r.toId === basePerson.id))
      .map(r => r.fromId === basePerson.id ? r.toId : r.fromId)
      .filter(id => !mainNodeIds.has(id));

    for (const spouseId of extSpouseIds) {
      const ancestorRoots = findPersonRoots(spouseId, persons, relationships)
        .filter(r => r.id !== spouseId); // empty means spouse has no parents → show as floating node
      if (ancestorRoots.length === 0) continue;

      for (const aRoot of ancestorRoots) {
        const aTree = buildTree(aRoot.id, persons, relationships);
        if (!aTree) continue;
        const aHierarchy = d3.hierarchy(aTree, n => n.children.length ? n.children : null);
        treeLayoutFn(aHierarchy);
        const aNodes = aHierarchy.descendants() as d3.HierarchyPointNode<TreeNode>[];
        const spouseNodeInTree = aNodes.find(n => n.data.person.id === spouseId);
        if (!spouseNodeInTree) continue;
        spouseTrees.push({
          spouseId,
          nodes: aNodes,
          tx: floatX - spouseNodeInTree.x,
          ty: floatY - spouseNodeInTree.y,
        });
        renderedInSpouseTree.add(spouseId);
      }
    }

    const g = svg.append('g');
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 3])
      .on('zoom', (event) => { g.attr('transform', event.transform); });
    svg.call(zoom);
    const svgDefs = svg.append<SVGDefsElement>('defs');

    // Render spouse ancestor trees (edges first, then nodes)
    for (const st of spouseTrees) {
      const stG = g.append('g').attr('transform', `translate(${st.tx},${st.ty})`);
      const stCoupleBarPairs = renderOrthogonalEdges(
        stG as unknown as d3.Selection<SVGGElement, unknown, null, undefined>,
        st.nodes, persons, relationships, nodeW, hGap,
      );
      const stNodeG = stG.selectAll('g.node').data(st.nodes).enter().append('g')
        .attr('class', 'node')
        .attr('transform', d => `translate(${d.x},${d.y})`)
        .style('cursor', 'pointer')
        .on('click', (_, d) => setSelected(d.data.person));
      stNodeG.each(function(d) {
        const person = d.data.person;
        appendNodeContent(
          d3.select<SVGGElement, typeof d>(this), person, 24,
          person.id === st.spouseId ? 2 : 1,
          TYPE_COLOR[person.type], TYPE_FILL[person.type], svgDefs,
        );
      });
      // Suppress floating nodes for people already in main tree
      renderSpouseNodes(
        stG as unknown as d3.Selection<SVGGElement, unknown, null, undefined>,
        st.nodes, persons, relationships, null, nodeW, hGap,
        setSelected, stCoupleBarPairs, svgDefs, mainNodeIds,
      );
    }

    // Main tree edges
    const coupleBarPairs = renderOrthogonalEdges(g, mainNodes, persons, relationships, nodeW, hGap);

    // If basePerson has a spouse in an ancestor tree but no children (no couple bar drawn),
    // draw an explicit dashed spouse connector.
    for (const st of spouseTrees) {
      if (!coupleBarPairs.has(`${basePerson.id}:${st.spouseId}`) &&
          !coupleBarPairs.has(`${st.spouseId}:${basePerson.id}`)) {
        const sx = floatX, sy = floatY, tx2 = baseNode.x, ty2 = baseNode.y;
        const dist = Math.abs(tx2 - sx);
        if (dist > 48) {
          g.append('line')
            .attr('x1', sx + 24).attr('y1', sy)
            .attr('x2', tx2 - 24).attr('y2', ty2)
            .attr('stroke', colors.edgeSpouse)
            .attr('stroke-width', 1)
            .attr('stroke-dasharray', '4,3');
        }
      }
    }

    // Main tree nodes
    const nodeG = g.selectAll('g.node')
      .data(mainNodes)
      .enter().append('g')
      .attr('class', 'node')
      .attr('transform', d => {
        const dn = d as d3.HierarchyPointNode<TreeNode>;
        return `translate(${dn.x},${dn.y})`;
      })
      .style('cursor', 'pointer')
      .on('click', (_, d) => { setSelected(d.data.person); });

    nodeG.each(function(d) {
      const person = d.data.person;
      appendNodeContent(
        d3.select<SVGGElement, typeof d>(this),
        person, 24,
        person.id === basePerson?.id ? 2 : 1,
        TYPE_COLOR[person.type], TYPE_FILL[person.type],
        svgDefs,
      );
    });

    // Floating spouses — skip anyone already rendered in a spouse ancestor tree
    renderSpouseNodes(g, mainNodes, persons, relationships, basePerson, nodeW, hGap, setSelected, coupleBarPairs, svgDefs, renderedInSpouseTree);

    // Center over combined bounding box (main tree + all spouse trees)
    const allXs: number[] = [...mainNodes.map(n => n.x)];
    const allYs: number[] = [...mainNodes.map(n => n.y)];
    for (const st of spouseTrees) {
      for (const n of st.nodes) { allXs.push(n.x + st.tx); allYs.push(n.y + st.ty); }
    }
    const minX = Math.min(...allXs), maxX = Math.max(...allXs);
    const minY = Math.min(...allYs), maxY = Math.max(...allYs);
    const cx = width / 2 - (minX + maxX) / 2;
    const cy = height / 2 - (minY + maxY) / 2;
    g.attr('transform', `translate(${cx},${cy})`);
  }

  function renderAllTrees() {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = svgRef.current.clientWidth || 800;
    const height = svgRef.current.clientHeight || 600;
    const nodeW = 120, nodeH = 50, hGap = 40, vGap = 80;
    const treeSepGap = 160;

    const svgDefs = svg.append<SVGDefsElement>('defs');
    const g = svg.append('g');
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 3])
      .on('zoom', event => g.attr('transform', event.transform));
    svg.call(zoom);
    zoomRef.current = zoom;

    const components = findConnectedComponents(persons, relationships);
    let currentX = 0;
    const xOffsets: number[] = [];

    components.forEach(comp => {
      const tree = buildTree(comp.roots[0].id, persons, relationships);
      if (!tree) { xOffsets.push(currentX); return; }

      const hierarchy = d3.hierarchy(tree, n => n.children.length ? n.children : null);
      d3.tree<TreeNode>().nodeSize([nodeW + hGap, nodeH + vGap])(hierarchy);

      const nodes = hierarchy.descendants() as d3.HierarchyPointNode<TreeNode>[];
      const xs = nodes.map(n => n.x);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const treeW = maxX - minX + nodeW;
      const offsetX = currentX - minX + nodeW / 2;
      xOffsets.push(offsetX + (minX + treeW / 2));

      const subG = g.append('g').attr('transform', `translate(${offsetX}, 80)`);

      const subCoupleBarPairs = renderOrthogonalEdges(
        subG as unknown as d3.Selection<SVGGElement, unknown, null, undefined>,
        nodes, persons, relationships, nodeW, hGap,
      );

      const nodeG = subG.selectAll('g.node')
        .data(nodes)
        .enter().append('g')
        .attr('class', 'node')
        .attr('transform', d => `translate(${d.x},${d.y})`)
        .style('cursor', 'pointer')
        .on('click', (_, d) => setSelected(d.data.person));

      nodeG.each(function(d) {
        const person = d.data.person;
        appendNodeContent(
          d3.select<SVGGElement, typeof d>(this),
          person, 24,
          person.id === comp.roots[0].id ? 2 : 1,
          TYPE_COLOR[person.type], TYPE_FILL[person.type],
          svgDefs,
        );
      });

      renderSpouseNodes(
        subG as unknown as d3.Selection<SVGGElement, unknown, null, undefined>,
        nodes, persons, relationships, null, nodeW, hGap,
        setSelected, subCoupleBarPairs, svgDefs,
      );

      currentX += treeW + treeSepGap;
    });

    componentXRef.current = xOffsets;
    g.attr('transform', `translate(${width / 2 - currentX / 2}, ${height / 3})`);
  }

  async function handleUpdate(data: CreatePersonInput) {
    if (!editTarget) return;
    await updatePerson(editTarget.id, data);
    setEditTarget(null);
    setShowForm(false);
    await load();
    if (selected?.id === editTarget.id) {
      const updated = persons.find(p => p.id === editTarget.id);
      if (updated) setSelected({ ...updated, ...data } as Person);
    }
  }

  async function handleDeleteInit(person: Person) {
    const relCount = await getRelationshipCount(person.id);
    setDeleteTarget({ person, relCount });
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    await deletePerson(deleteTarget.person.id);
    if (selected?.id === deleteTarget.person.id) setSelected(null);
    if (basePerson?.id === deleteTarget.person.id) setBasePerson(null);
    setDeleteTarget(null);
    await load();
  }

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{
          padding: '14px 20px',
          borderBottom: `1px solid ${colors.sidebarBorder}`,
          display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
        }}>
          <span style={{ fontSize: 13, color: colors.greenDim, letterSpacing: 1.5 }}>
            // FAMILY TREE VIEW
          </span>
          {treeMode === 'base' && basePerson && (
            <span style={{ fontSize: 12, color: colors.textDim }}>
              Base: <span style={{ color: colors.gold }}>
                {baseCouple
                  ? `${baseCouple.p1.name.split(' ')[0]} & ${baseCouple.p2.name.split(' ')[0]}`
                  : basePerson.name}
              </span>
            </span>
          )}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            {(['base', 'all'] as TreeMode[]).map(mode => (
              <button
                key={mode}
                onClick={() => setTreeMode(mode)}
                style={{
                  background: treeMode === mode ? 'rgba(60,179,113,0.1)' : 'transparent',
                  border: `1px solid ${treeMode === mode ? colors.greenBorder : 'rgba(240,224,196,0.12)'}`,
                  color: treeMode === mode ? colors.green : colors.textFaint,
                  padding: '5px 12px', fontSize: 11, letterSpacing: 1.5, cursor: 'pointer',
                }}
              >
                {mode === 'base' ? 'BASE PARENT' : 'ALL TREES'}
              </button>
            ))}
            {treeMode === 'base' && (
              <button
                onClick={() => setShowBasePicker(true)}
                style={{
                  background: 'rgba(200,160,32,0.06)',
                  border: `1px solid rgba(200,160,32,0.25)`,
                  color: colors.goldDim,
                  padding: '5px 14px', fontSize: 11, letterSpacing: 1.5, cursor: 'pointer',
                }}
              >
                CHANGE BASE COUPLE
              </button>
            )}
          </div>
        </div>

        {/* SVG Canvas area with optional tree list panel */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {treeMode === 'all' && (
            <div style={{
              width: 180, background: colors.sidebar,
              borderRight: `1px solid ${colors.sidebarBorder}`,
              display: 'flex', flexDirection: 'column', flexShrink: 0,
            }}>
              <div style={{ fontSize: 10, color: colors.textFaint, letterSpacing: 2, padding: '12px 14px 8px', borderBottom: `1px solid rgba(200,160,32,0.08)` }}>
                ISOLATED TREES
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {findConnectedComponents(persons, relationships).map((comp, idx) => (
                  <div
                    key={comp.roots[0].id}
                    onClick={() => setFocusedComponentIdx(idx)}
                    style={{
                      padding: '9px 14px', cursor: 'pointer',
                      background: focusedComponentIdx === idx ? 'rgba(60,179,113,0.07)' : 'transparent',
                      borderLeft: focusedComponentIdx === idx ? `2px solid ${colors.greenBorder}` : '2px solid transparent',
                      borderBottom: `1px solid rgba(200,160,32,0.05)`,
                    }}
                  >
                    <div style={{ fontSize: 13, color: focusedComponentIdx === idx ? colors.green : colors.text }}>
                      {comp.roots.slice(0, 2).map(r => r.name.split(' ')[0]).join(' & ')}{comp.roots.length > 2 ? ` +${comp.roots.length - 2}` : ''}
                    </div>
                    <div style={{ fontSize: 11, color: colors.textFaint, marginTop: 2 }}>
                      {comp.nodeCount} node{comp.nodeCount !== 1 ? 's' : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SVG Canvas */}
          {persons.length === 0 ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 13, fontStyle: 'italic' }}>
              No nodes in the archive. Add persons in Family Forest first.
            </div>
          ) : (
            <svg ref={svgRef} style={{ flex: 1, width: '100%', height: '100%' }} />
          )}
        </div>

        {/* Base parent picker */}
        {showBasePicker && (
          <div style={{
            position: 'fixed', inset: 0,
            background: 'rgba(18,13,6,0.85)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 100,
          }} onClick={() => setShowBasePicker(false)}>
            <div onClick={e => e.stopPropagation()} style={{
              background: colors.sidebar,
              border: `1px solid ${colors.goldBorder}`,
              width: 380, maxHeight: 500,
              display: 'flex', flexDirection: 'column',
            }}>
              <div style={{ padding: '16px 18px', fontSize: 12, color: colors.gold, letterSpacing: 2, borderBottom: `1px solid ${colors.goldBorder}` }}>
                // SELECT BASE COUPLE
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {/* Couples */}
                {relationships.filter(r => r.type === 'spouse').length > 0 && (
                  <div style={{ padding: '7px 18px 4px', fontSize: 10, color: colors.textFaint, letterSpacing: 2 }}>COUPLES</div>
                )}
                {relationships.filter(r => r.type === 'spouse').map(r => {
                  const p1 = persons.find(p => p.id === r.fromId);
                  const p2 = persons.find(p => p.id === r.toId);
                  if (!p1 || !p2) return null;
                  const isActive = baseCouple && basePerson?.id === p1.id && baseCouple.p2.id === p2.id;
                  return (
                    <div
                      key={r.id}
                      onClick={() => { setBasePerson(p1); setBaseCouple({ p1, p2 }); setShowBasePicker(false); }}
                      style={{
                        padding: '10px 18px', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: 8,
                        color: isActive ? colors.green : colors.text,
                        borderBottom: `1px solid rgba(200,160,32,0.06)`,
                        background: isActive ? 'rgba(60,179,113,0.06)' : 'transparent',
                        fontSize: 14,
                      }}
                    >
                      <span style={{ color: colors.goldDim, fontSize: 13 }}>♡</span>
                      <div>
                        <div>{p1.name.split(' ')[0]} & {p2.name.split(' ')[0]}</div>
                        <div style={{ fontSize: 11, color: colors.textFaint, marginTop: 1 }}>
                          {p1.name} / {p2.name}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {/* Individuals fallback */}
                <div style={{ padding: '8px 18px 4px', fontSize: 10, color: colors.textFaint, letterSpacing: 2, borderTop: `1px solid rgba(200,160,32,0.08)`, marginTop: 4 }}>
                  INDIVIDUALS
                </div>
                {persons.map(p => (
                  <div
                    key={p.id}
                    onClick={() => { setBasePerson(p); setBaseCouple(null); setShowBasePicker(false); }}
                    style={{
                      padding: '9px 18px', cursor: 'pointer', fontSize: 13,
                      color: !baseCouple && basePerson?.id === p.id ? colors.green : colors.textFaint,
                      borderBottom: `1px solid rgba(200,160,32,0.04)`,
                      background: !baseCouple && basePerson?.id === p.id ? 'rgba(60,179,113,0.04)' : 'transparent',
                    }}
                  >
                    {p.name}
                    <span style={{ fontSize: 11, color: 'rgba(240,224,196,0.2)', marginLeft: 8 }}>{p.type}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {selected && (
        <PersonDetailPanel
          person={selected}
          onEdit={() => { setEditTarget(selected); setShowForm(true); }}
          onDelete={() => handleDeleteInit(selected)}
          onPersonChanged={load}
        />
      )}

      {showForm && editTarget && (
        <PersonFormModal
          person={editTarget}
          onSave={handleUpdate}
          onClose={() => { setShowForm(false); setEditTarget(null); }}
        />
      )}

      {deleteTarget && (
        <DeleteConfirmModal
          personName={deleteTarget.person.name}
          relationshipCount={deleteTarget.relCount}
          onConfirm={handleDeleteConfirm}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

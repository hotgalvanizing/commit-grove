// Extract heights from an unmodified VibeSkyline Core 3MF. Never render the
// supplied XML, follow package relationships or copy input meshes to exports.
import { unzipSync } from '../vendor/fflate.js';

const CORE = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
const MODEL = '3D/3dmodel.model';
const GROUPS = 'material-groups.json';
const LIMIT = 8 * 1024 * 1024;
const EPS = 0.001; // mm
const PITCH = 3;
const COLUMNS = 54;
const ORIGINAL = '请选用 VibeSkyline 直接导出的原始 GitHub Core 3MF。';

class ImportError extends Error {}
function check(ok, message = ORIGINAL) {
  if (!ok) throw new ImportError(message);
}

function unpack(bytes) {
  check(bytes instanceof Uint8Array && bytes.length >= 22);
  check(bytes.length <= LIMIT, '3MF 文件超过 8 MiB。');
  // fflate uses originalSize to allocate its inflation buffer. Validate the
  // member before inflation and never inflate unrelated parts or duplicates.
  let entries = 0;
  const expected = new Map();
  const files = unzipSync(bytes, {
    filter({ name, size, originalSize, compression }) {
      check(++entries <= 32 && (!name.toLowerCase().endsWith('.model') || name === MODEL));
      if (name !== MODEL && name !== GROUPS) return false;
      check(!expected.has(name));
      const supported = originalSize > 0 && originalSize <= (name === MODEL ? LIMIT : 65536)
        && size > 0 && size <= bytes.length
        && (compression === 8 || (compression === 0 && size === originalSize));
      check(supported, '3MF 内部数据过大或压缩格式不受支持。');
      expected.set(name, originalSize);
      return true;
    },
  });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  function text(name) {
    check(files[name] && files[name].length === expected.get(name));
    return decoder.decode(files[name]);
  }
  const groups = JSON.parse(text(GROUPS));
  check(groups?.schema === 'vibeskyline.material-groups.v2' && Array.isArray(groups.assignments),
    '只支持含 v2 材质分组的 VibeSkyline 3MF。');
  const xml = text(MODEL);
  check(!/<!|\0|<\?(?!xml\s)/i.test(xml), '不支持带 DTD、实体声明或异常编码的模型。');
  let tags = 0;
  for (let i = xml.indexOf('<'); i >= 0; i = xml.indexOf('<', i + 1)) {
    check(++tags < 150000, '模型结构过于复杂。');
  }
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  check(!doc.querySelector('parsererror'), '3MF 的模型 XML 不完整。');
  check(!doc.querySelector('[transform]'), '不支持经过变换的 3MF，请重新导出原始模型。');
  return findMeshes(doc.documentElement, groups.assignments);
}

function children(element, name) {
  return Array.from(element.children).filter(e => e.namespaceURI === CORE && e.localName === name);
}

function nested(element, parent, name) {
  return children(element, parent).flatMap(e => children(e, name));
}

function findMeshes(root, assignments) {
  check(root.namespaceURI === CORE && root.localName === 'model'
    && root.getAttribute('unit') === 'millimeter'
    && children(root, 'metadata').some(e => e.getAttribute('name') === 'Title'
      && e.textContent.startsWith('VibeSkyline Core 3MF')));
  const records = nested(root, 'resources', 'object');
  const objects = new Map(records.map(e => [e.getAttribute('id'), e]));
  const build = nested(root, 'build', 'item');
  check(objects.size === records.length && !objects.has(null) && build.length === 1, '模型装配不唯一。');
  const assemblyId = build[0].getAttribute('objectid');
  const assembly = objects.get(assemblyId);
  check(assembly?.getAttribute('name') === 'VibeSkyline assembly');
  objects.delete(assemblyId);
  const parts = nested(assembly, 'components', 'component').map(e => e.getAttribute('objectid'));
  const ids = assignments.map(a => String(a.objectId));
  check([parts, ids].every(list => list.length === objects.size && new Set(list).size === list.length
    && list.every(id => objects.has(id))), '模型与材质分组不匹配。');
  function mesh(role) {
    const matches = assignments.filter(a => Array.isArray(a.roles) && a.roles.includes(role));
    check(matches.length === 1, '底座与 GitHub 柱群须各有一个材质分组。');
    const [part] = matches;
    check(role !== 'source:github' || part.roles.length === 1, 'GitHub 柱群须单独成组。');
    const found = children(objects.get(String(part.objectId)), 'mesh');
    check(found.length === 1, '材质分组没有唯一网格。');
    return found[0];
  }
  return [mesh('base'), mesh('source:github')];
}

function vertices(mesh) {
  const points = nested(mesh, 'vertices', 'vertex');
  check(points.length, '模型缺少顶点。');
  return points.map(p => ['x', 'y', 'z'].map(axis => {
    const value = p.getAttribute(axis)?.trim();
    check(value && Math.abs(Number(value)) < 10000, '顶点坐标超出范围。');
    return Number(value);
  }));
}

// Require all eight corners and two consistently wound triangles per face.
function box(points, faces) {
  check(points.length === 8 && faces.size === 12, '柱群包含非长方体的连通件。');
  const axes = [0, 1, 2].map(k => points.map(p => p[k]));
  check(axes.every(axis => new Set(axis).size === 2) && new Set(points.map(String)).size === 8,
    '柱子存在倾斜、缺角或重复顶点。');
  const [x, y, z] = axes.map(axis => Math.min(...axis));
  const [dx, dy, height] = axes.map(axis => Math.max(...axis) - Math.min(...axis));
  check(Math.abs(dx - dy) < EPS && dx > EPS && dx < PITCH && height > EPS,
    '只支持彼此分开的竖直方柱。');
  const sides = new Map(), edges = new Set();
  // A box has eight vertices, so 8 * from + to identifies a directed edge.
  const broken = '方柱表面不完整或方向不一致。';
  for (const [a, b, c] of faces) {
    const k = a.findIndex((v, i) => v === b[i] && v === c[i]);
    check(k !== -1, '柱子含有不在外壁上的三角面。');
    const side = k + ':' + a[k];
    sides.set(side, (sides.get(side) || 0) + 1);
    const i = points.indexOf(a), j = points.indexOf(b), last = points.indexOf(c);
    edges.add(i * 8 + j);
    edges.add(j * 8 + last);
    edges.add(last * 8 + i);
  }
  check(sides.size === 6 && [...sides.values()].every(n => n === 2)
    && edges.size === 36 && [...edges].every(e => edges.has((e % 8) * 8 + Math.floor(e / 8))), broken);
  return { x, y, z, width: dx, height };
}

function boxes(mesh) {
  const points = vertices(mesh);
  const triangles = nested(mesh, 'triangles', 'triangle');
  check(points.length <= 8 * 7 * COLUMNS && points.length % 8 === 0
    && triangles.length === points.length / 8 * 12, '只支持原始独立方柱，最多 54 列。');
  // Traverse connected triangles instead of assuming a specific vertex order.
  const linked = new Map(points.map(p => [p, []]));
  for (const triangle of triangles) {
    const face = ['v1', 'v2', 'v3'].map(key => {
      const value = triangle.getAttribute(key);
      check(/^\d+$/.test(value) && Number(value) < points.length, '柱群面索引异常。');
      return points[Number(value)];
    });
    check(new Set(face).size === 3, '三角面有重复顶点。');
    for (const p of face) linked.get(p).push(face);
  }
  const result = [];
  for (const p of points) {
    if (!linked.has(p)) continue;
    const nodes = new Set([p]), faces = new Set();
    // Set iteration also visits members added in the body of the loop.
    for (const node of nodes) {
      for (const face of linked.get(node)) {
        faces.add(face);
        for (const next of face) nodes.add(next);
      }
      linked.delete(node);
    }
    result.push(box([...nodes], faces));
  }
  return result;
}

function grid(base, pillars) {
  const bars = boxes(pillars);
  const [x0, y0, z0] = ['x', 'y', 'z'].map(k => Math.min(...bars.map(b => b[k])));
  const baseZ = vertices(base).reduce((top, p) => Math.max(top, p[2]), -Infinity);
  check(Math.abs(baseZ - z0) < EPS, '柱群底面与底座顶面不一致。');
  const rows = Array.from({ length: 7 }, () => Array(COLUMNS).fill(null));
  let length = 0;
  for (const { x, y, z, width, height } of bars) {
    const col = Math.round((x - x0) / PITCH), row = Math.round((y - y0) / PITCH);
    check(col < COLUMNS && row < 7 && Math.abs(x - x0 - col * PITCH) < EPS
      && Math.abs(y - y0 - row * PITCH) < EPS && Math.abs(z - z0) < EPS
      && Math.abs(width - bars[0].width) < EPS, '仅支持等宽、等底高、3 mm 节距的 7 行 GitHub 方柱。');
    check(rows[row][col] === null, '同一网格位置存在重复方柱。');
    rows[row][col] = Math.round(height * 10000) / 10000;
    length = Math.max(length, col + 1);
  }
  check(rows.every(row => row.some(h => h !== null)), '需要完整的 7 行数据。');
  return rows.map(row => row.slice(0, length));
}

/** Seven rows front to back, columns left to right, in mm. Missing cells are null. */
export function read3MF(bytes) {
  try {
    return grid(...unpack(bytes));
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError('无法读取原始 VibeSkyline 3MF，请检查文件是否损坏或已被另存。');
  }
}

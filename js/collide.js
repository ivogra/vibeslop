// Collision resolution helpers — runtime push-outs used by scene `collide(p)` functions.

// Push `p` out of every circle collider ({x, z, r}); `margin` widens each by the player radius.
export function circleCollide(p, colliders, margin = 0.35) {
  for (const c of colliders || []) {
    const dx = p.x - c.x, dz = p.z - c.z;
    const d2 = dx * dx + dz * dz;
    const rr = c.r + margin;
    if (d2 < rr * rr && d2 > 1e-6) {
      const dd = Math.sqrt(d2);
      p.x = c.x + dx / dd * rr;
      p.z = c.z + dz / dd * rr;
    }
  }
}

// Push `p` out of an AABB to its nearest face.
export function boxCollide(p, b) {
  if (p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ) {
    const dl = p.x - b.minX, dr = b.maxX - p.x;
    const dn = p.z - b.minZ, df = b.maxZ - p.z;
    const m = Math.min(dl, dr, dn, df);
    if (m === dl) p.x = b.minX;
    else if (m === dr) p.x = b.maxX;
    else if (m === dn) p.z = b.minZ;
    else p.z = b.maxZ;
  }
}
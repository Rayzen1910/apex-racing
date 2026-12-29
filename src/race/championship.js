// Pure-JS Grand Prix championship points & cumulative driver standings persistence.
// Zero Three.js, cannon-es, or DOM imports so Node unit tests run directly.

export const CHAMPIONSHIP_STORAGE_KEY = 'APEX_RACING_CHAMPIONSHIP_V1'

export const POINTS_TABLE = Object.freeze([25, 18, 15, 12, 10, 8, 6, 4, 2, 1])

function getDefaultStorage() {
  return typeof localStorage !== 'undefined' ? localStorage : null
}

export function getPointsForPosition(position) {
  const pos = Number(position)
  if (!Number.isInteger(pos) || pos < 1 || pos > POINTS_TABLE.length) return 0
  return POINTS_TABLE[pos - 1]
}

export function createEmptyChampionship() {
  return {
    version: 1,
    rounds: 0,
    drivers: {},
  }
}

function cleanInt(v, min = 0) {
  const n = Number(v)
  return Number.isInteger(n) && n >= min ? n : min
}

export function normalizeChampionship(raw) {
  const base = createEmptyChampionship()
  if (!raw || typeof raw !== 'object') return base
  base.rounds = cleanInt(raw.rounds, 0)
  if (!raw.drivers || typeof raw.drivers !== 'object') return base
  for (const [id, entry] of Object.entries(raw.drivers)) {
    if (!id || !entry || typeof entry !== 'object') continue
    base.drivers[id] = {
      id,
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim().slice(0, 32) : id,
      code: typeof entry.code === 'string' && entry.code.trim() ? entry.code.trim().toUpperCase().slice(0, 3) : 'DRV',
      team: typeof entry.team === 'string' && entry.team.trim() ? entry.team.trim().slice(0, 32) : 'Independent',
      color: typeof entry.color === 'string' && entry.color.trim() ? entry.color.trim() : '#E1062C',
      isPlayer: Boolean(entry.isPlayer),
      points: cleanInt(entry.points, 0),
      wins: cleanInt(entry.wins, 0),
      podiums: cleanInt(entry.podiums, 0),
      starts: cleanInt(entry.starts, 0),
    }
  }
  return base
}

export function loadChampionship(storage = getDefaultStorage()) {
  try {
    const raw = storage?.getItem(CHAMPIONSHIP_STORAGE_KEY)
    return normalizeChampionship(raw ? JSON.parse(raw) : null)
  } catch {
    return createEmptyChampionship()
  }
}

export function saveChampionship(championship, storage = getDefaultStorage()) {
  const clean = normalizeChampionship(championship)
  try {
    storage?.setItem(CHAMPIONSHIP_STORAGE_KEY, JSON.stringify(clean))
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  return clean
}

export function resetChampionship(storage = getDefaultStorage()) {
  const empty = createEmptyChampionship()
  try {
    storage?.removeItem(CHAMPIONSHIP_STORAGE_KEY)
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  return empty
}

export function awardRacePoints(standings, storage = getDefaultStorage()) {
  const championship = loadChampionship(storage)
  const awardedById = {}
  if (!Array.isArray(standings) || standings.length === 0) {
    return { awardedById, championship }
  }

  championship.rounds += 1
  for (let i = 0; i < standings.length; i++) {
    const row = standings[i]
    if (!row || !row.id) continue
    const pos = Number.isInteger(row.position) ? row.position : i + 1
    const pts = row.dnf ? 0 : getPointsForPosition(pos)
    awardedById[row.id] = pts

    const prev = championship.drivers[row.id]
    championship.drivers[row.id] = {
      id: row.id,
      name: row.name || prev?.name || row.id,
      code: row.code || prev?.code || 'DRV',
      team: row.team || prev?.team || 'Independent',
      color: row.color || prev?.color || '#E1062C',
      isPlayer: Boolean(row.isPlayer ?? prev?.isPlayer),
      points: (prev?.points ?? 0) + pts,
      wins: (prev?.wins ?? 0) + (pos === 1 ? 1 : 0),
      podiums: (prev?.podiums ?? 0) + (pos >= 1 && pos <= 3 ? 1 : 0),
      starts: (prev?.starts ?? 0) + 1,
    }
  }

  saveChampionship(championship, storage)
  return { awardedById, championship }
}

export function getSortedDriverStandings(championship) {
  const drivers = championship?.drivers
  if (!drivers || typeof drivers !== 'object') return []
  return Object.values(drivers).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    if (b.wins !== a.wins) return b.wins - a.wins
    if (b.podiums !== a.podiums) return b.podiums - a.podiums
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1
    return String(a.name).localeCompare(String(b.name))
  })
}

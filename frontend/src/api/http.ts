/**
 * HTTP API client for NeuroGraph backend.
 */

const API_BASE = '/api'

export interface IngestResponse {
  document_id: string
  chunk_id: string
  entities_found: number
  relationships_created: number
  message: string
}

export interface Entity {
  id: string
  name: string
  type: string
  aliases?: string[]
}

export interface NodeData {
  id: string
  name: string
  type: string
  degree?: number
}

export interface EdgeData {
  from: string
  to: string
  predicate: string
  confidence: number
  created_at: string
}

export interface NeighborhoodResponse {
  nodes: NodeData[]
  edges: EdgeData[]
}

export interface PathResponse {
  path: string[]
  length: number
}

export async function ingestText(text: string, title?: string): Promise<IngestResponse> {
  const response = await fetch(`${API_BASE}/ingest/text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, title }),
  })
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`)
  }
  
  return response.json()
}

export async function searchEntities(query: string): Promise<Entity[]> {
  const response = await fetch(`${API_BASE}/graph/search?q=${encodeURIComponent(query)}`)
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`)
  }
  
  return response.json()
}

export async function getNeighborhood(
  entityId: string,
  depth: number = 2,
  limit: number = 300
): Promise<NeighborhoodResponse> {
  const response = await fetch(
    `${API_BASE}/graph/neighborhood?entity_id=${encodeURIComponent(entityId)}&depth=${depth}&limit=${limit}`
  )
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`)
  }
  
  return response.json()
}

export async function findPath(
  fromId: string,
  toId: string,
  maxHops: number = 6
): Promise<PathResponse> {
  const response = await fetch(
    `${API_BASE}/graph/path?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}&max_hops=${maxHops}`
  )
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`)
  }
  
  return response.json()
}

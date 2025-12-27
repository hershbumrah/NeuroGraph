# Copilot Instructions (NeuroGraph)
You are a coding agent operating inside the NeuroGraph repository.
Follow these rules strictly.

## 0. High-Level Goal
Build a real-time Knowledge Graph pipeline using:
- FastAPI backend (REST + WebSocket)
- Neo4j for persistence
- React + Three.js frontend for neural-style visualization
The system must stream graph updates to the client as events:
- node_added
- edge_added
- signal_path

## 1. Tech Stack (Locked)
Backend:
- Python 3.11+
- FastAPI
- neo4j Python driver
- pydantic
- uvicorn
- (optional later) redis + celery

Frontend:
- React + TypeScript
- Vite
- Three.js
- WebSocket for live updates

Dev:
- docker-compose for neo4j + backend + frontend

Do not introduce unrelated frameworks (Django, Flask, Next.js, etc.)

## 2. Data Model (Locked)
Neo4j node labels:
- :Entity {id, name, type, aliases[], created_at, updated_at}
- :Document {id, title, created_at}
- :Chunk {id, doc_id, text, created_at}
- :Mention {id, chunk_id, text, start, end}

Neo4j relationships:
- (d:Document)-[:HAS_CHUNK]->(c:Chunk)
- (c:Chunk)-[:MENTIONS]->(m:Mention)
- (m:Mention)-[:REFERS_TO]->(e:Entity)
- (e1:Entity)-[:RELATED {predicate, confidence, evidence, source_doc_id, source_chunk_id, created_at}]->(e2:Entity)

All writes must attach provenance: source_doc_id and source_chunk_id.

## 3. Event Protocol (Locked)
Backend emits JSON events to WebSocket clients:
### node_added
{
  "type": "node_added",
  "node": { "id": "...", "name": "...", "entity_type": "..." }
}

### edge_added
{
  "type": "edge_added",
  "edge": {
    "from": "...",
    "to": "...",
    "predicate": "co_occurs",
    "confidence": 0.0-1.0,
    "created_at": "ISO-8601"
  }
}

### signal_path
{
  "type": "signal_path",
  "query_id": "...",
  "path": ["entityA","entityB","entityC"],
  "intensity": 0.0-1.0
}

The frontend must animate:
- edge_added => edge growth animation
- signal_path => pulse traveling along edges in path order

## 4. Backend Requirements
### 4.1 File structure
backend/app must contain:
- main.py (FastAPI app)
- db.py (Neo4j driver lifecycle)
- ws.py (WebSocket manager: connect, disconnect, broadcast)
- routes/ingest.py (POST /ingest/text)
- routes/graph.py (search, neighborhood, path)
- services/extractor.py (entity extraction; start with spaCy)
- services/graph_writer.py (Neo4j upserts + Cypher)

### 4.2 API (Locked)
Implement:
- POST /ingest/text
  Body: { "text": "...", "title": "optional" }
  Behavior:
    1) create Document + Chunk
    2) extract entities
    3) upsert Entity nodes
    4) create RELATED edges for entity co-occurrence in sentence
    5) broadcast node_added/edge_added as they are created

- GET /graph/search?q=...
  Return: list of Entity nodes with ids

- GET /graph/neighborhood?entity_id=...&depth=2&limit=300
  Return: nodes + edges subgraph for rendering

- GET /graph/path?from=...&to=...&max_hops=6
  Return: one shortest path (node id list)
  Also broadcast signal_path with returned path

- WS /ws/graph
  Clients receive broadcast events

### 4.3 Coding rules
- Use type hints everywhere.
- Use Pydantic models for request/response bodies.
- Do not block the event loop: Neo4j calls should be executed safely (threadpool if needed) OR keep it simple initially with sync driver but ensure FastAPI endpoints remain responsive.
- Log meaningful info using standard logging.

### 4.4 Cypher rules
- Use MERGE for idempotent upserts.
- Use constraints/indexes as documented in README.
- Avoid duplicate edges: MERGE on (a)-[:RELATED {predicate}]->(b).
- Confidence on existing edge should be updated using max(existing, new).

## 5. Frontend Requirements
### 5.1 File structure
frontend/src should contain:
- api/http.ts (REST client)
- api/ws.ts (WebSocket client; reconnect)
- scene/GraphScene.ts (Three.js scene orchestration)
- scene/animations.ts (edge growth + pulse animations)
- scene/shaders/* (optional shader code)
- state store (simple; avoid heavy state libs unless required)

### 5.2 Rendering rules
- Nodes are instanced spheres.
- Node size is derived from degree or importance (start with degree).
- Edges are lines or tubes; width scales with confidence.
- Must include bloom/glow postprocessing.
- Must implement:
  - edge growth on edge_added
  - signal pulses on signal_path

### 5.3 UX rules
- Provide:
  - text ingest form
  - search bar
  - two-entity path query UI
  - right-side inspector for selected node/edge (show provenance)

## 6. Setup & Commands (Locked)
### Docker Compose
Must include services:
- neo4j
- backend
- frontend

Neo4j defaults:
- user: neo4j
- password: password
- ports: 7474, 7687

### Local dev commands
Backend:
- pip install -r requirements.txt
- uvicorn app.main:app --reload --port 8000

Frontend:
- npm install
- npm run dev

## 7. Output Expectations
When asked to implement a feature:
1) Modify/introduce code in correct repo paths.
2) Provide the exact files changed and their full contents.
3) Provide the commands to run and a quick manual test plan.
4) Keep changes minimal and consistent with the stack and protocol.

## 8. Non-Goals
Do NOT:
- switch databases
- introduce GraphQL
- add unrelated ML frameworks
- rewrite the project structure without necessity

End of instructions.

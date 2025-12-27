# NeuroGraph 
A real-time Knowledge Graph builder + visualizer using **Python (FastAPI)** and **Neo4j**, with a **Three.js "living neural network"** frontend:
- Nodes pulse like neurons
- Edges grow like axons when new relationships form
- Queries emit "signals" that travel along graph paths in real time

## Tech Stack
**Backend**
- Python 3.11+
- FastAPI (REST + WebSockets)
- Neo4j (graph database)
- Neo4j Python Driver
- spaCy for entity extraction
- Optional: Redis + Celery (async ingestion jobs)

**Frontend**
- React + TypeScript + Vite
- Three.js (WebGL)
- WebSocket client for live graph updates

**Dev**
- Docker + docker-compose

---

## Features
- Ingest text -> extract entities (spaCy) -> write nodes/edges to Neo4j
- Real-time graph updates via WebSockets (`node_added`, `edge_added`, `signal_path`)
- 3D neural-style rendering (glow + animated edge growth + signal pulses)
- Graph queries:
  - search entities
  - neighborhood expansion
  - shortest path (to drive signal animations)
- Provenance on edges: evidence + source chunk IDs

---

## Project Structure

```
NeuroGraph/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app entry point
│   │   ├── db.py                # Neo4j driver lifecycle
│   │   ├── ws.py                # WebSocket manager
│   │   ├── routes/
│   │   │   ├── ingest.py        # POST /ingest/text
│   │   │   └── graph.py         # GET /graph/search, neighborhood, path
│   │   └── services/
│   │       ├── extractor.py     # Entity extraction (spaCy)
│   │       └── graph_writer.py  # Neo4j Cypher operations
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── api/
│   │   │   ├── http.ts          # REST client
│   │   │   └── ws.ts            # WebSocket client
│   │   └── scene/
│   │       ├── GraphScene.ts    # Three.js orchestration
│   │       └── animations.ts    # Edge growth + pulse animations
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

---

## Setup & Installation

### Prerequisites
- Docker & Docker Compose
- OR: Python 3.11+, Node.js 20+, Neo4j 5.x

### Option 1: Docker Compose (Recommended)

1. **Clone the repository**
```bash
git clone https://github.com/yourusername/NeuroGraph.git
cd NeuroGraph
```

2. **Start all services**
```bash
docker-compose up --build
```

3. **Access the application**
- Frontend: http://localhost:5173
- Backend API: http://localhost:8000
- Neo4j Browser: http://localhost:7474
  - Username: `neo4j`
  - Password: `password`

### Option 2: Local Development

#### Backend Setup

1. **Navigate to backend directory**
```bash
cd backend
```

2. **Create virtual environment**
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

3. **Install dependencies**
```bash
pip install -r requirements.txt
python -m spacy download en_core_web_sm
```

4. **Set environment variables** (optional)
```bash
export NEO4J_URI=bolt://localhost:7687
export NEO4J_USER=neo4j
export NEO4J_PASSWORD=password
```

5. **Run the backend**
```bash
uvicorn app.main:app --reload --port 8000
```

#### Frontend Setup

1. **Navigate to frontend directory**
```bash
cd frontend
```

2. **Install dependencies**
```bash
npm install
```

3. **Run the development server**
```bash
npm run dev
```

#### Neo4j Setup

1. **Install Neo4j Desktop** or use Docker:
```bash
docker run \
  -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/password \
  neo4j:5.15
```

2. **Create constraints** (done automatically on backend startup)

---

## Usage

### 1. Ingest Text
Use the sidebar form to ingest text. The system will:
- Extract entities using spaCy
- Create nodes in Neo4j
- Create co-occurrence relationships
- Broadcast real-time events to connected clients

Example text:
```
Albert Einstein worked at Princeton University. 
He collaborated with Niels Bohr on quantum mechanics.
```

### 2. Search Entities
Search for entities by name. Click on a result to load its neighborhood.

### 3. Find Path
Enter two entity IDs to find the shortest path. The system will:
- Query Neo4j for the shortest path
- Broadcast a `signal_path` event
- Animate a pulse traveling along the path

---

## API Reference

### REST Endpoints

#### `POST /ingest/text`
Ingest text and extract entities.

**Request:**
```json
{
  "text": "Your text here",
  "title": "Optional title"
}
```

**Response:**
```json
{
  "document_id": "...",
  "chunk_id": "...",
  "entities_found": 5,
  "relationships_created": 10,
  "message": "Success message"
}
```

#### `GET /graph/search?q={query}`
Search for entities by name.

**Response:**
```json
[
  {
    "id": "albert_einstein",
    "name": "Albert Einstein",
    "type": "PERSON",
    "aliases": []
  }
]
```

#### `GET /graph/neighborhood?entity_id={id}&depth=2&limit=300`
Get neighborhood subgraph around an entity.

**Response:**
```json
{
  "nodes": [...],
  "edges": [...]
}
```

#### `GET /graph/path?from={id}&to={id}&max_hops=6`
Find shortest path between two entities.

**Response:**
```json
{
  "path": ["entity1", "entity2", "entity3"],
  "length": 3
}
```

### WebSocket Events

Connect to `ws://localhost:8000/ws/graph`

**node_added:**
```json
{
  "type": "node_added",
  "node": {
    "id": "...",
    "name": "...",
    "entity_type": "..."
  }
}
```

**edge_added:**
```json
{
  "type": "edge_added",
  "edge": {
    "from": "...",
    "to": "...",
    "predicate": "co_occurs",
    "confidence": 0.5,
    "created_at": "2025-12-27T..."
  }
}
```

**signal_path:**
```json
{
  "type": "signal_path",
  "query_id": "...",
  "path": ["entity1", "entity2", "entity3"],
  "intensity": 1.0
}
```

---

## Data Model

### Neo4j Schema

**Nodes:**
- `:Entity {id, name, type, aliases[], created_at, updated_at}`
- `:Document {id, title, created_at}`
- `:Chunk {id, doc_id, text, created_at}`
- `:Mention {id, chunk_id, text, start, end}`

**Relationships:**
- `(d:Document)-[:HAS_CHUNK]->(c:Chunk)`
- `(c:Chunk)-[:MENTIONS]->(m:Mention)`
- `(m:Mention)-[:REFERS_TO]->(e:Entity)`
- `(e1:Entity)-[:RELATED {predicate, confidence, evidence, source_doc_id, source_chunk_id, created_at}]->(e2:Entity)`

**Constraints & Indexes:**
- Unique constraints on all `id` properties
- Indexes on `Entity.name` and `Entity.type`

---

## Development

### Manual Testing

1. **Test text ingestion:**
```bash
curl -X POST http://localhost:8000/ingest/text \
  -H "Content-Type: application/json" \
  -d '{"text": "Marie Curie discovered radium in Paris."}'
```

2. **Search entities:**
```bash
curl "http://localhost:8000/graph/search?q=curie"
```

3. **Get neighborhood:**
```bash
curl "http://localhost:8000/graph/neighborhood?entity_id=marie_curie&depth=2"
```

### Cypher Queries

View all entities:
```cypher
MATCH (e:Entity) RETURN e LIMIT 25
```

View all relationships:
```cypher
MATCH (e1:Entity)-[r:RELATED]->(e2:Entity) 
RETURN e1.name, r.predicate, e2.name, r.confidence
LIMIT 25
```

Find shortest path:
```cypher
MATCH path = shortestPath(
  (a:Entity {id: 'entity1'})-[:RELATED*1..6]-(b:Entity {id: 'entity2'})
)
RETURN path
```

---

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## License

MIT

---

## Acknowledgments

- FastAPI for the excellent web framework
- Neo4j for the powerful graph database
- Three.js for stunning 3D graphics
- spaCy for NLP capabilities

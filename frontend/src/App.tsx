import { useState, useEffect, useRef } from 'react'
import GraphScene from './scene/GraphScene'
import { connectWebSocket } from './api/ws'
import { ingestText, searchEntities, getNeighborhood, findPath } from './api/http'
import './App.css'

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<GraphScene | null>(null)
  const [connected, setConnected] = useState(false)
  const [ingestInput, setIngestInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [hoveredNode, setHoveredNode] = useState<any>(null)
  const [pathFrom, setPathFrom] = useState('')
  const [pathTo, setPathTo] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    // Initialize Three.js scene
    if (canvasRef.current && !sceneRef.current) {
      sceneRef.current = new GraphScene(canvasRef.current, (node) => {
        setHoveredNode(node)
      })
      sceneRef.current.animate()
    }

    // Connect WebSocket
    const ws = connectWebSocket(
      (event: any) => {
        console.log('WebSocket event:', event)
        
        if (sceneRef.current) {
          if (event.type === 'node_added') {
            sceneRef.current.addNode(event.node)
          } else if (event.type === 'edge_added') {
            sceneRef.current.addEdge(event.edge)
          } else if (event.type === 'signal_path') {
            sceneRef.current.animatePath(event.path, event.intensity)
          }
        }
      },
      () => setConnected(true),
      () => setConnected(false)
    )

    return () => {
      if (sceneRef.current) {
        sceneRef.current.dispose()
      }
      ws.close()
    }
  }, [])

  const handleIngest = async () => {
    if (!ingestInput.trim()) return
    
    try {
      setStatus('Ingesting text...')
      console.log('Ingesting text:', ingestInput)
      const result = await ingestText(ingestInput)
      console.log('Ingest result:', result)
      setStatus(`✓ ${result.message}`)
      setIngestInput('')
    } catch (error) {
      console.error('Ingest error:', error)
      setStatus(`✗ Error: ${error}`)
    }
  }

  const handleSearch = async () => {
    if (!searchQuery.trim()) return
    
    try {
      const results = await searchEntities(searchQuery)
      setSearchResults(results)
      setStatus(`Found ${results.length} entities`)
    } catch (error) {
      setStatus(`✗ Error: ${error}`)
    }
  }

  const handleLoadNeighborhood = async (entityId: string) => {
    try {
      setStatus('Loading neighborhood...')
      const data = await getNeighborhood(entityId, 2, 300)
      
      if (sceneRef.current) {
        sceneRef.current.loadGraph(data.nodes, data.edges)
      }
      
      setStatus(`✓ Loaded ${data.nodes.length} nodes, ${data.edges.length} edges`)
    } catch (error) {
      setStatus(`✗ Error: ${error}`)
    }
  }

  const handleFindPath = async () => {
    if (!pathFrom || !pathTo) return
    
    try {
      setStatus('Finding path...')
      const result = await findPath(pathFrom, pathTo)
      setStatus(`✓ Found path of length ${result.length}`)
    } catch (error) {
      setStatus(`✗ Error: ${error}`)
    }
  }

  return (
    <div className="app">
      <div className="sidebar">
        <h1>NeuroGraph</h1>
        <div className="status">
          {connected ? '🟢 Connected' : '🔴 Disconnected'}
        </div>

        <section>
          <h2>Ingest Text</h2>
          <textarea
            value={ingestInput}
            onChange={(e) => setIngestInput(e.target.value)}
            placeholder="Enter text to analyze..."
            rows={4}
          />
          <button onClick={handleIngest}>Ingest</button>
        </section>

        <section>
          <h2>Search Entities</h2>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
          />
          <button onClick={handleSearch}>Search</button>
          
          {searchResults.length > 0 && (
            <div className="results">
              {searchResults.map((entity) => (
                <div 
                  key={entity.id} 
                  className="result-item"
                  onClick={() => handleLoadNeighborhood(entity.id)}
                >
                  <strong>{entity.name}</strong>
                  <span className="entity-type">{entity.type}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2>Find Path</h2>
          <input
            type="text"
            value={pathFrom}
            onChange={(e) => setPathFrom(e.target.value)}
            placeholder="From entity ID"
          />
          <input
            type="text"
            value={pathTo}
            onChange={(e) => setPathTo(e.target.value)}
            placeholder="To entity ID"
          />
          <button onClick={handleFindPath}>Find Path</button>
        </section>

        {status && <div className="status-message">{status}</div>}
      </div>

      <div className="canvas-container">
        <canvas ref={canvasRef} />
        
        {hoveredNode && (
          <div className="tooltip">
            <h3>{hoveredNode.name}</h3>
            <p><strong>Type:</strong> {hoveredNode.type}</p>
            <p><strong>ID:</strong> {hoveredNode.id}</p>
            {hoveredNode.degree !== undefined && (
              <p><strong>Connections:</strong> {hoveredNode.degree}</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default App

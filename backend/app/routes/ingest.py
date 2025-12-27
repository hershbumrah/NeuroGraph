"""
Text ingestion endpoint.
Processes text, extracts entities, creates graph nodes/edges, and broadcasts events.
"""
import logging
from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.extractor import extract_entities
from app.services.graph_writer import (
    create_document_and_chunk,
    upsert_entities,
    create_entity_relationships
)

logger = logging.getLogger(__name__)

router = APIRouter()


class IngestRequest(BaseModel):
    """Request body for text ingestion."""
    text: str = Field(..., min_length=1, description="Text content to ingest")
    title: Optional[str] = Field(None, description="Optional document title")


class IngestResponse(BaseModel):
    """Response for text ingestion."""
    document_id: str
    chunk_id: str
    entities_found: int
    relationships_created: int
    message: str


@router.post("/text", response_model=IngestResponse)
async def ingest_text(request: IngestRequest):
    """
    Ingest text, extract entities, create graph, and broadcast events.
    
    Steps:
    1. Create Document + Chunk nodes
    2. Extract entities using NLP
    3. Upsert Entity nodes (broadcast node_added)
    4. Create RELATED edges for co-occurrence (broadcast edge_added)
    """
    try:
        logger.info(f"Ingesting text: '{request.text[:50]}...'")
        
        # Step 1: Create document and chunk
        doc_id, chunk_id = await create_document_and_chunk(
            text=request.text,
            title=request.title
        )
        logger.info(f"Created document {doc_id} and chunk {chunk_id}")
        
        # Step 2: Extract entities
        entities = extract_entities(request.text)
        logger.info(f"Extracted {len(entities)} entities")
        
        if not entities:
            return IngestResponse(
                document_id=doc_id,
                chunk_id=chunk_id,
                entities_found=0,
                relationships_created=0,
                message="No entities found in text"
            )
        
        # Step 3: Upsert entities (broadcasts node_added events)
        await upsert_entities(entities, doc_id, chunk_id)
        
        # Step 4: Create relationships (broadcasts edge_added events)
        rel_count = await create_entity_relationships(
            entities, doc_id, chunk_id
        )
        
        return IngestResponse(
            document_id=doc_id,
            chunk_id=chunk_id,
            entities_found=len(entities),
            relationships_created=rel_count,
            message=f"Successfully ingested text with {len(entities)} entities and {rel_count} relationships"
        )
        
    except Exception as e:
        logger.error(f"Error ingesting text: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

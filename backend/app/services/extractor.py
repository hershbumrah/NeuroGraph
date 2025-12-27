"""
Entity extraction service using spaCy NLP.
"""
import logging
from typing import List, Dict, Any, Optional
import spacy
from spacy.language import Language

logger = logging.getLogger(__name__)

# Global spaCy model instance
_nlp: Optional[Language] = None


def get_nlp() -> Language:
    """Get or load the spaCy NLP model."""
    global _nlp
    if _nlp is None:
        try:
            logger.info("Loading spaCy model 'en_core_web_sm'")
            _nlp = spacy.load("en_core_web_sm")
        except OSError:
            logger.error(
                "spaCy model not found. Install with: "
                "python -m spacy download en_core_web_sm"
            )
            raise
    return _nlp


class Entity:
    """Represents an extracted entity."""
    
    def __init__(
        self,
        text: str,
        entity_type: str,
        start: int,
        end: int
    ):
        self.text = text
        self.entity_type = entity_type
        self.start = start
        self.end = end
    
    def __repr__(self) -> str:
        return f"Entity(text={self.text}, type={self.entity_type})"
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary."""
        return {
            "text": self.text,
            "entity_type": self.entity_type,
            "start": self.start,
            "end": self.end
        }


def extract_entities(text: str) -> List[Entity]:
    """
    Extract named entities from text using spaCy.
    
    Args:
        text: Input text to process
        
    Returns:
        List of Entity objects
    """
    nlp = get_nlp()
    doc = nlp(text)
    
    entities = []
    for ent in doc.ents:
        # Filter out less useful entity types
        if ent.label_ in ["CARDINAL", "ORDINAL", "QUANTITY"]:
            continue
        
        entity = Entity(
            text=ent.text.strip(),
            entity_type=ent.label_,
            start=ent.start_char,
            end=ent.end_char
        )
        entities.append(entity)
    
    logger.debug(f"Extracted {len(entities)} entities from text")
    return entities


def extract_entities_by_sentence(text: str) -> List[List[Entity]]:
    """
    Extract entities grouped by sentence.
    Useful for determining entity co-occurrence within sentences.
    
    Args:
        text: Input text to process
        
    Returns:
        List of entity lists, one per sentence
    """
    nlp = get_nlp()
    doc = nlp(text)
    
    sentences_entities = []
    for sent in doc.sents:
        sent_entities = []
        for ent in sent.ents:
            if ent.label_ in ["CARDINAL", "ORDINAL", "QUANTITY"]:
                continue
            
            entity = Entity(
                text=ent.text.strip(),
                entity_type=ent.label_,
                start=ent.start_char,
                end=ent.end_char
            )
            sent_entities.append(entity)
        
        if sent_entities:
            sentences_entities.append(sent_entities)
    
    logger.debug(f"Extracted entities from {len(sentences_entities)} sentences")
    return sentences_entities
